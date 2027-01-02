import { useCallback, useId, useLayoutEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { describeError, useToast } from '../app/Toast';
import { useLoader } from '../app/useLoader';
import {
  bulkCreateStaffBirthdays,
  createStaffBirthday,
  deleteStaffBirthday,
  listStaffBirthdays,
  updateStaffBirthday,
} from '../data/staffBirthdays';
import { db } from '../lib/firebase';
import { DEFAULT_TITLE, withTitle } from '../lib/korean';
import { normalizeBirthday } from '../lib/roster';
import { hasDigit, parseStaffBirthday, parseStaffRows, STAFF_TITLES, staffBirthdayLabelParts, staffDatesInYear, STAFF_NAME_MAX } from '../lib/staffBirthdays';
import type { StaffBirthday, WithId } from '../types';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { ConfirmAction } from '../ui/ConfirmAction';
import { Field, TextArea } from '../ui/Field';
import { Icon } from '../ui/icons';
import { List, ListRow } from '../ui/List';
import { LoadError } from '../ui/LoadError';
import { Loading } from '../ui/Loading';
import { SectionJump } from '../ui/SectionJump';
import s from './RosterAdmin.module.css';
import c from './StaffBirthdaysAdmin.module.css';

type Staff = WithId<StaffBirthday>;
type Errors = { name?: string; birthday?: string };

const LUNAR_HINT = '주보에는 해마다 그 해의 양력 날짜로 실려요';

/** 추가·고치기 공통: 이름은 꼭, 생일은 월-일(음력은 30일까지). 이름에 숫자는 두지 않는다. */
function validate(name: string, birthday: string, lunar: boolean): Errors {
  const errs: Errors = {};
  if (!name.trim()) errs.name = '이름을 적어 주세요';
  else if (hasDigit(name)) errs.name = '이름에 숫자는 적을 수 없어요';
  const b = normalizeBirthday(birthday.trim());
  if (!b || !parseStaffBirthday(b)) errs.birthday = '월-일로 적어 주세요 (예: 03-05)';
  else if (lunar && b.endsWith('-31')) errs.birthday = '음력 달은 30일까지 있어요';
  return errs;
}

/** 호칭: 넷 가운데 하나를 고른다(직접 적지 않는다). */
function TitleChoice({ value, onChange }: { value: string; onChange(title: string): void }) {
  const labelId = useId();
  return (
    <div className={c.choice}>
      <span className={c.choiceLabel} id={labelId}>호칭</span>
      <div className={c.choices} role="radiogroup" aria-labelledby={labelId}>
        {STAFF_TITLES.map((t) => (
          <button key={t} type="button" role="radio" aria-checked={value === t} className={c.choiceItem} onClick={() => onChange(t)}>
            {t}
          </button>
        ))}
      </div>
    </div>
  );
}

/** 음력 체크칸: 네이티브 체크 + 글자까지 눌리는 줄 + 힌트 */
function LunarCheck({ checked, onChange }: { checked: boolean; onChange(v: boolean): void }) {
  const hintId = useId();
  return (
    <div className={s.check}>
      <label className={s.checkLabel}>
        <input type="checkbox" checked={checked} aria-describedby={hintId} onChange={(e) => onChange(e.target.checked)} />
        <span>음력 생일이에요</span>
      </label>
      <span className={s.checkHint} id={hintId}>{LUNAR_HINT}</span>
    </div>
  );
}

/** 생일 글: 날짜 한가운데에서 줄이 꺾이지 않게 조각마다 묶는다. */
function BirthdayLabel({ b, year }: { b: Pick<StaffBirthday, 'birthday' | 'lunar'>; year: number }) {
  return (
    <>
      {staffBirthdayLabelParts(b, year).map((part, i) => (
        <span key={i} className={c.keep}>{i > 0 && ' '}{part}</span>
      ))}
    </>
  );
}

/** 그 해에 오는 첫 날짜로 줄을 세운다(음력은 바꾼 날짜, 없으면 맨 뒤). 같은 날은 이름순. */
function byDate(list: Staff[], year: number): Staff[] {
  const key = (b: Staff) => staffDatesInYear(b, year)?.[0] ?? '99-99';
  return [...list].sort((a, b) => key(a).localeCompare(key(b)) || a.name.localeCompare(b.name, 'ko'));
}

/**
 * 관리 → 선생님 생일: 이름·월-일·음력 여부·호칭만 적어 둔다(태어난 해는 적지 않는다).
 * 주보 작성의 「출석·새 친구·생일 불러오기」와 인쇄용 주보의 생일 달력이 여기서 그 달 생일을 가져간다.
 */
export function StaffBirthdaysAdmin({ thisSunday }: { thisSunday: string }) {
  const { show } = useToast();
  const { data, error, loading, reload } = useLoader(useCallback(() => listStaffBirthdays(db), []));
  const [open, setOpen] = useState<string | null>(null);
  const year = Number(thisSunday.slice(0, 4));

  if (!data) {
    if (error) return <LoadError error={error} onRetry={reload} />;
    return <Loading />;
  }
  const staff = byDate(data, year);

  return (
    <div className={s.stack} aria-busy={loading || undefined}>
      <SectionJump mobile target="new-staff-birthday">선생님 추가로 이동</SectionJump>
      <p className={s.muted}>
        여기 적어 둔 생일은 주보 작성에서 「출석·새 친구·생일 불러오기」를 누르면 그 달 학생 생일과 함께 실려요.
        월과 일만 적어요.
      </p>
      <div className={s.columns}>
        <Card tone="work" title={`선생님 생일 ${staff.length}명`}>
          {staff.length === 0 ? (
            <p className={s.muted}>아직 적어 둔 생일이 없어요. 한 분씩 추가하거나 명단을 붙여 넣어 주세요.</p>
          ) : (
            <List label="선생님 생일 목록">
              {staff.map((b) => (
                <StaffRowItem
                  key={b.id}
                  b={b}
                  year={year}
                  open={open === b.id}
                  onToggle={() => setOpen((o) => (o === b.id ? null : b.id))}
                  onChanged={reload}
                  onDeleted={async () => {
                    setOpen(null);
                    show(`${withTitle(b.name, b.title)} 생일을 지웠어요`);
                    await reload();
                  }}
                />
              ))}
            </List>
          )}
        </Card>

        <aside className={s.register} id="new-staff-birthday" tabIndex={-1} aria-label="선생님 생일 등록">
          <NewStaff onAdded={reload} />
          <BulkStaff existing={data} year={year} onDone={reload} />
        </aside>
      </div>
    </div>
  );
}

function StaffRowItem({
  b,
  year,
  open,
  onToggle,
  onChanged,
  onDeleted,
}: {
  b: Staff;
  year: number;
  open: boolean;
  onToggle(): void;
  onChanged(): Promise<void>;
  onDeleted(): Promise<void>;
}) {
  const { show } = useToast();
  const edit = useRef<HTMLFormElement>(null);
  useLayoutEffect(() => {
    if (open) edit.current?.querySelector('input')?.scrollIntoView({ block: 'nearest' });
  }, [open]);
  const [name, setName] = useState(b.name);
  const [birthday, setBirthday] = useState(b.birthday);
  const [lunar, setLunar] = useState(b.lunar);
  const [title, setTitle] = useState(b.title ?? DEFAULT_TITLE);
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);
  const normalized = normalizeBirthday(birthday.trim());
  const unchanged =
    name.trim() === b.name && normalized === b.birthday && lunar === b.lunar && title === (b.title ?? DEFAULT_TITLE);

  async function save(e: FormEvent) {
    e.preventDefault();
    const errs = validate(name, birthday, lunar);
    setErrors(errs);
    if (Object.keys(errs).length || !normalized) return;
    setSaving(true);
    try {
      await updateStaffBirthday(db, b.id, { name, birthday: normalized, lunar, title });
      show('저장했어요');
      await onChanged();
    } catch (err) {
      show(describeError(err), 'error');
    } finally {
      setSaving(false);
    }
  }

  const label = withTitle(b.name, b.title);
  return (
    <ListRow title={label} meta={<BirthdayLabel b={b} year={year} />} open={open} onToggle={onToggle}>
      <form ref={edit} className={s.edit} onSubmit={save} noValidate aria-label={`${label} 생일 고치기`}>
        <div className={s.pair}>
          <Field
            label="이름"
            autoComplete="off"
            maxLength={STAFF_NAME_MAX}
            value={name}
            onChange={(e) => setName(e.target.value)}
            error={errors.name}
          />
          <Field
            label="생일"
            inputMode="numeric"
            autoComplete="off"
            maxLength={5}
            value={birthday}
            onChange={(e) => setBirthday(e.target.value)}
            placeholder="03-05"
            hint="월-일"
            error={errors.birthday}
          />
        </div>
        <LunarCheck checked={lunar} onChange={setLunar} />
        <TitleChoice value={title} onChange={setTitle} />
        <Button type="submit" variant="secondary" block busy={saving} disabled={unchanged}>
          저장
        </Button>
      </form>
      <div className={s.danger}>
        <ConfirmAction
          label="생일 지우기"
          icon="trash"
          confirmLabel="지우기"
          message="이 목록에서 지워요. 이미 게시한 주보에 실린 생일은 그대로 남아요."
          onConfirm={async () => {
            await deleteStaffBirthday(db, b.id);
            await onDeleted();
          }}
        />
      </div>
    </ListRow>
  );
}

function NewStaff({ onAdded }: { onAdded(): Promise<void> }) {
  const { show } = useToast();
  const [name, setName] = useState('');
  const [birthday, setBirthday] = useState('');
  const [lunar, setLunar] = useState(false);
  const [title, setTitle] = useState(DEFAULT_TITLE);
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const normalized = normalizeBirthday(birthday.trim());
    const errs = validate(name, birthday, lunar);
    setErrors(errs);
    if (Object.keys(errs).length || !normalized) return;
    setBusy(true);
    try {
      await createStaffBirthday(db, { name, birthday: normalized, lunar, title });
      show(`${withTitle(name.trim(), title)} 생일을 추가했어요`);
      setName('');
      setBirthday('');
      setLunar(false);
      setTitle(DEFAULT_TITLE);
      await onAdded();
    } catch (err) {
      show(describeError(err), 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title="선생님 추가" tone="work">
      <form className={s.form} onSubmit={submit} noValidate aria-label="선생님 생일 추가">
        <div className={s.pair}>
          <Field
            label="선생님 이름"
            autoComplete="off"
            maxLength={STAFF_NAME_MAX}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="한가람"
            error={errors.name}
          />
          <Field
            label="생일"
            inputMode="numeric"
            autoComplete="off"
            maxLength={5}
            value={birthday}
            onChange={(e) => setBirthday(e.target.value)}
            placeholder="03-05"
            hint="월-일"
            error={errors.birthday}
          />
        </div>
        <LunarCheck checked={lunar} onChange={setLunar} />
        <TitleChoice value={title} onChange={setTitle} />
        <Button type="submit" block busy={busy} icon={<Icon name="plus" size={20} />}>
          생일 추가
        </Button>
      </form>
    </Card>
  );
}

type Entry = Pick<StaffBirthday, 'name' | 'birthday' | 'lunar'>;
const sameEntry = (a: Entry, b: Entry) =>
  a.name === b.name && a.birthday === b.birthday && a.lunar === b.lunar;

function BulkStaff({ existing, year, onDone }: { existing: Staff[]; year: number; onDone(): Promise<void> }) {
  const { show } = useToast();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const { rows, errors, dropped } = useMemo(() => parseStaffRows(text), [text]);
  // 같은 이름·같은 생일이 이미 있으면 다시 넣지 않는다(같은 명단을 두 번 붙여 넣어도 겹치지 않게)
  const fresh = useMemo(
    () =>
      rows.filter(
        (r, i) => !existing.some((b) => sameEntry(b, r)) && rows.findIndex((x) => sameEntry(x, r)) === i,
      ),
    [rows, existing],
  );
  const skipped = rows.length - fresh.length;

  async function register() {
    setBusy(true);
    try {
      await bulkCreateStaffBirthdays(
        db,
        fresh.map((r) => ({ name: r.name, birthday: r.birthday, lunar: r.lunar, ...(r.title ? { title: r.title } : {}) })),
      );
      show(`${fresh.length}명의 생일을 넣었어요`);
      setText('');
      await onDone();
    } catch (e) {
      show(describeError(e), 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title="한꺼번에 넣기">
      <TextArea
        label="명단 붙여 넣기"
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={5}
        placeholder={'한가람, 03-05\n윤슬, 11-25 음력\n도담, 07-12, 목사님'}
        spellCheck={false}
        hint="한 줄에 한 명씩 이름, 생일, 호칭(목사님·부장님·부감님, 없으면 선생님) 순서로 적어요. 음력이면 생일 뒤에 「음력」이나 (-)를 붙여요. 엑셀에서 복사해 붙여 넣어도 돼요 — 79.03.05(+)처럼 적힌 생일은 월과 일만 남기고, 전화번호와 그 밖의 칸은 넣지 않아요."
      />
      {text.trim() !== '' && (
        <div className={s.preview}>
          <div className={c.tally} aria-live="polite">
            <p className={s.summary}>넣을 생일 {fresh.length}명</p>
            {skipped > 0 && <p>이미 있는 {skipped}명은 빼요</p>}
            {errors.length > 0 && <p>고칠 줄 {errors.length}개</p>}
            {dropped.length > 0 && <p>호칭으로 읽지 못한 칸은 넣지 않아요 ({dropped.join('·')}줄)</p>}
          </div>
          {errors.length > 0 && (
            <ul className={s.errors} aria-label="고칠 줄">
              {errors.map((er) => (
                <li key={er.line}>
                  <Icon name="alert" size={18} />
                  {er.message}
                </li>
              ))}
            </ul>
          )}
          {fresh.length > 0 && (
            <ul className={s.rows} aria-label="넣을 생일">
              {fresh.map((r, i) => (
                <li key={i}>
                  <div className={c.stack}>
                    <span className={s.rowName}>{withTitle(r.name, r.title)}</span>
                    <span className={s.rowMeta}><BirthdayLabel b={r} year={year} /></span>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {errors.length > 0 && fresh.length > 0 && (
            <p className={s.muted}>고칠 줄은 빼고 넣어요. 고친 뒤 다시 붙여 넣으면 돼요.</p>
          )}
          <Button
            variant="secondary"
            block
            busy={busy}
            disabled={fresh.length === 0}
            onClick={register}
            icon={<Icon name="plus" size={20} />}
          >
            {fresh.length}명 넣기
          </Button>
        </div>
      )}
    </Card>
  );
}
