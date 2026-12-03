import { expect, test } from 'vitest';
import { attendanceSummary, recentPrayerSummary } from '../../src/teacher/homeSummary';

test('현재 반 활성 학생 중 이번 주 출석만 센다', () => {
  const marks = new Map([['present', true], ['absent', false], ['oldToken', true]]);
  const roster = [{ id: 'present' }, { id: 'absent' }, { id: 'unmarked' }];
  expect(attendanceSummary(roster, marks)).toEqual({ present: 1, total: 3, recorded: true });
  expect(attendanceSummary(roster, new Map())).toEqual({ present: 0, total: 3, recorded: false });
  expect(attendanceSummary([{ id: 'absent' }], marks)).toEqual({ present: 0, total: 1, recorded: true });
});

test('최근 7일의 양 끝을 포함하고 미래·지난 글은 빼서 두 공개 범위를 합한다', () => {
  const now = Date.UTC(2026, 11, 3, 15);
  const since = now - 7 * 86400000;
  const at = (time: number) => ({ createdAt: { toMillis: () => time } });
  expect(recentPrayerSummary([[at(now), at(since - 1)], [at(since)]], [at(now + 1), at(now - 1)], now))
    .toEqual({ count: 3, limited: false });
  const fifty = Array(50).fill(at(now));
  expect(recentPrayerSummary([fifty], [at(now)], now)).toEqual({ count: 51, limited: true });
  expect(recentPrayerSummary([[...fifty.slice(1), at(since - 1)]], [], now)).toEqual({ count: 49, limited: false });
});
