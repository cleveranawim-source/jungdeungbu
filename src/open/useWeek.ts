import { useCallback, useEffect, useState } from 'react';
import { useLoader } from '../app/useLoader';
import { useMemberData } from '../app/useMemberData';
import { activeAnnouncements, getBulletin, getSermon, listBulletins } from '../data/content';
import { getChurchInfo } from '../data/info';
import { db } from '../lib/firebase';
import { isWithdrawn, noteBulletinAnswer } from '../lib/withdrawn';
import type { Sermon } from '../types';

/**
 * 주보 한 부와 그 곁의 자료. date 가 이번 주일이면 주보를 나눠 싣는 네 탭(이번 주·소식·우리 반·안내)이 함께 쓰는 자료이고,
 * 이번 주 주보가 아직 없으면 가장 최근 주보를 먼저 보여 준다(금·토요일·주일 아침에도 빈 화면이 되지 않게).
 * 지난 날짜면 그 날의 주보만 읽는다.
 */
export function useWeek(date: string, sundayId: string) {
  // 이번 방문에서 서버가 「이 날의 게시된 주보는 없다」고 답한 날짜. 그때부터 이 기기의 옛 사본은 보여 주지 않는다.
  const [gone, setGone] = useState<string | null>(null);
  const one = useLoader(
    useCallback(async () => {
      // 주보·말씀·소식을 한꺼번에 묻는다(차례로 물으면 그만큼 첫 화면이 늦게 찬다).
      // 이 날의 말씀은 지난 주보를 대신 보여 주게 되면 쓰지 않으므로, 그 실패는 쓸 때에만 따진다.
      const ownSermon = getSermon(db, date).then((value) => ({ value }), (error: unknown) => ({ error }));
      const [own, announcements] = await Promise.all([
        getBulletin(db, date).then((b) => {
          // 게시를 내린 주보의 옛 사본을 지금도, 다음에 열 때도 먼저 보여 주지 않게 한다(기기에는 날짜만 적는다).
          // 뒤따르는 읽기가 실패하더라도 이 답은 남는다.
          const published = Boolean(b?.published);
          noteBulletinAnswer(date, published);
          setGone(published ? null : date);
          return b;
        }),
        activeAnnouncements(db, date),
      ]);
      let bulletin = own?.published ? own : null;
      const earlier = !bulletin && date === sundayId
        ? (await listBulletins(db, 8)).find((b) => b.date < sundayId) ?? null : null;
      bulletin ??= earlier;
      const shown = bulletin?.date ?? date;
      // 말씀은 보여 주는 주보의 것, 소식은 지금 주의 것(지난 주보를 대신 보여 줄 때도 「이번 주 소식」은 이번 주).
      let sermon: Sermon | null;
      if (shown === date) {
        const got = await ownSermon;
        if ('error' in got) throw got.error;
        sermon = got.value;
      } else {
        sermon = await getSermon(db, shown);
      }
      return { date, shown, earlier: Boolean(earlier), bulletin, sermon, announcements, stale: false };
    }, [date, sundayId]),
    // 다시 들어온 기기: 지난번에 받아 둔 그 날의 주보를 먼저 보여 준다(곧 서버 값으로 바뀐다).
    // 그 날의 게시된 주보가 이 기기에 없으면 쓰지 않는다 — 대신 보여 줄 지난 주보는 서버 답으로만 고른다.
    // 서버가 그 날 주보는 내려갔다고 답한 적이 있으면 옛 사본이 남아 있어도 쓰지 않는다.
    useCallback(async () => {
      if (isWithdrawn(date)) return undefined;
      const bulletin = await getBulletin(db, date, 'device');
      if (!bulletin?.published) return undefined;
      const [sermon, announcements] = await Promise.all([
        getSermon(db, date, 'device').catch(() => null),
        activeAnnouncements(db, date, 'device').catch(() => []),
      ]);
      return { date, shown: date, earlier: false, bulletin, sermon, announcements, stale: true };
    }, [date]),
  );
  // 중등부 안내는 따로: 실패해도 주보는 보인다
  const church = useLoader(
    useCallback(() => getChurchInfo(db), []),
    useCallback(() => getChurchInfo(db, 'device'), []),
  );
  // 옛 사본은 서버가 그 날 주보가 내려갔다고 답하는 순간 거둔다(나머지 읽기가 끝나거나 실패하기를 기다리지 않는다).
  const loaded = one.data?.date === date && !(one.data.stale && gone === date) ? one.data : undefined;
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
  // 새 친구·생일·명단·예물, 섬기는 분·연락처는 따로 둔 문서(없어도 주보는 온전하다).
  // 이름이 든 자료라, 서버가 이 주보가 게시돼 있다고 답한 뒤에만 읽는다(기기에 남은 옛 주보만 보고 명단을 그리지 않는다).
  const members = useMemberData(shown, loaded !== undefined && !loaded.stale);
  // 주보와 중등부 안내(표어)는 한꺼번에 묻는다. 둘 다 온 뒤에 한 번에 그린다:
  // 주보가 먼저 그려지고 표어 구역이 뒤늦게 끼어들면 읽던 자리가 밀린다. 안내를 못 읽어도 주보는 보인다.
  const churchReady = church.data !== undefined || !church.loading;
  return {
    loaded: churchReady ? loaded : undefined, error: loaded ? null : one.error, reload, shown,
    church: church.data, churchReady, members,
  };
}

export type Week = ReturnType<typeof useWeek>;
