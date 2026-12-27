import { useLayoutEffect, useState } from 'react';
import { describeError, useToast } from '../app/Toast';
import { loadBulletinExtras } from '../data/bulletinExtras';
import { formatBirthdayLines } from '../lib/bulletin';
import { classLabel } from '../lib/bulletinDisplay';
import { formatMonthDay } from '../lib/dates';
import { db } from '../lib/firebase';
import { Button } from '../ui/Button';
import { Disclosure } from '../ui/Disclosure';
import { TextArea } from '../ui/Field';
import { Icon } from '../ui/icons';
import {
  attToForm,
  readExtras,
  BIRTHDAY_ERROR,
  NUMBER_ERROR,
  type AttClassForm,
  type AttForm,
  type ExtrasErrors,
  type ExtrasForm,
} from './bulletinExtrasForm';
import ed from './editor.module.css';
import s from './BulletinEditor.module.css';

// 폼 ↔ 저장값(readExtras 등)은 bulletinExtrasForm.ts — 반 문서 ID는 폼에도 저장값에도 없다.

// ---------- 화면 ----------

/**
 * [지난 주 출석·새 친구·생일] 카드 내용. 값은 부르는 쪽 폼이 가진다(제어 컴포넌트).
 * "불러오기"는 출석 기록·학생 명단에서 채우기만 하고, 그 뒤 손으로 고친 값이 저장된다.
 */
export function BulletinExtrasEditor({
  date,
  value,
  onChange,
  errors,
  revealErrors,
  autoRoster,
}: {
  /** 처음 게시하는 주보인가: 그렇다면 명단을 불러오지 않아도 게시할 때 함께 실린다 */
  autoRoster: boolean;
  /** 주보 날짜 */
  date: string;
  value: ExtrasForm;
  /** 바꿀 칸만 돌려준다. 불러오기처럼 늦게 끝나는 일도 그때의 폼을 기준으로 바꾸게 함수로 받는다 */
  onChange(update: (prev: ExtrasForm) => Partial<ExtrasForm>): void;
  /** 저장을 눌러 막혔을 때만 */
  errors: ExtrasErrors | null;
  revealErrors: number;
}) {
  const { show } = useToast();
  const [loading, setLoading] = useState(false);
  const att = value.att;
  const [classesOpen, setClassesOpen] = useState(false);
  const [peopleOpen, setPeopleOpen] = useState(false);
  useLayoutEffect(() => {
    if (revealErrors) {
      if (errors?.classes.length) setClassesOpen(true);
      if (errors?.birthdays) setPeopleOpen(true);
    }
  }, [revealErrors]);
  const parsed = readExtras(value);
  const counts = parsed.attendance?.students;
  const names = value.newFriends.split('\n').filter((x) => x.trim());
  const birthdayCount = value.birthdays.split('\n').filter((x) => x.trim()).length;
  const rosterCount = (value.roster?.classes ?? []).reduce((n, c) => n + c.students.length, 0);

  async function load() {
    setLoading(true);
    try {
      const r = await loadBulletinExtras(db, date);
      const birthdays = formatBirthdayLines(r.members.birthdays);
      const found = r.attendance;
      if (found) {
        onChange((prev) => ({
          att: attToForm(found, prev.att),
          newFriends: r.members.newFriends.join('\n'),
          birthdays,
          roster: r.members.roster ?? null,
        }));
        show(`${formatMonthDay(found.sunday)} 주일 출석을 불러왔어요`);
      } else {
        onChange(() => ({ birthdays }));
        show('출석 기록이 없어서 생일만 불러왔어요');
      }
    } catch (e) {
      show(describeError(e), 'error');
    } finally {
      setLoading(false);
    }
  }

  const setAtt = (patch: Partial<AttForm>) =>
    onChange((prev) => (prev.att ? { att: { ...prev.att, ...patch } } : {}));
  const setClass = (i: number, patch: Partial<AttClassForm>) =>
    onChange((prev) =>
      prev.att
        ? {
            att: {
              ...prev.att,
              classes: prev.att.classes.map((c, j) => (j === i ? { ...c, ...patch } : c)),
            },
          }
        : {},
    );

  return (
    <div className={s.fields}>
      <div className={s.loadRow}>
        <Button
          variant="secondary"
          size="sm"
          icon={<Icon name="download" size={18} />}
          busy={loading}
          onClick={load}
        >
          출석·새 친구·생일 불러오기
        </Button>
        <p className={s.hint}>
          출석 기록과 학생 명단에서 채워요. 반별 명단(학생 이름과 지난주 출석 표시)도 함께 실려요.
        </p>
      </div>

      {att && (
        <div className={s.att}>
          <p className={s.sunday}>
            <span className={ed.mini}>출석 기준</span>
            <span>{formatMonthDay(att.sunday)} 주일</span>
          </p>
          <p className={s.total}>
            {counts && !parsed.errors?.classes.length
              ? `학생 ${counts.present} / ${counts.total}명`
              : '인원 확인이 필요해요'}
          </p>
          <Disclosure
            title="반별 인원 고치기"
            sub={`${att.classes.length}개 반 · 숫자만 고쳐요`}
            open={classesOpen}
            onOpenChange={setClassesOpen}
          >
            <ul className={s.tallies}>
              {att.classes.map((c, i) => (
                <TallyRow
                  key={c.k}
                  id={`att-${c.k}`}
                  name={classLabel(c.name)}
                  present={c.present}
                  total={c.total}
                  error={errors?.classes.includes(c.k) ?? false}
                  onPresent={(v) => setClass(i, { present: v })}
                  onTotal={(v) => setClass(i, { total: v })}
                />
              ))}
            </ul>
          </Disclosure>
          <ul className={s.tallies}>
            <TallyRow
              id="att-teachers"
              name="교사"
              present={att.teachersPresent}
              total={att.teachersTotal}
              error={errors?.teachers ?? false}
              onPresent={(v) => setAtt({ teachersPresent: v })}
              onTotal={(v) => setAtt({ teachersTotal: v })}
            />
          </ul>
          <p className={s.hint}>교사 칸은 비워 두면 주보에 싣지 않아요.</p>
          <p className={s.hint} data-roster-note>
            {rosterCount
              ? `반별 명단: ${value.roster!.classes.length}개 반 · 학생 ${rosterCount}명의 이름이 실려요. 온 학생은 진한 글씨로 보여요.`
              : autoRoster
                ? '반별 명단을 아직 불러오지 않았어요. 게시할 때 학생 이름과 출석 표시가 함께 실려요. 미리 보려면 「불러오기」를 눌러 주세요.'
                : '이 주보에는 반별 명단이 없어요. 「불러오기」를 눌러야 학생 이름과 출석 표시가 실려요.'}
            {' '}이름과 진한 글씨를 바꾸려면 「출석」에서 고친 뒤 다시 불러와 주세요.
          </p>
          <Button
            variant="ghost"
            size="sm"
            className={ed.add}
            icon={<Icon name="trash" size={18} />}
            onClick={() => onChange(() => ({ att: null, roster: null }))}
          >
            출석 지우기
          </Button>
        </div>
      )}

      <Disclosure
        title="새 친구·생일 고치기"
        sub={`새 친구 ${names.length}명 · 생일 ${birthdayCount}명`}
        open={peopleOpen}
        onOpenChange={setPeopleOpen}
      >
        <div className={s.fields}>
          {names.length > 0 && <p className={s.hint}>{names.join(' · ')}</p>}
          <TextArea
            label="새 친구"
            rows={3}
            value={value.newFriends}
            hint="한 줄에 한 명. 주보를 여는 누구나 볼 수 있어요"
            onChange={(e) => {
              const v = e.target.value;
              onChange(() => ({ newFriends: v }));
            }}
          />
          <TextArea
            label="이번 달 생일"
            rows={4}
            value={value.birthdays}
            hint='한 줄에 "11-20 이름". 주보를 여는 누구나 볼 수 있어요'
            error={errors?.birthdays ? BIRTHDAY_ERROR : null}
            onChange={(e) => {
              const v = e.target.value;
              onChange(() => ({ birthdays: v }));
            }}
          />
        </div>
      </Disclosure>
    </div>
  );
}

/** 한 줄: 이름 | 출석 | 전체, 틀리면 아래에 안내(두 칸 모두 그 안내와 이어진다) */
function TallyRow({
  id,
  name,
  present,
  total,
  error,
  onPresent,
  onTotal,
}: {
  id: string;
  name: string;
  present: string;
  total: string;
  error: boolean;
  onPresent(v: string): void;
  onTotal(v: string): void;
}) {
  const msg = `${id}-msg`;
  const field = (part: 'present' | 'total', label: string, v: string, set: (v: string) => void) => (
    <div className={s.cell}>
      <label className={ed.mini} htmlFor={`${id}-${part}`}>
        <span className="sr-only">{name} </span>
        {label}
      </label>
      <input
        id={`${id}-${part}`}
        className={`${ed.input} ${s.num}`}
        inputMode="numeric"
        autoComplete="off"
        maxLength={4}
        value={v}
        aria-invalid={error || undefined}
        aria-describedby={error ? msg : undefined}
        onChange={(e) => set(e.target.value)}
      />
    </div>
  );
  return (
    <li className={s.tally}>
      <span className={s.tallyName}>{name}</span>
      {field('present', '출석', present, onPresent)}
      {field('total', '전체', total, onTotal)}
      {error && (
        <span className={s.error} id={msg}>
          <Icon name="alert" size={16} />
          {NUMBER_ERROR}
        </span>
      )}
    </li>
  );
}
