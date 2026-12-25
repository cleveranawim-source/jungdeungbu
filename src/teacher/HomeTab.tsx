import { useCallback, useId, type ReactNode } from 'react';
import { teacherHref } from '../app/router';
import { useLoader } from '../app/useLoader';
import { listAttendanceByDate } from '../data/attendance';
import { getBulletin } from '../data/content';
import { getChurchInfo } from '../data/info';
import { listClassPrayers, listTeacherPrayers } from '../data/prayers';
import { listStudents } from '../data/students';
import { toDateId } from '../lib/dates';
import { db } from '../lib/firebase';
import { Icon, type IconName } from '../ui/icons';
import { InkArt } from '../ui/InkArt';
import { ThemeVerseHero } from '../ui/ThemeVerseHero';
import { ThemeButton } from '../ui/ThemeButton';
import { useWideMenu } from '../ui/Screen';
import { attendanceSummary, attendanceTotals, recentPrayerSummary } from './homeSummary';
import type { HomePrayerCache } from './homePrayerCache';
import type { TeacherTabProps } from './types';
import { useMyClasses, type Cls } from './useClassChoice';
import s from './HomeTab.module.css';

function OverviewLink({ tab, icon, title, children }: {
  tab: 'attendance' | 'bulletin' | 'prayer';
  icon: IconName;
  title: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <a className={tab === 'attendance' ? s.roll : s.card} href={teacherHref(tab)} aria-labelledby={id} aria-describedby={id + '-summary'}>
      <h3 id={id}><Icon name={icon} size={20} />{title}</h3>
      <div id={id + '-summary'} className={s.description}>{children}</div>
      {tab === 'attendance' ? (
        <b className={s.cta}>출석 부르기 <span aria-hidden="true">→</span></b>
      ) : <Icon name="chevronRight" size={18} />}
    </a>
  );
}

function Attendance({ classes, sunday }: { classes: Cls[]; sunday: string }) {
  const { data, error } = useLoader(useCallback(async () => {
    const [marks, rosters] = await Promise.all([
      listAttendanceByDate(db, sunday),
      Promise.all(classes.map(c => listStudents(db, c.id))),
    ]);
    return classes.map((c, i) => ({ ...attendanceSummary(rosters[i], marks), id: c.id, name: c.name }));
  }, [classes, sunday]));
  if (!data || error) return <p>{error ? '불러오지 못했어요' : '불러오는 중이에요'}</p>;
  const { present, total, recordedClasses } = attendanceTotals(data);
  const countLabel = !total ? '학생 없음' : recordedClasses ? `${present} / ${total}명` : '아직 출석 전';
  const remaining = data.length - recordedClasses;
  const today = toDateId(new Date());
  const label = sunday === today ? '오늘 출석' : sunday < today ? '지난 주일 출석' : '다가오는 주일 출석';
  return (
    <>
      <div className={s.figure}>
        <div>
          <p>{label}</p>
          {data.length >= 3 ? <p>전체 <strong>{countLabel}</strong></p> : <strong>{countLabel}</strong>}
        </div>
        <InkArt scene="teacher" priority />
      </div>
      {data.length >= 3 ? (
        <div className={s.totals}>
          <p>{remaining ? `${data.length}개 반 중 ${remaining}개 반이 입력 전이에요.` : `${data.length}개 반 모두 입력했어요.`}</p>
        </div>
      ) : (
        <dl className={s.classes}>
          {data.map(row => (
            <div key={row.id}>
              <dt>{row.name}</dt>
              <dd>
                {row.total === 0 ? '학생 없음' : (
                  <>
                    {row.recorded ? <strong>{row.present} / </strong> : '아직 출석 전 · '}
                    전체 {row.total}명
                  </>
                )}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </>
  );
}

function RecentPrayers({ classes, sunday, cache }: { classes: Cls[]; sunday: string; cache: HomePrayerCache }) {
  const { data, error } = useLoader(useCallback(() => {
    const ids = classes.map(c => c.id);
    return cache(sunday, ids, async () => {
      const [shared, privatePrayers] = await Promise.all([
        Promise.all(ids.map(id => listClassPrayers(db, id))),
        listTeacherPrayers(db, ids),
      ]);
      return recentPrayerSummary(shared, privatePrayers, Date.now());
    });
  }, [classes, sunday, cache]));
  if (!data || error) return <p>{error ? '불러오지 못했어요' : '불러오는 중이에요'}</p>;
  return <p>{data.count ? `최근 7일 새 기도 ${data.count}개${data.limited ? ' 이상' : ''}` : '새 기도 없음'}</p>;
}

type HomeProps = Pick<TeacherTabProps, 'teacher' | 'thisSunday'> & { prayerCache: HomePrayerCache; sundayLabel: string; name: string; greeting: string };

export function HomeTab(props: HomeProps) {
  const church = useLoader(useCallback(() => getChurchInfo(db), []));
  // 날짜·권한 범위가 바뀌는 렌더부터 새 요약을 읽는다. 표어는 연간 자료다.
  const scope = JSON.stringify([props.thisSunday, props.teacher.role, props.teacher.classIds]);
  return (
    <>
      <WeeklyOverview key={scope} {...props} />
      <div className={s.motto}><ThemeVerseHero compact loading={church.loading} motto={church.data?.motto} /></div>
    </>
  );
}

function WeeklyOverview({ teacher, thisSunday, prayerCache, sundayLabel, name, greeting }: HomeProps) {
  const wide = useWideMenu();
  const bulletin = useLoader(useCallback(() => getBulletin(db, thisSunday), [thisSunday]));
  const classes = useMyClasses(teacher);
  const available = classes.error ? undefined : classes.data;
  const empty = teacher.role === 'admin' ? '아직 반이 없어요' : '담당 반이 없어요';
  const classStatus = classes.error ? '불러오지 못했어요' : classes.data ? empty : '불러오는 중이에요';
  return (
    <section className={s.overview}>
      <div className={s.feature}>
        <header>
          <div className={s.date}>
            <p>{sundayLabel}</p>
            {!wide && <ThemeButton onArt className={s.theme} />}
          </div>
          <h1>{name}, 반가워요</h1>
          <p>{greeting}</p>
          <h2 className="sr-only">이번 주 한눈에</h2>
        </header>
        {classes.data?.length === 0 && !classes.error && (
          teacher.role === 'admin'
            ? <a className={s.manage} href={teacherHref('admin', 'classes')}>반 만들기</a>
            : <p>관리자에게 담당 반을 정해 달라고 해 주세요.</p>
        )}
        <OverviewLink tab="attendance" title={teacher.role === 'admin' ? '전체 출석' : '우리 반 출석'} icon="attendance">
          {available?.length ? <Attendance classes={available} sunday={thisSunday} /> : <p>{classStatus}</p>}
        </OverviewLink>
      </div>
      <div className={s.grid}>
        <OverviewLink tab="bulletin" title="이번 주 주보" icon="bulletin">
          <p>{bulletin.error ? '불러오지 못했어요' : bulletin.data === undefined ? '불러오는 중이에요' : bulletin.data?.published ? '게시됨' : '아직 게시 전'}</p>
        </OverviewLink>
        <OverviewLink tab="prayer" title="새 기도 제목" icon="prayer">
          {available?.length ? <RecentPrayers classes={available} sunday={thisSunday} cache={prayerCache} /> : <p>{classStatus}</p>}
        </OverviewLink>
      </div>
    </section>
  );
}
