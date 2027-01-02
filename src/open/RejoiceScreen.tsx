// 리조이스 탭(docs/intent/rejoice-tab.md): 이번 주일에 부를 찬양을 미리 듣는다. 아래에는 지난 찬양이 주일별로 남는다.
// `date` 가 있으면 한 주일만 보는 화면(`#/rejoice/{날짜}`, 지난 찬양)이다. 두 화면이 같은 목록을 쓴다(오가도 다시 기다리지 않는다).
import { useCallback, useRef, useState, useEffect } from 'react';
import { openHref } from '../app/router';
import { useLoader } from '../app/useLoader';
import { getRejoice, listRejoice } from '../data/rejoice';
import { formatMonthDay } from '../lib/dates';
import { db } from '../lib/firebase';
import { splitWeeks, type RejoiceWeek } from '../lib/rejoice';
import { Action, LinkRows, Part } from '../sheet/parts';
import { EmptyState } from '../ui/EmptyState';
import { Icon } from '../ui/icons';
import { LoadError } from '../ui/LoadError';
import { Loading } from '../ui/Loading';
import { useReveal } from '../ui/motion';
import { Playlist } from './Playlist';
import sheet from '../sheet/Sheet.module.css';
import s from './Rejoice.module.css';

/** 처음에 받는 주일 수(이번 주 + 반년쯤)와 「더 보기」를 누른 뒤의 수 */
const FIRST = 27;
const ALL = 300;
/** 처음에 보이는 지난 주일 수 */
const SHOWN = 6;

const songsKey = (week: RejoiceWeek) => `${week.date}:${week.songs.map((x) => x.videoId).join(',')}`;

export function RejoiceScreen({ sundayId, comingId, date }: {
  /** 「이번 주」 주일(주보와 같은 기준) */
  sundayId: string;
  /** 다가오는 주일(월~목에는 sundayId 의 다음 주일, 그 밖에는 같다) */
  comingId: string;
  date?: string;
}) {
  const [more, setMore] = useState(false);
  const max = more ? ALL : FIRST;
  // 다가오는 주일 것까지만 받는다. 그보다 먼 주일 것은 그 주가 되면 보인다
  const weeks = useLoader(useCallback(() => listRejoice(db, { upTo: comingId, max }), [comingId, max]));
  // 목록에 없는 오래된 주일을 주소로 바로 열었을 때만 그 주일 하나를 따로 읽는다
  const listed = date ? weeks.data?.find((w) => w.date === date) : undefined;
  const missing = date !== undefined && weeks.data !== undefined && !listed && date <= comingId;
  const single = useLoader(useCallback(
    async () => (missing && date ? { date, songs: await getRejoice(db, date) } : null),
    [missing, date],
  ));
  const root = useRef<HTMLDivElement>(null);
  useReveal(root, [weeks.data, single.data, date, more]);
  // 다가오는 주일 찬양을 기다리는 중이면, 화면을 다시 볼 때마다 올라왔는지 확인한다(열어 둔 탭을 다음 날 다시 켤 때).
  // 같은 곡이면 재생 틀은 그대로다(Playlist 의 key 가 곡으로 정해진다).
  const top = weeks.data ? splitWeeks(weeks.data, sundayId, comingId).now : undefined;
  const waiting = !date && top !== undefined && (top === null || top.date < comingId);
  const reload = weeks.reload;
  useEffect(() => {
    if (!waiting) return;
    const check = () => { if (document.visibilityState === 'visible') void reload(); };
    document.addEventListener('visibilitychange', check);
    return () => document.removeEventListener('visibilitychange', check);
  }, [waiting, reload]);

  if (weeks.data === undefined) {
    return (
      <div className={sheet.page}>
        {weeks.error ? <LoadError error={weeks.error} onRetry={weeks.reload} audience="visitor" /> : <Loading />}
      </div>
    );
  }
  const { now, past } = splitWeeks(weeks.data, sundayId, comingId);

  if (date) {
    const found = single.data?.date === date && single.data.songs.length > 0 ? single.data : undefined;
    const week = listed ?? found;
    // 따로 읽는 중(답이 이 주일의 것이 아직 아니다)에는 「찾지 못했어요」를 먼저 보이지 않는다
    if (!week && missing && single.data?.date !== date) {
      return (
        <div className={sheet.page}>
          {single.error && !single.loading ? <LoadError error={single.error} onRetry={single.reload} audience="visitor" /> : <Loading />}
        </div>
      );
    }
    return (
      <div className={sheet.page} ref={root}>
        {week ? (
          <Part name="rejoice" title="이 주일의 찬양" aside={`${week.songs.length}곡`}>
            <Playlist key={songsKey(week)} songs={week.songs} />
          </Part>
        ) : (
          <EmptyState icon="music" title="이 주일의 찬양을 찾지 못했어요"
            action={<Action href={openHref('rejoice')} quiet>이번 주 찬양 보기</Action>}>
            주소의 날짜를 확인하거나 리조이스에서 다시 골라 주세요.
          </EmptyState>
        )}
      </div>
    );
  }

  const rows = more ? past : past.slice(0, SHOWN);
  // 받아 온 것보다 더 있을 수 있으면(받는 수를 다 채웠으면) 「더 보기」를 보인다
  const hasMore = !more && (past.length > SHOWN || weeks.data.length >= FIRST);
  return (
    <div className={sheet.page} ref={root}>
      {now ? (
        <Part name="rejoice" title="이번 주 찬양" aside={`${formatMonthDay(now.date)} 주일 · ${now.songs.length}곡`}>
          <Playlist key={songsKey(now)} songs={now.songs} />
        </Part>
      ) : (
        <EmptyState icon="music" title="이번 주 찬양이 아직 없어요">
          찬양팀이 올리면 여기서 미리 들을 수 있어요.
        </EmptyState>
      )}
      {past.length > 0 && (
        <Part name="rejoice-past" title="지난 찬양">
          <LinkRows label="지난 찬양" rows={rows.map((w) => ({
            href: openHref('rejoice', w.date),
            icon: 'music' as const,
            title: `${formatMonthDay(w.date)} 주일`,
            meta: w.songs.map((x) => x.title).join(' · '),
          }))} />
          {(hasMore || (more && weeks.loading)) && (
            <button type="button" className={s.more} onClick={() => setMore(true)} disabled={weeks.loading}>
              {more ? '불러오는 중이에요' : '지난 찬양 더 보기'}<Icon name="chevronDown" size={19} />
            </button>
          )}
          {/* 더 불러오지 못했으면 알리고 다시 해 보게 한다(앞서 받은 목록은 그대로 보인다) */}
          {more && weeks.error !== null && !weeks.loading && <LoadError error={weeks.error} onRetry={weeks.reload} audience="visitor" />}
        </Part>
      )}
    </div>
  );
}
