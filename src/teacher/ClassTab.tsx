import { useCallback, useState } from 'react';
import { rememberScrollOnLink } from '../app/leaveGuard';
import { teacherHref } from '../app/router';
import { useLoader } from '../app/useLoader';
import { listStudents } from '../data/students';
import { isBirthdayWeek } from '../lib/dates';
import { db } from '../lib/firebase';
import { listStreak } from '../lib/streak';
import { isToken } from '../lib/token';
import { LinkButton } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { Icon } from '../ui/icons';
import { LoadError } from '../ui/LoadError';
import { Loading } from '../ui/Loading';
import { Disclosure } from '../ui/Disclosure';
import { SundayStepper } from '../ui/SundayStepper';
import { Roll } from './AttendanceTab';
import { ClassPicker } from './ClassPicker';
import { StudentDetail } from './StudentDetail';
import type { TeacherTabProps } from './types';
import { useAttendanceMarks } from './useAttendanceMarks';
import { useClassChoice, useMyClasses } from './useClassChoice';
import s from './ClassTab.module.css';

/**
 * 출석: 한 화면에 출석 → 학생(접어 둠)이 이어진다. 반은 맨 위에서 한 번만 고른다(관리자는 모든 반).
 * 학생을 누르면 `#/t/class/{학생 문서 ID}` 상세.
 */
export function ClassTab({ uid, thisSunday, sub }: TeacherTabProps) {
  const classes = useMyClasses();
  const [current, choose] = useClassChoice(classes.data);
  // 학생 상세를 다녀와도 펼친 목록이 그대로 있게 여기 둔다
  const [rosterOpen, setRosterOpen] = useState(false);
  const [dateId, setDateId] = useState(thisSunday);
  // 화면을 켜 둔 채 주가 바뀌면(이번 주일이 다시 계산됨) 새 주일로 옮긴다
  const [seenSunday, setSeenSunday] = useState(thisSunday);
  if (seenSunday !== thisSunday) {
    setSeenSunday(thisSunday);
    setDateId(thisSunday);
  }
  // 반·날짜를 옮기거나 학생 상세를 다녀와도 저장 중인 토글을 잃지 않게 그리드 밖에 둔다
  const marks = useAttendanceMarks(uid);
  const detail = sub !== undefined && isToken(sub);

  if (detail)
    return <StudentDetail key={sub} token={sub} thisSunday={thisSunday} />;

  if (classes.data === undefined) {
    return classes.error ? (
      <LoadError error={classes.error} onRetry={classes.reload} />
    ) : (
      <Loading />
    );
  }
  if (current === null) {
    return (
      <EmptyState
        icon="class"
        title="아직 반이 없어요"
        action={
          <LinkButton href={teacherHref('admin', 'classes')} variant="secondary" size="sm">
            반 만들기
          </LinkButton>
        }
      >
        반·관리자에서 반을 먼저 만들어 주세요.
      </EmptyState>
    );
  }
  const klass = classes.data.find((c) => c.id === current)!;
  return (
    <div className={s.page} onClickCapture={rememberScrollOnLink}>
      <div className={s.controls} data-past={dateId < thisSunday || undefined}>
        <ClassPicker classes={classes.data} value={current} onChange={choose} />
        <SundayStepper
          label="출석 날짜"
          value={dateId}
          thisSunday={thisSunday}
          // 미리 찍기 없음: 앞 주일에 출석 아님(present:false) 기록이 남으면 그 주 연속 출석이 0으로 보인다
          latest={thisSunday}
          onChange={setDateId}
        />
      </div>
      <Roll
        key={current}
        marks={marks}
        classId={current}
        className={klass.name}
        dateId={dateId}
        thisSunday={thisSunday}
      />
      <div className={s.students}>
        <Disclosure title={`${klass.name} 학생 자세히`} sub="출석 기록과 생일을 봐요" level={2}
          open={rosterOpen} onOpenChange={setRosterOpen}>
          <Roster key={current} classId={current} className={klass.name} thisSunday={thisSunday} marks={marks} />
        </Disclosure>
      </div>
    </div>
  );
}

/** 출석 그리드가 이미 "학생 없음"을 알리므로 여기서는 빈 목록이면 한 줄만 남긴다. */
function Roster({
  classId,
  className,
  thisSunday,
  marks,
}: {
  classId: string;
  className: string;
  thisSunday: string;
  /** 방금 찍은 출석이 위 출석 칸과 같은 「○주 연속」으로 보이게 한다 */
  marks: ReturnType<typeof useAttendanceMarks>;
}) {
  const students = useLoader(useCallback(() => listStudents(db, classId), [classId]));
  if (students.data === undefined) {
    return students.error ? (
      <LoadError error={students.error} onRetry={students.reload} />
    ) : (
      <Loading />
    );
  }
  if (students.data.length === 0) return <p className={s.blockHint}>{className}에는 아직 학생이 없어요.</p>;
  return (
    <ul className={s.list} aria-label="학생 목록">
      {students.data.map((st) => {
        const streak = listStreak({ ...st, ...marks.streak(st.id) }, thisSunday);
        const birthday = st.birthday !== null && isBirthdayWeek(st.birthday, thisSunday);
        return (
          <li key={st.id}>
            <a className={s.row} href={teacherHref('class', st.id)}>
              <span className={s.text}>
                <span className={s.name}>{st.name}</span>
                {streak > 0 && <span className={s.meta}>{streak}주 연속</span>}
              </span>
              {birthday && (
                <span className={s.cake}>
                  <Icon name="cake" size={20} label="생일 주간" />
                </span>
              )}
              <Icon name="chevronRight" size={20} />
            </a>
          </li>
        );
      })}
    </ul>
  );
}
