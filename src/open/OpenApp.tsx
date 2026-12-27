// 누구나 보는 화면: 로그인 없이 주보 한 장을 읽고, 기도 제목을 보낸다.
import type { ReactNode } from 'react';
import { useTabNavigate } from '../app/leaveGuard';
import { openHref, teacherHref, type OpenTab } from '../app/router';
import { TabBar, type TabItem } from '../app/TabBar';
import { useChurchDay } from '../app/useTodaySunday';
import { Screen } from '../ui/Screen';
import { BulletinTab } from './BulletinTab';
import { PrayerTab } from './PrayerTab';
import { SermonTab } from './SermonTab';
import type { OpenTabProps } from './types';
import { useSharedSignOut } from './useSharedSignOut';
import s from './OpenApp.module.css';

export interface OpenAppProps {
  tab: OpenTab;
  /** 화면 안의 날짜(지난 주보·말씀). 라우터가 넘긴다 */
  sub?: string;
}

// 첫 화면이 곧 주보다. 말씀은 탭 없이 주보 안에서 들어간다.
type Shown = 'bulletin' | 'prayer';
const TABS: readonly TabItem<Shown>[] = [
  { key: 'bulletin', label: '주보', icon: 'bulletin' },
  { key: 'prayer', label: '기도', icon: 'prayer' },
];

export function OpenApp({ tab, sub }: OpenAppProps) {
  const navigate = useTabNavigate();
  useSharedSignOut();
  // "이번 주" = 가장 가까운 주일. 날이 바뀌거나 화면이 다시 보일 때만 다시 계산
  const { sunday: sundayId, sundayLabel } = useChurchDay();
  const shown: Shown = tab === 'prayer' ? 'prayer' : 'bulletin';
  const props: OpenTabProps = { sundayId, sub };
  const body: Record<OpenTab, ReactNode> = {
    bulletin: <BulletinTab sundayLabel={sundayLabel} {...props} />,
    sermon: <SermonTab {...props} />,
    prayer: <PrayerTab />,
  };
  const title: Partial<Record<OpenTab, string>> = { sermon: '말씀', prayer: '기도' };
  return (
    <Screen
      title={title[tab]}
      landscape
      layout="article"
      tabBar={
        <TabBar
          items={TABS}
          current={shown}
          reselect={tab === 'sermon' || (shown === 'bulletin' && sub !== undefined)}
          onChange={(k) => navigate(openHref(k))}
          label="메뉴"
        />
      }
    >
      {body[tab]}
      {tab === 'bulletin' && sub === undefined && (
        <footer className={s.foot}>
          <a href={teacherHref()}>관리자 로그인</a>
        </footer>
      )}
    </Screen>
  );
}
