// 리조이스: 그 주일에 부를 찬양을 미리 듣는 탭(docs/intent/rejoice-tab.md).
// rejoice/{주일 날짜} = { date, songs: [{ title, videoId }], updatedBy, updatedAt }. 누구나 읽고 관리자만 쓴다.
// 곡 보관함·예배 화면·주보의 찬양 칸과는 이어져 있지 않다(링크는 여기서만 따로 올린다).
import { shiftDateId } from './dates';
import { isVideoId, videoIdFrom, watchUrl } from './youtube';

export interface RejoiceSong { title: string; videoId: string }
export interface RejoiceWeek { date: string; songs: RejoiceSong[] }

/** 한 주일에 올리는 곡 수와 제목 길이. firestore.rules 의 validRejoiceSong 과 같은 값이다. */
export const REJOICE_MAX_SONGS = 12;
export const REJOICE_TITLE_MAX = 60;

/** 저장할 모양으로: 제목을 다듬고, 영상 ID가 아닌 것과 제목이 빈 것은 빼고, 곡 수를 맞춘다. */
export function cleanSongs(songs: readonly RejoiceSong[]): RejoiceSong[] {
  return songs
    .map((x) => ({ title: x.title.trim().slice(0, REJOICE_TITLE_MAX).trim(), videoId: x.videoId }))
    .filter((x) => x.title !== '' && isVideoId(x.videoId))
    .slice(0, REJOICE_MAX_SONGS);
}

/** 두 곡 목록이 같은가(순서·제목·영상). */
export function sameSongs(a: readonly RejoiceSong[], b: readonly RejoiceSong[]): boolean {
  return a.length === b.length && a.every((x, i) => x.title === b[i].title && x.videoId === b[i].videoId);
}

/** 주일 목록에서 한 주일의 곡을 바꾼 새 목록(날짜 내림차순 그대로). 곡이 없으면 그 주일을 뺀다. */
export function withWeek(weeks: readonly RejoiceWeek[], date: string, songs: readonly RejoiceSong[]): RejoiceWeek[] {
  const rest = weeks.filter((w) => w.date !== date);
  if (songs.length === 0) return rest;
  return [...rest, { date, songs: [...songs] }].sort((a, b) => (a.date < b.date ? 1 : -1));
}

/** 저장된 문서를 읽는다. 모양이 어긋난 곡(손으로 고친 문서)은 버린다 — 영상 ID가 아닌 글이 재생 주소에 들어가지 않게. */
export function readSongs(data: unknown): RejoiceSong[] {
  const songs = (data as { songs?: unknown } | null | undefined)?.songs;
  if (!Array.isArray(songs)) return [];
  return cleanSongs((songs as unknown[]).flatMap((x) => {
    const song = x as Partial<RejoiceSong> | null;
    return song && typeof song === 'object' && typeof song.title === 'string' && isVideoId(song.videoId)
      ? [{ title: song.title, videoId: song.videoId }] : [];
  }));
}

/**
 * 다가오는 주일: 오늘이 주일이면 오늘, 아니면 다음 일요일. 「이번 주」 주일(주보와 같은 기준)이 이미 지났으면(월~목) 그다음 주일이다.
 * @param sundayId 「이번 주」 주일(lib/dates 의 nearestSunday)
 */
export function comingSunday(sundayId: string, todayId: string): string {
  return sundayId < todayId ? shiftDateId(sundayId, 7) : sundayId;
}

/**
 * 맨 위에 보일 주일과 지난 것으로 나눈다. weeks 는 날짜 내림차순.
 * 맨 위는 주보와 같은 기준의 「이번 주」 주일이다. 다만 월~목에 다가오는 주일 것을 미리 올려 두었으면 그것이 맨 위다
 * (주일 전에 미리 듣는 탭이므로). 그보다 먼 주일 것은 그 주가 될 때까지 보이지 않는다.
 */
export function splitWeeks(weeks: readonly RejoiceWeek[], sundayId: string, comingId = sundayId): { now: RejoiceWeek | null; past: RejoiceWeek[] } {
  const now = weeks.find((w) => w.date === comingId) ?? weeks.find((w) => w.date === sundayId) ?? null;
  const before = now?.date ?? sundayId;
  return { now, past: weeks.filter((w) => w.date < before) };
}

// ---------- 적는 화면(관리 › 리조이스) ----------

/** 적는 줄 하나. k 는 화면용 key, link 는 붙여 넣은 주소 그대로(저장할 때 영상 ID만 남긴다). */
export interface SongRow { k: string; title: string; link: string }
export type RowProblem = 'title-missing' | 'link-missing' | 'link-invalid';

/** 이 줄을 저장하지 못하는 까닭. 두 칸이 다 비었으면 null(저장할 때 빠진다). */
export function rowProblem(row: SongRow): RowProblem | null {
  const title = row.title.trim();
  const link = row.link.trim();
  if (!title && !link) return null;
  if (!link) return 'link-missing';
  if (!videoIdFrom(link)) return 'link-invalid';
  return title ? null : 'title-missing';
}

/** 저장을 막는 첫 줄(n = 1부터). 없으면 null. */
export function rowsProblem(rows: readonly SongRow[]): { n: number; problem: RowProblem } | null {
  for (const [i, row] of rows.entries()) {
    const problem = rowProblem(row);
    if (problem) return { n: i + 1, problem };
  }
  return null;
}

/** 저장된 곡을 적는 줄로(링크 칸에는 유튜브에서 여는 주소를 채운다). */
export function rowsFromSongs(songs: readonly RejoiceSong[], newKey: () => string): SongRow[] {
  return songs.map((x) => ({ k: newKey(), title: x.title, link: watchUrl(x.videoId) }));
}

/** 고친 것이 있는지 견줄 글: 빈 줄과 앞뒤 빈칸은 셈하지 않는다. */
export function rowsSnapshot(rows: readonly SongRow[]): string {
  return JSON.stringify(rows.map((r) => [r.title.trim(), r.link.trim()]).filter(([a, b]) => a || b));
}

export function songsFromRows(rows: readonly SongRow[]): RejoiceSong[] {
  return cleanSongs(rows.flatMap((r) => {
    const videoId = videoIdFrom(r.link);
    return videoId ? [{ title: r.title, videoId }] : [];
  }));
}

/** 한 칸 위(-1)나 아래(+1)로. 옮길 수 없으면 같은 목록을 돌려준다. */
export function moveRow<T extends { k: string }>(rows: T[], k: string, by: -1 | 1): T[] {
  const from = rows.findIndex((r) => r.k === k);
  const to = from + by;
  if (from < 0 || to < 0 || to >= rows.length) return rows;
  const next = [...rows];
  [next[from], next[to]] = [next[to], next[from]];
  return next;
}

/**
 * 「지난 찬양에서 가져오기」에 보일 곡: 다른 주일에 올린 곡을 최근 것부터, 같은 영상은 한 번만.
 * 지금 적고 있는 주일의 것과 이미 넣은 영상은 뺀다.
 */
export function pastSongs(weeks: readonly RejoiceWeek[], date: string, mine: readonly RejoiceSong[]): (RejoiceSong & { date: string })[] {
  const seen = new Set(mine.map((x) => x.videoId));
  const out: (RejoiceSong & { date: string })[] = [];
  for (const week of weeks) {
    if (week.date === date) continue;
    for (const song of week.songs) {
      if (seen.has(song.videoId)) continue;
      seen.add(song.videoId);
      out.push({ ...song, date: week.date });
    }
  }
  return out;
}
