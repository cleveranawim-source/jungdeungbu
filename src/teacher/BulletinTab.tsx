import { focusReturningStoryLink, rememberStoryOrigin, bulletinStoryRoute } from '../app/storyOrigin';
import { useCallback, useState } from 'react';
import { BULLETIN_BRAND } from '../app/brand';
import { teacherHref } from '../app/router';
import { useLoader } from '../app/useLoader';
import { useMemberData } from '../app/useMemberData';
import { activeAnnouncements, getBulletin, getSermon, listBulletins } from '../data/content';
import { getChurchInfo } from '../data/info';
import { hasInfoContent } from '../lib/bulletin';
import { formatMonthDay, isDateId } from '../lib/dates';
import { db } from '../lib/firebase';
import { BulletinView } from '../ui/BulletinView';
import { LinkButton } from '../ui/Button';
import { Disclosure } from '../ui/Disclosure';
import { EmptyState } from '../ui/EmptyState';
import { Icon } from '../ui/icons';
import { InfoCard } from '../ui/InfoCard';
import { LoadError } from '../ui/LoadError';
import { Loading } from '../ui/Loading';
import type { TeacherTabProps } from './types';
import s from './BulletinTab.module.css';

/**
 * 교사 주보: 학생 주보 탭과 같은 한 장 + 중등부 안내 + 지난 주보 목록(`#/t/bulletin/{날짜}`).
 * 학생과 달리 아직 올리지 않은(임시저장) 주보도 "임시저장" 표시와 함께 보여 준다. 고치기는 관리 탭에서.
 */
export function BulletinTab({ thisSunday, sub }: TeacherTabProps) {
  const date = sub && isDateId(sub) ? sub : thisSunday;
  const story = bulletinStoryRoute(teacherHref('bulletin'), sub);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const isThisWeek = date === thisSunday;

  const one = useLoader(useCallback(async () => {
    const [bulletin, sermon, announcements] = await Promise.all([
      getBulletin(db, date), getSermon(db, date), activeAnnouncements(db, date),
    ]);
    return { date, bulletin, sermon, announcements };
  }, [date]));
  // 지난 주보 목록은 따로: 실패해도 이번 주보는 보인다
  const past = useLoader(useCallback(() => listBulletins(db), []));
  // 중등부 안내도 따로: 실패하면 안내 카드만 빠진다
  const church = useLoader(useCallback(() => getChurchInfo(db), []));
  // 새 친구·생일·섬기는 분·연락처는 잠긴 문서: 선생님은 늘 읽는다
  const members = useMemberData(date, true);

  const information = church.data && hasInfoContent(church.data, members.info)
    ? <InfoCard info={church.data} members={members.info} /> : undefined;

  let main;
  if (one.data?.date !== date) {
    main = one.error ? <LoadError error={one.error} onRetry={one.reload} /> : <Loading />;
  } else if (one.data.bulletin) {
    main = (
      <>
        {!story.open && !one.data.bulletin.published && (
          <p className={s.draft}>
            <span className={s.badge}>임시저장</span>
            학생에게는 아직 보이지 않아요
          </p>
        )}
        <BulletinView showDraft={!one.data.bulletin.published} route={story} coverLabel={BULLETIN_BRAND.label} coverDescription={BULLETIN_BRAND.description} bulletin={one.data.bulletin} sermon={one.data.sermon} announcements={one.data.announcements} members={members.bulletin} information={information} />
      </>
    );
  } else {
    main = isThisWeek ? (
      <EmptyState icon="bulletin" title="이번 주 주보가 아직 없어요">
        주보가 올라오면 여기서 볼 수 있어요. 아래에서 지난 주보를 볼 수도 있어요.
      </EmptyState>
    ) : (
      <EmptyState icon="bulletin" title={`${formatMonthDay(date)} 주보가 없어요`}>
        아래 목록에서 다른 날짜를 골라 보세요.
      </EmptyState>
    );
  }

  // 지난 주보: 이번 주일까지(미리 올린 다음 주 것은 빼고), 지금 보는 날짜는 빼고
  const pastList = (past.data ?? []).filter((b) => b.date <= thisSunday && b.date !== date && b.date !== thisSunday);

  return (
    <>
      {!isThisWeek && (
        <div className={s.back}>
          <LinkButton href={teacherHref('bulletin')} variant="ghost" size="sm" icon={<Icon name="back" size={18} />}>
            이번 주 주보
          </LinkButton>
        </div>
      )}
      {main}
      {(one.error || (one.data && !one.data.bulletin)) && information}
      {past.data === undefined ? (past.error ? <LoadError error={past.error} onRetry={past.reload} /> : null) : pastList.length > 0 && (
        <div className={s.archive}>
          <Disclosure title="지난 주보" level={2} open={archiveOpen} onOpenChange={setArchiveOpen}>
            <ul className={s.list}>
              {pastList.map((b) => (
                <li key={b.date}>
                  <a ref={focusReturningStoryLink} onClick={rememberStoryOrigin} className={s.row} href={teacherHref('bulletin', b.date)}>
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
        </div>
      )}
    </>
  );
}
