import { useCallback, useEffect, useState } from 'react';
import type { Student, WithId } from '../types';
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
import { SectionJump } from '../ui/SectionJump';
import { SundayStepper } from '../ui/SundayStepper';
import { Roll } from './AttendanceTab';
import { ClassPicker } from './ClassPicker';
import { StudentDetail } from './StudentDetail';
import { ClassPrayers } from './TeacherPrayerTab';
import type { TeacherTabProps } from './types';
import { useAttendanceMarks } from './useAttendanceMarks';
import { useClassChoice, useMyClasses } from './useClassChoice';
import s from './ClassTab.module.css';

/**
 * 우리 반: 한 화면에 출석 → 학생(접어 둠) → 기도 제목이 이어진다. 반은 맨 위에서 한 번만 고른다.
 * 학생을 누르면 `#/t/class/{토큰}` 상세. 예전 주소 `#/t/prayer` 로 오면 기도 제목 자리로 내려간다.
 */
export function ClassTab({ uid, teacher, thisSunday, sub, jump }: TeacherTabProps & { jump?: 'prayers' }) {
  const isAdmin = teacher.role === 'admin';
  const classes = useMyClasses(teacher);
  const [current, choose] = useClassChoice(classes.data);
  // 목록에서 상세로 갈 때만 넘길 학생들이 있다. 주소를 직접 열면 한 명만 보여 준다.
  const [classmates, setClassmates] = useState<WithId<Student>[]>();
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
  const ready = current !== null && !detail;
  useEffect(() => {
    if (!ready || jump !== 'prayers') return;
    const target = document.getElementById('class-prayers');
    if (!target) return;
    target.focus({ preventScroll: true });
    const go = () => target.scrollIntoView({ block: 'start' });
    go();
    // 출석 명단이 늦게 도착해 위쪽이 길어지면 다시 맞춘다. 사람이 움직이면, 또는 잠깐 뒤에는 그만둔다.
    const observer = new ResizeObserver(go);
    const controller = new AbortController();
    const stop = () => {
      window.clearTimeout(timer);
      observer.disconnect();
      controller.abort();
    };
    const timer = window.setTimeout(stop, 2000);
    observer.observe(document.body);
    for (const event of ['wheel', 'touchstart', 'keydown', 'pointerdown']) {
      window.addEventListener(event, stop, { signal: controller.signal });
    }
    return stop;
  }, [ready, jump]);

  if (detail)
    return <StudentDetail key={sub} token={sub} teacher={teacher} thisSunday={thisSunday} classmates={classmates} />;

  if (classes.data === undefined) {
    return classes.error ? (
      <LoadError error={classes.error} onRetry={classes.reload} />
    ) : (
      <Loading />
    );
  }
  if (current === null) {
    return isAdmin ? (
      <EmptyState
        icon="class"
        title="아직 반이 없어요"
        action={
          <LinkButton href={teacherHref('admin', 'classes')} variant="secondary" size="sm">
            반 만들기
          </LinkButton>
        }
      >
        반·교사에서 반을 먼저 만들어 주세요.
      </EmptyState>
    ) : (
      <EmptyState icon="class" title="담당 반이 없어요">
        관리자에게 담당 반을 정해 달라고 해 주세요.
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
      <nav className={s.jumps} aria-label="이 화면 아래쪽">
        <SectionJump target="class-prayers">{klass.name} 기도 제목</SectionJump>
      </nav>
      <Roll
        key={current}
        marks={marks}
        classId={current}
        className={klass.name}
        dateId={dateId}
        thisSunday={thisSunday}
        isAdmin={isAdmin}
      />
      <div className={s.students}>
        <Disclosure title={`${klass.name} 학생 자세히`} sub="출석 기록·생일을 보고, 개인 링크와 QR을 전해요" level={2}
          open={rosterOpen} onOpenChange={setRosterOpen}>
          <Roster key={current} classId={current} className={klass.name} thisSunday={thisSunday} marks={marks} onOpen={setClassmates} />
        </Disclosure>
      </div>
      <div role="region" className={s.block} id="class-prayers" tabIndex={-1} aria-labelledby="class-prayers-title">
        <h2 id="class-prayers-title" className={s.blockTitle}>{klass.name} 기도 제목</h2>
        <ClassPrayers key={current} classId={current} className={klass.name} />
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
  onOpen,
}: {
  classId: string;
  className: string;
  thisSunday: string;
  /** 방금 찍은 출석이 위 출석 칸과 같은 「○주 연속」으로 보이게 한다 */
  marks: ReturnType<typeof useAttendanceMarks>;
  onOpen(students: WithId<Student>[]): void;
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
            <a className={s.row} href={teacherHref('class', st.id)} onClick={() => onOpen(students.data!)}>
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
