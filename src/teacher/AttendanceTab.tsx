import { useCallback } from 'react';
import { teacherHref } from '../app/router';
import { useToast } from '../app/Toast';
import { useLoader } from '../app/useLoader';
import { listAttendanceByDate } from '../data/attendance';
import { listStudents } from '../data/students';
import { formatMonthDay, isBirthdayWeek, shiftDateId } from '../lib/dates';
import { db } from '../lib/firebase';
import { listStreak } from '../lib/streak';
import { Button, LinkButton } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { Icon } from '../ui/icons';
import { LoadError } from '../ui/LoadError';
import { Loading } from '../ui/Loading';
import type { AttendanceMarks } from './useAttendanceMarks';
import s from './AttendanceTab.module.css';

/** 한 반의 출석 그리드. 반이 바뀌면 key 로 새로 만든다. */
export function Roll({
  marks,
  classId,
  className,
  dateId,
  thisSunday,
}: {
  marks: AttendanceMarks;
  classId: string;
  className?: string;
  dateId: string;
  thisSunday: string;
}) {
  const students = useLoader(useCallback(() => listStudents(db, classId), [classId]));
  // useLoader 는 다시 불러오는 동안 앞 값을 그대로 두므로, 어느 날짜의 값인지 함께 들고 다닌다
  const att = useLoader(
    useCallback(async () => ({ dateId, map: await listAttendanceByDate(db, dateId) }), [dateId]),
  );

  // 「지난주 출석대로 채우기」의 바탕: 지난주일의 출석. 못 읽어도 출석 표시는 그대로 할 수 있다(단추만 없다).
  const lastSunday = shiftDateId(dateId, -7);
  const before = useLoader(
    useCallback(async () => ({ dateId, map: await listAttendanceByDate(db, lastSunday) }), [dateId, lastSunday]),
  );
  const { show } = useToast();

  if (students.data === undefined) {
    return students.error ? (
      <LoadError error={students.error} onRetry={students.reload} />
    ) : (
      <Loading />
    );
  }
  if (students.data.length === 0) {
    return (
      <EmptyState
        icon="class"
        title="이 반에는 아직 학생이 없어요"
        action={
          <LinkButton href={teacherHref('admin', 'roster')} variant="secondary" size="sm">
            학생 명단
          </LinkButton>
        }
      >
        학생 명단에서 이 반 학생을 추가해 주세요.
      </EmptyState>
    );
  }
  const map = att.data?.dateId === dateId ? att.data.map : undefined;
  if (map === undefined) {
    return att.error && !att.loading ? (
      <LoadError error={att.error} onRetry={att.reload} />
    ) : (
      <Loading />
    );
  }

  // 출석 인원은 반의 활성 학생만 센다(맵에는 재발급된 옛 토큰도 섞여 있다)
  const rows = students.data.map((st) => ({
    st,
    on: marks.present(dateId, st.id, map.get(st.id) === true),
  }));
  const n = rows.filter((r) => r.on).length;
  // 지난주에 왔고 아직 표시하지 않은 학생. 저절로 채우지 않는다 — 단추를 눌러야 표시한다.
  const lastMap = before.data?.dateId === dateId ? before.data.map : undefined;
  const cameLast = rows.filter((r) => lastMap?.get(r.st.id) === true);
  const toFill = cameLast.filter((r) => !r.on);
  function fillFromLastWeek() {
    for (const { st } of toFill) marks.toggle(dateId, st.id, false);
    show(`지난주에 온 ${toFill.length}명을 표시했어요. 오늘 안 온 학생은 눌러서 빼 주세요`);
  }

  return (
    <section className={s.roll} aria-labelledby="roll-count">
      <div className={s.head}>
        <h2 id="roll-count" className={s.count}>
          출석 <span key={n} className={s.number}>{n}</span> / {rows.length}
        </h2>
        {className && <span className={s.className}>{className}</span>}
      </div>
      <p className={s.hint}>이름을 누르면 출석해요. 한 번 더 누르면 취소해요.</p>
      {toFill.length > 0 && (
        <div className={s.fill}>
          <Button variant="secondary" size="sm" icon={<Icon name="copy" size={18} />} onClick={fillFromLastWeek}>
            지난주 출석대로 채우기
          </Button>
          <span>
            {formatMonthDay(lastSunday)}에 온 {cameLast.length}명
            {toFill.length < cameLast.length && ` 가운데 아직 표시하지 않은 ${toFill.length}명`}
          </span>
        </div>
      )}
      <ul className={s.grid}>
        {rows.map(({ st, on }, index) => {
          const busy = marks.pending(dateId, st.id);
          const streak = listStreak({ ...st, ...marks.streak(st.id) }, thisSunday);
          const birthday = st.birthday !== null && isBirthdayWeek(st.birthday, dateId);
          return (
            <li key={st.id}>
              <button
                type="button"
                className={s.student}
                aria-pressed={on}
                aria-busy={busy || undefined}
                onClick={() => {
                  try {
                    navigator.vibrate?.(10);
                  } catch {
                    /* 진동 없는 기기 */
                  }
                  marks.toggle(dateId, st.id, on);
                }}
              >
                <span className={s.tick} aria-hidden="true">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <span className={s.name}>{st.name}</span>
                {(streak > 0 || birthday) && (
                  <span className={s.marks}>
                    {birthday && <Icon name="cake" size={16} label="생일 주간" />}
                    {streak > 0 && (
                      <span>
                        <span aria-hidden="true">{streak}주 연속</span>
                        <span className="sr-only">{streak}주 연속 출석</span>
                      </span>
                    )}
                  </span>
                )}
                <span className={s.state} aria-hidden="true">
                  {on && <Icon name="check" size={16} />}{on ? '출석' : '미표시'}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
