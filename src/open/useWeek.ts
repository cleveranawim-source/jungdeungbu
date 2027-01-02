import { useCallback, useEffect } from 'react';
import { useLoader } from '../app/useLoader';
import { useMemberData } from '../app/useMemberData';
import { activeAnnouncements, getBulletin, getSermon, listBulletins } from '../data/content';
import { getChurchInfo } from '../data/info';
import { db } from '../lib/firebase';

/**
 * 주보 한 부와 그 곁의 자료. date 가 이번 주일이면 주보를 나눠 싣는 네 탭(이번 주·소식·우리 반·안내)이 함께 쓰는 자료이고,
 * 이번 주 주보가 아직 없으면 가장 최근 주보를 먼저 보여 준다(금·토요일·주일 아침에도 빈 화면이 되지 않게).
 * 지난 날짜면 그 날의 주보만 읽는다.
 */
export function useWeek(date: string, sundayId: string) {
  const one = useLoader(useCallback(async () => {
    const own = await getBulletin(db, date);
    let bulletin = own?.published ? own : null;
    const earlier = !bulletin && date === sundayId
      ? (await listBulletins(db, 8)).find((b) => b.date < sundayId) ?? null : null;
    bulletin ??= earlier;
    const shown = bulletin?.date ?? date;
    // 말씀은 보여 주는 주보의 것, 소식은 지금 주의 것(지난 주보를 대신 보여 줄 때도 「이번 주 소식」은 이번 주).
    const [sermon, announcements] = await Promise.all([getSermon(db, shown), activeAnnouncements(db, date)]);
    return { date, shown, earlier: Boolean(earlier), bulletin, sermon, announcements };
  }, [date, sundayId]));
  // 중등부 안내는 따로: 실패해도 주보는 보인다
  const church = useLoader(useCallback(() => getChurchInfo(db), []));
  const loaded = one.data?.date === date ? one.data : undefined;
  // 이번 주 주보를 기다리는 중이면, 화면을 다시 볼 때마다 올라왔는지 확인한다(금·토요일에 열어 둔 화면을 주일에 다시 켤 때).
  const waiting = date === sundayId && loaded !== undefined && (loaded.earlier || !loaded.bulletin);
  const reload = one.reload;
  useEffect(() => {
    if (!waiting) return;
    const check = () => { if (document.visibilityState === 'visible') void reload(); };
    document.addEventListener('visibilitychange', check);
    return () => document.removeEventListener('visibilitychange', check);
  }, [waiting, reload]);
  const shown = loaded?.shown ?? date;
  // 새 친구·생일·명단·예물, 섬기는 분·연락처는 따로 둔 문서: 주보가 정해진 뒤에 읽는다(없어도 주보는 온전하다)
  const members = useMemberData(shown, loaded !== undefined);
  return { loaded, error: loaded ? null : one.error, reload, shown, church: church.data, churchReady: !church.loading, members };
}

export type Week = ReturnType<typeof useWeek>;
