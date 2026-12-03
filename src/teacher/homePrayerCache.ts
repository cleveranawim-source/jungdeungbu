import type { recentPrayerSummary } from './homeSummary';

type Summary = ReturnType<typeof recentPrayerSummary>;
const TWO_MINUTES = 2 * 60 * 1000;

/** 교사 화면이 열린 동안 최근 한 범위의 집계만 보관한다. 진행 중인 조회도 함께 쓴다. */
export function createHomePrayerCache() {
  let entry: { key: string; expires: number; result: Promise<Summary> } | undefined;

  return (sunday: string, classIds: string[], load: () => Promise<Summary>): Promise<Summary> => {
    const key = JSON.stringify([sunday, ...[...classIds].sort()]);
    if (entry?.key === key && Date.now() < entry.expires) return entry.result;

    const result = load();
    entry = { key, expires: Date.now() + TWO_MINUTES, result };
    result.then(
      () => { if (entry?.result === result) entry.expires = Date.now() + TWO_MINUTES; },
      () => { if (entry?.result === result) entry = undefined; },
    );
    return result;
  };
}

export type HomePrayerCache = ReturnType<typeof createHomePrayerCache>;
