// 누구나 보는 화면: 로그인 없이 이번 주 주보를 읽는다. 기도 제목은 보낼 때만 Google 계정으로 로그인한다(PrayerSheet).
// 구성은 종이 주보의 ‘면’이 아니라 내용 종류다 — 아래 탭 다섯: 이번 주 · 소식 · 우리 반 · 안내 · 리조이스(그 주 찬양 미리 듣기).
import { useState, type ReactNode } from 'react';
import { adminReturnHref } from '../admin/studentView';
import { BULLETIN_BRAND } from '../app/brand';
import { rememberScrollOnLink, useTabNavigate } from '../app/leaveGuard';
import { openHref, type OpenTab } from '../app/router';
import { TabBar, type TabItem } from '../app/TabBar';
import { useChurchDay } from '../app/useTodaySunday';
import { formatMonthDay, isDateId, shiftDateId } from '../lib/dates';
import { Icon } from '../ui/icons';
import { Lettered, Mast, splitMotto, type MastArt } from '../ui/Mast';
import { Shell } from '../ui/Shell';
import { PastBulletin } from './PastBulletin';
import { PrayerSheet } from './PrayerSheet';
import { RejoiceScreen } from './RejoiceScreen';
import { ArchiveScreen, ClassScreen, GuideScreen, NewsScreen, WeekScreen } from './screens';
import { SermonScreen } from './SermonScreen';
import { useAdminHere } from './useAdminHere';
import { useSharedSignOut } from './useSharedSignOut';
import { useWeek } from './useWeek';
import s from './OpenApp.module.css';

export interface OpenAppProps {
  tab: OpenTab;
  /** 화면 안의 날짜(지난 주보·말씀)나 안쪽 화면 이름. 라우터가 넘긴다 */
  sub?: string;
}

type Shown = 'bulletin' | 'news' | 'class' | 'guide' | 'rejoice';
const TABS: readonly TabItem<Shown>[] = [
  { key: 'bulletin', label: '이번 주', icon: 'week' },
  { key: 'news', label: '소식', icon: 'megaphone' },
  { key: 'class', label: '우리 반', icon: 'people' },
  { key: 'guide', label: '안내', icon: 'info' },
  { key: 'rejoice', label: '리조이스', icon: 'music' },
];
const ART: Record<Shown, MastArt> = { bulletin: 'wall', news: 'hang', class: 'print', guide: 'walk', rejoice: 'praise' };
const NAME: Record<Shown, string> = { bulletin: '이번 주', news: '소식', class: '우리 반', guide: '안내', rejoice: '리조이스' };

export function OpenApp({ tab, sub }: OpenAppProps) {
  const navigate = useTabNavigate();
  useSharedSignOut();
  // 관리자로 로그인한 사람에게만: 방금 있던 관리 화면으로 돌아가는 길(docs/intent/view-as-student.md)
  const admin = useAdminHere();
  const [adminHref] = useState(() => adminReturnHref());
  // "이번 주" = 가장 가까운 주일. 날이 바뀌거나 화면이 다시 보일 때만 다시 계산
  const { sunday: sundayId, weekday } = useChurchDay();
  const week = useWeek(sundayId, sundayId);
  // `#/prayer` 로 들어오면 이번 주 화면 위에 기도 제목 쓰기를 연다
  // 단추로 연 창은 그 화면에 있는 동안만 열려 있다: 뒤로 가기 등으로 화면이 바뀌면 함께 닫힌다(적던 글도 지워진다).
  const here = `${tab}/${sub ?? ''}`;
  const [askedAt, setAskedAt] = useState<string | null>(null);
  const prayerOpen = askedAt === here || tab === 'prayer';
  function closePrayer() {
    setAskedAt(null);
    if (tab === 'prayer') location.replace(openHref());
  }

  const date = sub && isDateId(sub) ? sub : undefined;
  const past = tab === 'bulletin' && date !== undefined && date !== sundayId;
  const shown: Shown = tab === 'news' || tab === 'class' || tab === 'guide' || tab === 'rejoice' ? tab : 'bulletin';
  const home = <span>{BULLETIN_BRAND.label}</span>;
  const back = (href: string, label: string) => (
    <a href={href}><Icon name="back" size={20} />{label}</a>
  );
  const sunday = `${formatMonthDay(week.shown)} 주일`;

  let view: string = shown;
  let mast: ReactNode;
  let compact: ReactNode;
  let body: ReactNode;
  // 고른 탭 아래의 다른 화면에 있으면 같은 탭을 다시 눌러 탭의 처음으로 간다
  let inner = false;

  if (past) {
    view = `bulletin/${date}`;
    inner = true;
    mast = <Mast art="wall" lead={back(openHref(), '이번 주')} title={formatMonthDay(date)} date="지난 주보" />;
    compact = <>{back(openHref(), '이번 주')}<span>{formatMonthDay(date)} 주보</span></>;
    body = <PastBulletin date={date} sundayId={sundayId} church={week.church} />;
  } else if (tab === 'sermon') {
    view = `sermon/${date ?? ''}`;
    inner = true;
    const from = date && date !== week.shown ? back(openHref('sermon'), '지난 말씀') : back(openHref(), '이번 주');
    // 「오늘」은 실제 이번 주일의 말씀에만 붙인다(지난 주보를 대신 보여 주는 동안의 지난주 말씀은 그냥 「말씀」)
    const title = date ? (date === sundayId ? '오늘 말씀' : '말씀') : '지난 말씀';
    mast = <Mast art="print" lead={from} title={title} date={date ? `${formatMonthDay(date)} 주일` : undefined} />;
    compact = <>{from}<span>{title}</span></>;
    body = <SermonScreen date={date} sundayId={sundayId} />;
  } else if (tab === 'guide' && sub === 'archive') {
    view = 'guide/archive';
    inner = true;
    mast = <Mast art="walk" lead={back(openHref('guide'), '안내')} title="지난 주보" />;
    compact = <>{back(openHref('guide'), '안내')}<span>지난 주보</span></>;
    body = <ArchiveScreen sundayId={sundayId} shown={week.shown} />;
  } else if (tab === 'rejoice') {
    // 날짜가 붙으면 그 주일만 보는 화면(지난 찬양). 탭의 처음은 이번 주 찬양과 지난 찬양 목록이다.
    view = `rejoice/${date ?? ''}`;
    inner = date !== undefined;
    if (date) {
      const lead = back(openHref('rejoice'), '리조이스');
      mast = <Mast art="praise" lead={lead} title={formatMonthDay(date)} date={date < sundayId ? '지난 찬양' : '주일 찬양'} />;
      compact = <>{lead}<span>{formatMonthDay(date)} 찬양</span></>;
    } else {
      mast = <Mast art="praise" lead={home} title={NAME.rejoice} date="주일 찬양 미리 듣기" />;
      compact = <><strong>{NAME.rejoice}</strong><span>주일 찬양 미리 듣기</span></>;
    }
    body = <RejoiceScreen sundayId={sundayId} comingId={weekday ? shiftDateId(sundayId, 7) : sundayId} date={date} />;
  } else if (shown === 'bulletin') {
    // 첫 화면의 머리는 올해 표어다. 안내가 도착하기 전에는 비워 두었다가(자리 높이는 그대로) 한 번에 그린다.
    const motto = week.church?.motto.title.trim() || (week.churchReady ? BULLETIN_BRAND.label : '');
    const issue = week.loaded?.bulletin?.issue?.trim();
    mast = (
      <Mast variant="cover" art="wall" lead={home} letters={splitMotto(motto).longest || undefined}
        title={motto ? <Lettered text={motto} /> : <span className="sr-only">{BULLETIN_BRAND.label}</span>}
        date={<><span>{sunday}</span>{issue && <span className={s.issue}>{issue}</span>}</>} />
    );
    compact = <><strong>이번 주</strong><span>{sunday}</span></>;
    body = <WeekScreen week={week} sundayId={sundayId} />;
  } else {
    mast = <Mast art={ART[shown]} lead={home} title={NAME[shown]} date={shown === 'guide' ? undefined : sunday} />;
    compact = <><strong>{NAME[shown]}</strong>{shown !== 'guide' && <span>{sunday}</span>}</>;
    body = shown === 'news' ? <NewsScreen week={week} />
      : shown === 'class' ? <ClassScreen week={week} />
      : <GuideScreen week={week} sundayId={sundayId} />;
  }

  return (
    <>
      <Shell
        view={view}
        onClickCapture={rememberScrollOnLink}
        mast={mast}
        compact={compact}
        ask={
          <>
            {admin && (
              <a className={s.admin} href={adminHref} aria-label="관리로 돌아가기">
                <Icon name="back" size={18} /><span>관리<span className={s.more}>로 돌아가기</span></span>
              </a>
            )}
            <button type="button" className={s.ask} onClick={() => setAskedAt(here)}>
              <Icon name="write" size={19} />기도 제목
            </button>
          </>
        }
        tabBar={
          <TabBar items={TABS} current={shown} reselect={inner} label="메뉴"
            onChange={(k) => navigate(openHref(k))} />
        }
      >
        {body}
      </Shell>
      <PrayerSheet open={prayerOpen} onClose={closePrayer} />
    </>
  );
}
