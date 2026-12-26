import { useCallback, useEffect } from 'react';
import { BULLETIN_BRAND } from '../app/brand';
import { rememberScrollOnLink } from '../app/leaveGuard';
import { studentHref } from '../app/router';
import { useHistoryFlag } from '../app/useHistoryFlag';
import { useLoader } from '../app/useLoader';
import { useMemberData } from '../app/useMemberData';
import { activeAnnouncements, getBulletin, getSermon, listBulletins } from '../data/content';
import { getChurchInfo } from '../data/info';
import { hasInfoContent } from '../lib/bulletin';
import { formatMonthDay, isDateId } from '../lib/dates';
import { db } from '../lib/firebase';
import { BulletinView } from '../ui/BulletinView';
import { LinkButton } from '../ui/Button';
import { CelebrationBanner } from '../ui/CelebrationBanner';
import { Disclosure } from '../ui/Disclosure';
import { EmptyState } from '../ui/EmptyState';
import { Icon } from '../ui/icons';
import { InfoCard } from '../ui/InfoCard';
import { LoadError } from '../ui/LoadError';
import { Loading } from '../ui/Loading';
import { NewsSection } from '../ui/NewsSection';
import { ScreenThemeButton } from '../ui/Screen';
import type { StudentTabProps } from './types';
import s from '../ui/BulletinPage.module.css';

/**
 * 첫 화면 = 주보 한 장. 이번 주(또는 주소의 날짜) 주보를 종이 순서대로 길게 보여 주고,
 * 아래에 지난 주보·지난 말씀으로 가는 길을 둔다. 이번 주 주보가 아직 없으면 가장 최근 주보를 먼저 보여 준다.
 */
export function BulletinTab({ student, token, sundayId, sub, sessionState, sundayLabel }: StudentTabProps & { sundayLabel: string }) {
  const date = sub && isDateId(sub) ? sub : sundayId;
  // 지난 주보 목록을 펼친 채 다른 화면에 다녀와도 그대로(읽던 높이로 돌아오려면 길이가 같아야 한다)
  const [archiveOpen, setArchiveOpen] = useHistoryFlag('archiveOpen');
  const isThisWeek = date === sundayId;

  const one = useLoader(useCallback(async () => {
    const own = await getBulletin(db, date);
    let bulletin = own?.published ? own : null;
    // 이번 주 주보가 아직 없으면 지난 주보를 먼저 보여 준다(토요일·주일 아침에도 빈 화면이 되지 않게).
    const earlier = !bulletin && date === sundayId
      ? (await listBulletins(db, 8)).find((b) => b.date < sundayId) ?? null : null;
    bulletin ??= earlier;
    const shown = bulletin?.date ?? date;
    // 말씀은 보여 주는 주보의 것, 소식은 지금 주의 것(지난 주보를 대신 보여 줄 때도 「이번 주 소식」은 이번 주).
    const [sermon, announcements] = await Promise.all([getSermon(db, shown), activeAnnouncements(db, date)]);
    return { date, shown, earlier: Boolean(earlier), bulletin, sermon, announcements };
  }, [date, sundayId]));
  // 지난 주보 목록은 따로: 실패해도 이번 주보는 보인다
  const past = useLoader(useCallback(() => listBulletins(db), []));
  // 중등부 안내도 따로: 실패하면 안내 카드만 빠진다
  const church = useLoader(useCallback(() => getChurchInfo(db), []));
  const loaded = one.data?.date === date ? one.data : undefined;
  // 이번 주 주보를 기다리는 중이면, 화면을 다시 볼 때마다 올라왔는지 확인한다(토요일에 열어 둔 화면을 주일에 다시 켤 때).
  const waiting = isThisWeek && loaded !== undefined && (loaded.earlier || !loaded.bulletin);
  const reloadOne = one.reload;
  useEffect(() => {
    if (!waiting) return;
    const check = () => { if (document.visibilityState === 'visible') void reloadOne(); };
    document.addEventListener('visibilitychange', check);
    return () => document.removeEventListener('visibilitychange', check);
  }, [waiting, reloadOne]);
  const shown = loaded?.shown ?? date;
  // 새 친구·생일·섬기는 분·연락처는 잠긴 문서: 학생 세션이 준비된 뒤에만 읽는다
  const members = useMemberData(shown, sessionState === 'ready' || sessionState === 'teacher');

  const info = church.data;
  const information = (showMotto: boolean) => info && hasInfoContent(info, members.info)
    ? <InfoCard info={info} members={members.info} showMotto={showMotto} /> : undefined;

  let main;
  if (!loaded) {
    main = one.error ? <LoadError error={one.error} onRetry={one.reload} audience="student" /> : <Loading />;
  } else if (loaded.bulletin) {
    main = (
      <>
        {loaded.earlier && (
          <p className={s.earlier} role="note">
            <Icon name="info" size={20} />
            <span>이번 주 주보는 아직 준비 중이에요. <b>{formatMonthDay(shown)} 주보</b>를 먼저 보여 드려요.</span>
          </p>
        )}
        <BulletinView coverLabel={BULLETIN_BRAND.label} coverDescription={BULLETIN_BRAND.description}
          bulletin={loaded.bulletin}
          sermon={loaded.sermon}
          announcements={loaded.announcements}
          members={members.bulletin} motto={info?.motto} information={information(false)}
          sermonHref={loaded.sermon ? studentHref(token, 'sermon', shown) : undefined}
        />
      </>
    );
  } else {
    main = (
      <>
        {isThisWeek ? (
          <EmptyState icon="bulletin" title="이번 주 주보가 아직 없어요">
            주보가 올라오면 여기서 바로 볼 수 있어요.
          </EmptyState>
        ) : (
          <EmptyState icon="bulletin" title={`${formatMonthDay(date)} 주보가 없어요`}>
            아래 목록에서 다른 날짜를 골라 보세요.
          </EmptyState>
        )}
        {isThisWeek && loaded.announcements.length > 0 && <NewsSection items={loaded.announcements} />}
      </>
    );
  }

  // 화면 제목은 하나: 주보가 있으면 주보의 「○월 ○일 주일예배」, 없으면 인사말
  const Hello = loaded?.bulletin ? 'p' : 'h1';

  // 지난 주보: 이번 주일까지(미리 올린 다음 주 것은 빼고), 지금 보는 날짜는 빼고
  const pastList = (past.data ?? []).filter((b) => b.date <= sundayId && b.date !== shown && b.date !== sundayId);

  return (
    <div className={s.layout} onClickCapture={rememberScrollOnLink}>
      <header className={s.hello}>
        {isThisWeek ? (
          <div className={s.greeting}>
            <Hello><strong>{student.name}, 반가워요</strong></Hello>
            <span>{sundayLabel}</span>
          </div>
        ) : (
          <div className={s.back}>
            <LinkButton href={studentHref(token)} variant="ghost" size="sm" icon={<Icon name="back" size={18} />}>
              이번 주 주보
            </LinkButton>
            {!loaded?.bulletin && <h1 className="sr-only">{formatMonthDay(date)} 주보</h1>}
          </div>
        )}
        <ScreenThemeButton />
      </header>
      {isThisWeek && <CelebrationBanner student={student} sundayId={sundayId} />}
      {main}
      {(one.error || (loaded && !loaded.bulletin)) && information(true)}
      <nav className={s.more} aria-label="지난 주보와 말씀">
        {past.data === undefined ? (past.error ? <LoadError error={past.error} onRetry={past.reload} audience="student" /> : null) : pastList.length > 0 && (
          <Disclosure title="지난 주보" level={2} open={archiveOpen} onOpenChange={setArchiveOpen}>
            <ul className={s.list}>
              {pastList.map((b) => (
                <li key={b.date}>
                  <a className={s.row} href={studentHref(token, 'bulletin', b.date)}>
                    <span className={s.rowText}>
                      <span className={s.rowDate}>{formatMonthDay(b.date)}</span>
                      {b.sermonTitle && <span className={s.rowMeta}>{b.sermonTitle}</span>}
                    </span>
                    <Icon name="chevronRight" size={20} />
                  </a>
                </li>
              ))}
            </ul>
          </Disclosure>
        )}
        <a className={s.words} href={studentHref(token, 'sermon')}>
          <Icon name="sermon" size={20} />
          <span>지난 말씀 다시 읽기</span>
          <Icon name="chevronRight" size={20} />
        </a>
      </nav>
    </div>
  );
}
