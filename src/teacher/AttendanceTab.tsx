import { useCallback } from 'react';
import { teacherHref } from '../app/router';
import { useLoader } from '../app/useLoader';
import { listAttendanceByDate } from '../data/attendance';
import { listStudents } from '../data/students';
import { isBirthdayWeek } from '../lib/dates';
import { db } from '../lib/firebase';
import { listStreak } from '../lib/streak';
import { LinkButton } from '../ui/Button';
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
  isAdmin,
}: {
  marks: AttendanceMarks;
  classId: string;
  className?: string;
  dateId: string;
  thisSunday: string;
  isAdmin: boolean;
}) {
  const students = useLoader(useCallback(() => listStudents(db, classId), [classId]));
  // useLoader 는 다시 불러오는 동안 앞 값을 그대로 두므로, 어느 날짜의 값인지 함께 들고 다닌다
  const att = useLoader(
    useCallback(async () => ({ dateId, map: await listAttendanceByDate(db, dateId) }), [dateId]),
  );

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
          isAdmin && (
            <LinkButton href={teacherHref('admin', 'roster')} variant="secondary" size="sm">
              학생 명단
            </LinkButton>
          )
        }
      >
        {isAdmin
          ? '학생 명단에서 이 반 학생을 추가해 주세요.'
          : '관리자에게 학생 등록을 부탁해 주세요.'}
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

  return (
    <section className={s.roll} aria-labelledby="roll-count">
      <div className={s.head}>
        <h2 id="roll-count" className={s.count}>
          출석 <span key={n} className={s.number}>{n}</span> / {rows.length}
        </h2>
        {className && <span className={s.className}>{className}</span>}
      </div>
      <p className={s.hint}>이름을 누르면 출석해요. 한 번 더 누르면 취소해요.</p>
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
