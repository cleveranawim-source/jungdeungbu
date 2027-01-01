import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLeaveGuard } from '../app/leaveGuard';
import { describeError, useToast } from '../app/Toast';
import { useLoader } from '../app/useLoader';
import { listClasses } from '../data/classes';
import { getOfferings, saveOfferings } from '../data/offerings';
import { listStudents } from '../data/students';
import { listTeachers } from '../data/teachers';
import { getMemberInfo } from '../data/info';
import { pastorNames, servantNames } from '../lib/servants';
import { cleanNames, hasDigit, OFFERING_KINDS, OFFERING_NAME_MAX, pickOfferings } from '../lib/bulletin';
import { classLabel } from '../lib/bulletinDisplay';
import { classStaff } from '../lib/classTeachers';
import { formatMonthDay, shiftDateId, toDateId } from '../lib/dates';
import { db } from '../lib/firebase';
import type { OfferingNames } from '../types';
import { Button } from '../ui/Button';
import { ChoiceChips } from '../ui/ChoiceChips';
import { Disclosure } from '../ui/Disclosure';
import { Icon } from '../ui/icons';
import { LoadError } from '../ui/LoadError';
import { Loading } from '../ui/Loading';
import { SundayStepper } from '../ui/SundayStepper';
import { EditorBar, LeaveConfirm } from './EditorBar';
import s from './OfferingsAdmin.module.css';

type Kind = keyof OfferingNames;
const EMPTY: OfferingNames = { tithe: [], thanks: [], weekly: [] };
const snapshot = (o: OfferingNames) => JSON.stringify(pickOfferings(o));
const total = (o: OfferingNames) => o.tithe.length + o.thanks.length + o.weekly.length;

/**
 * 관리 → 드린 예물. 담당자가 주일마다 헌금하신 분 이름을 세 칸(십일조·감사헌금·주일헌금)에 적는다.
 * 아직 저장한 적 없는 주일은 지난주 명단이 채워진 채로 열린다 — 더하고 빼기만 하면 된다.
 * 이름만 적는다. 금액을 적는 칸은 없다(docs/intent/four-faces-and-records.md).
 * 저장한 이름은 그다음 주 주보의 「하나님께 드린 예물」과 인쇄용 주보에 실린다.
 */
export function OfferingsAdmin({ myUid, thisSunday, initialDate }: {
  myUid: string;
  thisSunday: string;
  /** 주보 작성의 「드린 예물 적기」로 왔을 때: 그 주보에 실릴 주일(주보 날짜의 한 주 전) */
  initialDate?: string | null;
}) {
  const { show } = useToast();
  // 금·토요일에는 「이번 주일」이 아직 오지 않았다: 아직 드리지 않은 주일은 고르지 못한다.
  const latest = thisSunday > toDateId(new Date()) ? shiftDateId(thisSunday, -7) : thisSunday;
  const [date, setDate] = useState(initialDate && initialDate <= latest ? initialDate : latest);
  const shownDate = useRef(date);
  shownDate.current = date;
  const [form, setForm] = useState<OfferingNames | null>(null);
  const [base, setBase] = useState('');
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<{ go(): void } | null>(null);
  const [wanted, setWanted] = useState<string | null>(null);

  const one = useLoader(useCallback(async () => {
    const [mine, before] = await Promise.all([getOfferings(db, date), getOfferings(db, shiftDateId(date, -7))]);
    return { date, mine, before };
  }, [date]));
  const people = useLoader(useCallback(async () => {
    const [students, classes, teachers, info] = await Promise.all([
      listStudents(db), listClasses(db), listTeachers(db),
      getMemberInfo(db).catch(() => null), // 섬기는 분들을 읽지 못해도 나머지 명단은 보인다
    ]);
    return { students, classes, teachers, servants: servantNames(info?.servants), pastors: pastorNames(info?.servants) };
  }, []));

  const loaded = one.data?.date === date ? one.data : undefined;
  useEffect(() => {
    if (!loaded) return;
    const start = pickOfferings(loaded.mine ?? loaded.before ?? EMPTY);
    setForm(start);
    setBase(snapshot(start));
    setSaved(loaded.mine !== null);
  }, [loaded]);

  // 명단에서 고를 이름: 반별 학생, 그리고 선생님(반에 적어 둔 담임·부담임, 초대받은 계정,
  // 「섬기는 분들」에 적힌 어른 — 부장·부감처럼 반을 맡지 않은 분도 고를 수 있게). 목사님은 뺀다.
  const groups = useMemo(() => {
    if (!people.data) return [];
    const { students, classes, teachers, servants, pastors } = people.data;
    const byClass = [...classes].sort((a, b) => a.order - b.order).map((c) => ({
      title: classLabel(c.name),
      names: cleanNames(students.filter((x) => x.active && x.classId === c.id).map((x) => x.name)
        .sort((a, b) => a.localeCompare(b, 'ko'))),
    }));
    const staff = cleanNames([
      ...classes.flatMap((c) => { const { homeroom, assistant } = classStaff(c); return [...homeroom, ...assistant]; }),
      ...teachers.map((t) => t.name),
      ...servants,
    ].filter((name) => !pastors.includes(name)).sort((a, b) => a.localeCompare(b, 'ko')));
    return [...byClass, { title: '선생님', names: staff }].filter((g) => g.names.length > 0);
  }, [people.data]);

  const dirty = form !== null && snapshot(form) !== base;
  useLeaveGuard(useMemo(() => (dirty ? (go: () => void) => setPending({ go }) : null), [dirty]), true);

  function requestDate(next: string) {
    if (dirty) setWanted(next);
    else setDate(next);
  }

  if (!form || !loaded) {
    if (one.error && !one.loading) return <LoadError error={one.error} onRetry={one.reload} />;
    return <Loading />;
  }

  const set = (kind: Kind, names: string[]) => setForm((f) => (f ? { ...f, [kind]: cleanNames(names) } : f));
  const fromLastWeek = !saved && loaded.before !== null;
  const bulletinDate = shiftDateId(date, 7);

  async function save() {
    // 저장하는 동안에는 이름 칸과 날짜를 잠근다(fieldset disabled) — 그 사이에 고친 것이 저장된 값으로 되돌아가지 않게.
    setWanted(null);
    setBusy(true);
    const savedDate = date;
    try {
      const clean = pickOfferings(form!);
      const published = await saveOfferings(db, myUid, savedDate, clean);
      // 늦게 끝난 저장이 다른 주일의 폼을 덮지 않게
      if (shownDate.current === savedDate) {
        setForm(clean);
        setBase(snapshot(clean));
        setSaved(true);
      }
      show(published
        ? `저장했어요. 게시된 ${formatMonthDay(published)} 주보에도 실었어요`
        : `저장했어요. ${formatMonthDay(shiftDateId(savedDate, 7))} 주보를 게시할 때 실려요`);
    } catch (e) {
      show(describeError(e), 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={s.page}>
      <div className={s.head}>
        <fieldset className={s.dateSet} disabled={busy}>
          <SundayStepper label="예물을 드린 주일" value={date} thisSunday={thisSunday} latest={latest}
            onChange={requestDate} />
        </fieldset>
        {wanted && !busy && (
          <LeaveConfirm
            detail="날짜를 옮기면 지금 고친 이름이 사라져요."
            leaveLabel="저장하지 않고 옮기기"
            onStay={() => setWanted(null)}
            onLeave={() => { setDate(wanted); setWanted(null); }}
          />
        )}
        <p className={s.lead}>
          이름만 적어요. <strong>금액은 적지도 저장하지도 않아요.</strong>{' '}
          저장하면 {formatMonthDay(bulletinDate)} 주보에 실려 누구나 봐요.
          {fromLastWeek && (
            <span className={s.note} role="status" data-prefilled>
              {' '}<b>지난주({formatMonthDay(shiftDateId(date, -7))}) 명단</b>을 채워 두었어요. 더하고 빼서 저장해 주세요.
            </span>
          )}
        </p>
        {/* 세 칸이 길어서, 적을 칸으로 바로 간다 */}
        <nav className={s.jump} aria-label="칸으로 가기">
          {OFFERING_KINDS.map(({ key, label }) => (
            <button key={key} type="button" onClick={() => {
              const target = document.getElementById(`gift-${key}`);
              target?.scrollIntoView({ block: 'start' });
              target?.focus({ preventScroll: true });
            }}>
              <span>{label}</span>
              <b>{form[key].length}</b>
            </button>
          ))}
        </nav>
      </div>

      <fieldset className={s.kinds} disabled={busy}>
        {OFFERING_KINDS.map(({ key, label }) => (
          <KindEditor key={`${date}-${key}`} id={`gift-${key}`} label={label} names={form[key]} groups={groups}
            rosterLoading={people.data === undefined && !people.error}
            onChange={(names) => set(key, names)} />
        ))}
      </fieldset>

      <EditorBar
        dirty={dirty || (!saved && total(form) > 0)}
        note={`${formatMonthDay(date)} 주일 · ${total(form)}명`}
        leave={pending ? {
          onStay: () => setPending(null),
          onLeave: () => { const { go } = pending; setPending(null); go(); },
        } : null}
      >
        <Button busy={busy} disabled={!dirty && saved} onClick={save}>저장</Button>
      </EditorBar>
    </div>
  );
}

/** 한 칸(십일조 등): 지금 이름들(눌러서 빼기) → 명단에서 고르기 → 명단에 없는 이름 적기. */
function KindEditor({ id, label, names, groups, rosterLoading, onChange }: {
  id: string;
  label: string;
  names: string[];
  groups: { title: string; names: string[] }[];
  rosterLoading: boolean;
  onChange(names: string[]): void;
}) {
  const [typed, setTyped] = useState('');
  const [open, setOpen] = useState(false);
  // 금액을 곁들여 적으면(숫자가 든 글) 받지 않고 그 자리에서 알린다
  const amount = hasDigit(typed);
  const add = () => {
    if (amount) return;
    const name = cleanNames([typed])[0];
    if (name) onChange([...names, name]);
    setTyped('');
  };
  return (
    <section className={s.kind} aria-label={label} id={id} tabIndex={-1}>
      <h2 className={s.kindTitle}>
        {label}
        <span className={s.count}>{names.length}명</span>
      </h2>
      {names.length > 0 ? (
        <ul className={s.names}>
          {names.map((name) => (
            <li key={name}>
              <button type="button" className={s.name} onClick={() => onChange(names.filter((n) => n !== name))}>
                <span>{name}</span>
                <Icon name="close" size={16} label="빼기" />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className={s.empty}>아직 적은 이름이 없어요.</p>
      )}
      <Disclosure title="명단에서 고르기" sub="누르면 더하고, 다시 누르면 빼요" level={3} open={open} onOpenChange={setOpen}>
        {open && (rosterLoading ? <Loading /> : groups.length === 0 ? (
          <p className={s.empty}>학생 명단이 아직 없어요. 아래에 이름을 직접 적어 주세요.</p>
        ) : (
          <div className={s.groups}>
            {groups.map((g) => (
              <ChoiceChips
                key={g.title}
                multiple
                legend={g.title}
                options={g.names.map((n) => ({ value: n, label: n }))}
                value={names.filter((n) => g.names.includes(n))}
                // 이 묶음에서 고른 이름만 바꾸고, 다른 묶음·직접 적은 이름은 순서 그대로 둔다
                onChange={(picked) => onChange([
                  ...names.filter((n) => !g.names.includes(n) || picked.includes(n)),
                  ...picked.filter((n) => !names.includes(n)),
                ])}
              />
            ))}
          </div>
        ))}
      </Disclosure>
      <form className={s.add} onSubmit={(e) => { e.preventDefault(); add(); }}>
        <label className={s.addLabel}>
          <span>명단에 없는 이름</span>
          <input className={s.input} value={typed} maxLength={OFFERING_NAME_MAX} autoComplete="off" autoCorrect="off"
            spellCheck={false} enterKeyHint="done" placeholder="예: 무명" aria-invalid={amount || undefined}
            aria-describedby={amount ? `${id}-amount` : undefined} onChange={(e) => setTyped(e.target.value)} />
        </label>
        <Button type="submit" variant="secondary" disabled={!typed.trim() || amount} icon={<Icon name="plus" size={18} />}>
          더하기
        </Button>
        {amount && (
          <p className={s.addError} id={`${id}-amount`} role="alert">
            숫자는 적을 수 없어요. 금액은 적지 않고 이름만 적어요.
          </p>
        )}
      </form>
    </section>
  );
}
