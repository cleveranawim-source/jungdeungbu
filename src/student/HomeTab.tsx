import { focusReturningStoryLink, rememberStoryOrigin } from '../app/storyOrigin';
import { useCallback } from 'react';
import { studentHref } from '../app/router';
import { useLoader } from '../app/useLoader';
import { activeAnnouncements, getBulletin, getSermon } from '../data/content';
import { getChurchInfo } from '../data/info';
import { db } from '../lib/firebase';
import { CelebrationBanner } from '../ui/CelebrationBanner';
import { Atlas } from '../ui/Atlas';
import { activeStreak } from '../lib/streak';
import { EmptyState } from '../ui/EmptyState';
import { Icon } from '../ui/icons';
import { ThemeVerseHero } from '../ui/ThemeVerseHero';
import { LoadError } from '../ui/LoadError';
import { Loading } from '../ui/Loading';
import { PlaceInfo } from '../ui/PlaceInfo';
import { NewsSection } from '../ui/NewsSection';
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
  return (
    <div className={s.layout}>
      <header className={s.sky}>
        <h1>{student.name}, 반가워요</h1>
        <p><span>{greeting}</span> · <span>{sundayLabel}</span></p>
      </header>
      <ThemeVerseHero loading={churchLoading} motto={church?.motto}>
        <div className={s.map} data-weekday={weekday} data-published={Boolean(bulletin)}>
          {weekday ? <Atlas scene="weekday" /> : <Atlas scene="home" />}
          <a className={s.pin} href={studentHref(token, 'me')}>
            {streak ? `함께한 ${streak}주` : '나의 지도'} <span aria-hidden="true">↗</span>
          </a>
          <a className={s.word} href={wordHref}>
            {weekday ? '지난 주일 말씀' : '말씀'} <span aria-hidden="true">↗</span>
          </a>
          {items.length > 0 && (
            <button className={s.newsPin} onClick={visitNews}>
              이번 주 소식 <span aria-hidden="true">↓</span>
            </button>
          )}
        </div>
        <div className={s.dock}>
          {bulletin ? (
            <section className={s.weekly}>
              {bulletin.issue && <p className={s.date}>{bulletin.issue}</p>}
              <h2 className={s.title}>{bulletin.sermonTitle || '이번 주 주보'}</h2>
              {bulletin.scripture && <p className={s.scripture}>{bulletin.scripture}</p>}
              <a
                ref={focusReturningStoryLink}
                onClick={rememberStoryOrigin}
                className={s.action}
                href={studentHref(token, 'bulletin', 'read')}
              >
                이번 주 주보 보기 <Icon name="chevronRight" size={20} />
              </a>
            </section>
          ) : !loaded ? (
            error ? (
              <LoadError error={error} onRetry={reload} audience="student" />
            ) : (
              <Loading />
            )
          ) : (
            <EmptyState icon="bulletin" title="이번 주 주보가 아직 없어요">
              주보가 올라오면 여기서 바로 볼 수 있어요.
            </EmptyState>
          )}
        </div>
      </ThemeVerseHero>
      <div className={s.stops}>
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
