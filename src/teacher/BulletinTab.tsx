import { useCallback, useEffect, useRef } from 'react';
import { teacherHref } from '../app/router';
import { useLoader } from '../app/useLoader';
import { useMemberData } from '../app/useMemberData';
import { activeAnnouncements, getBulletin, getSermon, listBulletins } from '../data/content';
import { getChurchInfo } from '../data/info';
import { formatMonthDay, isDateId } from '../lib/dates';
import { db } from '../lib/firebase';
import { FullSheet } from '../sheet/FullSheet';
import { emptySheet, sheetModel } from '../sheet/model';
import { Action, Articles, LinkRows, Part } from '../sheet/parts';
import { EmptyState } from '../ui/EmptyState';
import { Icon } from '../ui/icons';
import { LoadError } from '../ui/LoadError';
import { Loading } from '../ui/Loading';
import { useReveal } from '../ui/motion';
import s from '../sheet/Sheet.module.css';
import type { TeacherTabProps } from './types';

/**
 * 관리자 첫 화면 = 이번 주 주보 한 부를 처음부터 끝까지 확인한다 + 지난 주보 목록(`#/t/bulletin/{날짜}`).
 * 누구나 보는 화면과 달리 아직 올리지 않은(임시저장) 주보도 "임시저장" 표시와 함께 보여 준다. 고치기는 관리 탭에서.
 */
export function BulletinTab({ thisSunday, sub }: TeacherTabProps) {
  const date = sub && isDateId(sub) ? sub : thisSunday;
  const isThisWeek = date === thisSunday;

  const one = useLoader(useCallback(async () => {
    const own = await getBulletin(db, date);
    // 이번 주 주보를 아직 쓰지 않았으면 지난 주보를 먼저 보여 준다.
    const earlier = !own && date === thisSunday
      ? (await listBulletins(db, 8)).find((b) => b.date < thisSunday) ?? null : null;
    const bulletin = own ?? earlier;
    const shown = bulletin?.date ?? date;
    // 말씀은 보여 주는 주보의 것, 소식은 지금 주의 것(지난 주보를 대신 보여 줄 때도 「이번 주 소식」은 이번 주).
    const [sermon, announcements] = await Promise.all([getSermon(db, shown), activeAnnouncements(db, date)]);
    return { date, shown, earlier: Boolean(earlier), bulletin, sermon, announcements };
  }, [date, thisSunday]));
  // 지난 주보 목록은 따로: 실패해도 이번 주보는 보인다
  const past = useLoader(useCallback(() => listBulletins(db), []));
  // 중등부 안내도 따로: 실패하면 안내 구역만 빠진다
  const church = useLoader(useCallback(() => getChurchInfo(db), []));
  const loaded = one.data?.date === date ? one.data : undefined;
  // 이번 주 주보를 기다리는 중이면, 화면을 다시 볼 때마다 올라왔는지 확인한다(금·토요일에 열어 둔 화면을 주일에 다시 켤 때).
  const waiting = isThisWeek && loaded !== undefined && (loaded.earlier || !loaded.bulletin);
  const reloadOne = one.reload;
  useEffect(() => {
    if (!waiting) return;
    const check = () => { if (document.visibilityState === 'visible') void reloadOne(); };
    document.addEventListener('visibilitychange', check);
    return () => document.removeEventListener('visibilitychange', check);
  }, [waiting, reloadOne]);
  const shown = loaded?.shown ?? date;
  // 새 친구·생일·섬기는 분·연락처는 잠긴 문서: 관리자는 늘 읽는다
  const members = useMemberData(shown, true);
  const root = useRef<HTMLDivElement>(null);
  useReveal(root, [loaded, members.bulletin, members.info, church.data, past.data]);

  let main;
  if (!loaded) {
    main = <div className={s.page}>{one.error ? <LoadError error={one.error} onRetry={one.reload} /> : <Loading />}</div>;
  } else if (loaded.bulletin) {
    const draft = !loaded.bulletin.published;
    main = (
      <>
        {(loaded.earlier || draft) && (
          <div className={s.page}>
            {loaded.earlier && (
              <p className={s.note} role="note">
                <Icon name="info" size={20} />
                <span>이번 주 주보는 아직 준비 중이에요. <b>{formatMonthDay(shown)} 주보</b>를 먼저 보여 드려요.</span>
              </p>
            )}
            {draft && (
              <p className={s.note} data-draft>
                <Icon name="write" size={20} />
                <span><b>임시저장</b> 학생에게는 아직 보이지 않아요</span>
              </p>
            )}
          </div>
        )}
        <FullSheet key={shown} wordLabel={shown === thisSunday ? '오늘 말씀' : '말씀'} m={sheetModel({
          bulletin: loaded.bulletin, sermon: loaded.sermon, announcements: loaded.announcements,
          members: members.bulletin, church: church.data, memberInfo: members.info,
        })} />
      </>
    );
  } else {
    main = (
      <div className={s.page}>
        {isThisWeek ? (
          <EmptyState icon="bulletin" title="이번 주 주보가 아직 없어요">
            관리 › 주보 작성에서 쓰면 여기서 바로 확인할 수 있어요.
          </EmptyState>
        ) : (
          <EmptyState icon="bulletin" title={`${formatMonthDay(date)} 주보가 없어요`}>
            아래 목록에서 다른 날짜를 골라 보세요.
          </EmptyState>
        )}
        {isThisWeek && <Articles m={emptySheet(date, church.data, members.info, loaded.announcements)} />}
      </div>
    );
  }

  // 지난 주보: 이번 주일까지(미리 올린 다음 주 것은 빼고), 지금 보는 날짜는 빼고
  const pastList = (past.data ?? []).filter((b) => b.date <= thisSunday && b.date !== shown && b.date !== thisSunday);

  return (
    <div ref={root}>
      {isThisWeek && (
        <div className={s.page}>
          <section>
            <Action href={teacherHref('admin', 'bulletin')} icon="write">
              {loaded?.bulletin && !loaded.earlier ? '이번 주 주보 고치기' : '이번 주 주보 쓰기'}
            </Action>
          </section>
        </div>
      )}
      {main}
      <div className={s.page}>
        {past.data === undefined ? (past.error ? <LoadError error={past.error} onRetry={past.reload} /> : null) : pastList.length > 0 && (
          <Part name="archive" title="지난 주보">
            <LinkRows label="지난 주보" rows={pastList.map((b) => ({
              href: teacherHref('bulletin', b.date), icon: 'bulletin' as const,
              title: `${formatMonthDay(b.date)} 주보`, meta: b.sermonTitle || undefined,
            }))} />
          </Part>
        )}
      </div>
    </div>
  );
}
