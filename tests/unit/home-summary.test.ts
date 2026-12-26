import { expect, test, vi } from 'vitest';
import { createHomePrayerCache } from '../../src/teacher/homePrayerCache';
import { attendanceSummary, attendanceTotals, recentPrayerSummary } from '../../src/teacher/homeSummary';

test('현재 반 활성 학생 중 이번 주 출석만 센다', () => {
  const marks = new Map([['present', true], ['absent', false], ['oldToken', true]]);
  const roster = [{ id: 'present' }, { id: 'absent' }, { id: 'unmarked' }];
  expect(attendanceSummary(roster, marks)).toEqual({ present: 1, total: 3, recorded: true });
  expect(attendanceSummary(roster, new Map())).toEqual({ present: 0, total: 3, recorded: false });
  expect(attendanceSummary([{ id: 'absent' }], marks)).toEqual({ present: 0, total: 1, recorded: true });
});

test('여러 반의 활성 학생 수를 합산하고 입력한 반은 인원과 별개로 센다', () => {
  const marks = new Map([['a1', true], ['a2', true], ['b1', false], ['old', true]]);
  const classes = [['a1', 'a2'], ['b1'], ['c1'], []].map(ids =>
    attendanceSummary(ids.map(id => ({ id })), marks),
  );
  expect(attendanceTotals(classes)).toEqual({ present: 2, total: 4, activeClasses: 3, recordedClasses: 2 });
  expect(attendanceTotals([])).toEqual({ present: 0, total: 0, activeClasses: 0, recordedClasses: 0 });
});

test('최근 7일 경계와 두 공개 범위를 적용하고 오래된 글은 제외한다', () => {
  const now = Date.UTC(2026, 11, 3, 15);
  const since = now - 7 * 86400000;
  const at = (time: number) => ({ createdAt: { toMillis: () => time } });
  expect(recentPrayerSummary([[at(now), at(since - 1)], [at(since)]], [at(now + 300001), at(now - 1)], now))
    .toEqual({ count: 3, limited: false });
  const fifty = Array(50).fill(at(now));
  expect(recentPrayerSummary([fifty], [at(now)], now)).toEqual({ count: 51, limited: true });
  expect(recentPrayerSummary([[...fifty.slice(1), at(since - 1)]], [], now)).toEqual({ count: 49, limited: false });
});

test('기기가 느릴 때 서버 시각이 5분 앞선 기도까지 센다', () => {
  const now = Date.UTC(2026, 11, 3);
  const at = (ms: number) => ({ createdAt: { toMillis: () => now + ms } });
  expect(recentPrayerSummary([[at(1)]], [at(300000), at(300001)], now)).toEqual({ count: 2, limited: false });
});

test('같은 주·반의 기도 합계를 2분간 공유하고 주·반이 바뀌거나 조회가 실패하면 다시 읽는다', async () => {
  vi.useFakeTimers();
  try {
    const cache = createHomePrayerCache();
    const load = vi.fn(async () => ({ count: 1, limited: false }));
    const first = cache('2026-11-29', ['a', 'b'], load);
    expect(cache('2026-11-29', ['b', 'a'], load)).toBe(first);
    await first;
    vi.advanceTimersByTime(119999);
    await cache('2026-11-29', ['a', 'b'], load);
    expect(load).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1);
    await cache('2026-11-29', ['a', 'b'], load);
    await cache('2026-12-06', ['a', 'b'], load);
    await cache('2026-12-06', ['a'], load);
    expect(load).toHaveBeenCalledTimes(4);
    load.mockRejectedValueOnce(new Error('offline'));
    await expect(cache('2026-12-06', ['c'], load)).rejects.toThrow('offline');
    await cache('2026-12-06', ['c'], load);
    expect(load).toHaveBeenCalledTimes(6);
  } finally {
    vi.useRealTimers();
  }
});
