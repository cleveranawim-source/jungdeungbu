import { useCallback } from 'react';
import { studentHref } from '../app/router';
import { useLoader } from '../app/useLoader';
import { activeAnnouncements, getBulletin, getSermon } from '../data/content';
import { getChurchInfo } from '../data/info';
import { db } from '../lib/firebase';
import { activeStreak } from '../lib/streak';
import { CelebrationBanner } from '../ui/CelebrationBanner';
import { ArchMark } from '../ui/ArchMark';
import { EmptyState } from '../ui/EmptyState';
import { Icon } from '../ui/icons';
import { ThemeVerseHero } from '../ui/ThemeVerseHero';
import { ThemeButton } from '../ui/ThemeButton';
import { useWideMenu } from '../ui/Screen';
import { LoadError } from '../ui/LoadError';
import { Loading } from '../ui/Loading';
import { PlaceInfo } from '../ui/PlaceInfo';
import { NewsSection } from '../ui/NewsSection';
import { Notebook } from './Notebook';
import type { StudentTabProps } from './types';
import s from './HomeTab.module.css';

export function HomeTab({
  student,
  token,
  sundayId,
  sundayLabel,
  weekday,
  greeting,
}: StudentTabProps & { sundayLabel: string; weekday: boolean; greeting: string }) {
  const wide = useWideMenu();
  const { data, error, reload } = useLoader(
    useCallback(async () => {
      const bulletin = await getBulletin(db, sundayId);
      return { sundayId, bulletin: bulletin?.published ? bulletin : null };
    }, [sundayId]),
  );
  const news = useLoader(useCallback(async () => ({
    sundayId, items: await activeAnnouncements(db, sundayId),
  }), [sundayId]));
  const pastWord = useLoader(
    useCallback(async () => {
      if (!weekday) return null;
      return (await getSermon(db, sundayId))?.date ?? null;
    }, [sundayId, weekday]),
  );
  const wordHref = studentHref(
    token,
    'sermon',
    weekday && pastWord.data === sundayId ? sundayId : undefined,
  );
  const banner = <CelebrationBanner student={student} sundayId={sundayId} />;
  const { data: church, loading: churchLoading } = useLoader(
    useCallback(() => getChurchInfo(db), []),
  );
  const streak = activeStreak(student, sundayId);
  const loaded = data?.sundayId === sundayId;
  const bulletin = loaded && data.bulletin;
  const items = news.data?.sundayId === sundayId ? news.data.items : [];
  function visitNews() {
    const target = document.getElementById('home-news');
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: 'center' });
  }
  const stamp = (
    <a className={s.stamp} href={studentHref(token, 'me')}>
      <ArchMark small />{streak ? `${streak}주 연속` : '나의 출석'}<Icon name="chevronRight" size={16} />
    </a>
  );
  return (
    <div className={s.layout}>
      <header className={s.hello}>
        <div className={s.greeting}>
          <h1>{student.name}, 반가워요</h1>
          <span>{sundayLabel}</span>
        </div>
        {!wide && <ThemeButton />}
      </header>
      <ThemeVerseHero loading={churchLoading} motto={church?.motto}>
        {bulletin ? (
          <div className={s.pageBox} data-notebook>
            <div className={s.sheet}>
              <Notebook bulletin={bulletin} href={studentHref(token, 'bulletin', 'read')} />
              {stamp}
            </div>
          </div>
        ) : (
          <div className={s.pending}>
            {!loaded ? (
              error ? <LoadError error={error} onRetry={reload} audience="student" /> : <Loading />
            ) : (
              <EmptyState icon="bulletin" title="이번 주 주보가 아직 없어요">
                주보가 올라오면 여기서 바로 볼 수 있어요.
              </EmptyState>
            )}
          </div>
        )}
      </ThemeVerseHero>
      <div className={s.stops}>
        <p>{greeting}</p>
        {bulletin && <p>{[bulletin.issue, bulletin.scripture].filter(Boolean).join(' · ')}</p>}
        <div className={s.shortcuts}>
          {!bulletin && stamp}
          <a href={wordHref}>{weekday ? '지난 주일 말씀' : '말씀'} <span aria-hidden="true">↗</span></a>
          {items.length > 0 && <button onClick={visitNews}>이번 주 소식 <span aria-hidden="true">↓</span></button>}
        </div>
        {banner}
        {news.error ? (
          <NewsSection id="home-news" items={items}>
            <LoadError error={news.error} onRetry={news.reload} audience="student" />
          </NewsSection>
        ) : items.length > 0 && <NewsSection id="home-news" items={items} />}
        {church && (
          <PlaceInfo info={church} title="주일에 여기서 만나요" level={2} className={s.meeting} />
        )}
      </div>
    </div>
  );
}
