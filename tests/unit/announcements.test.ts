import { expect, test } from 'vitest';
import { byBulletinOrder, moveOne } from '../../src/lib/announcements';

const at = (ms: number) => ({ toMillis: () => ms });
const ad = (id: string, startDate: string, more: { pinned?: boolean; order?: number; made?: number } = {}) => ({
  id, startDate, pinned: more.pinned ?? false, order: more.order, createdAt: at(more.made ?? 0),
});
const ids = (xs: { id: string }[]) => xs.map((x) => x.id).join(' ');

test('정한 자리가 없으면 예전처럼: 고정 먼저, 그다음 최근에 시작한 것 먼저', () => {
  const xs = [ad('옛것', '2026-12-20'), ad('새것', '2027-01-03'), ad('고정', '2026-12-06', { pinned: true })];
  expect(ids(xs.sort(byBulletinOrder))).toBe('고정 새것 옛것');
});

test('자리를 정하면 그 순서대로: 고정도 시작 날짜도 보지 않는다', () => {
  const xs = [
    ad('셋째', '2027-01-03', { order: 2 }),
    ad('첫째', '2026-12-06', { order: 0 }),
    ad('둘째', '2026-12-20', { order: 1, pinned: true }),
  ];
  expect(ids(xs.sort(byBulletinOrder))).toBe('첫째 둘째 셋째');
});

test('자리를 정한 뒤 새로 넣은 광고는 맨 위에 온다(정하기 전과 같게: 새 소식이 먼저)', () => {
  const xs = [ad('가', '2026-12-06', { order: 0 }), ad('나', '2026-12-20', { order: 1 }), ad('새 광고', '2027-01-03')];
  expect(ids(xs.sort(byBulletinOrder))).toBe('새 광고 가 나');
});

test('같은 자리·같은 날이면 나중에 만든 것이 먼저, 어느 쪽에서 견줘도 뒤집히지 않는다', () => {
  const a = ad('먼저 만든 것', '2027-01-03', { made: 100 });
  const b = ad('나중에 만든 것', '2027-01-03', { made: 200 });
  expect(byBulletinOrder(a, b)).toBeGreaterThan(0);
  expect(byBulletinOrder(b, a)).toBeLessThan(0);
  // 만든 때를 모르는 옛 자료도 던지지 않는다
  expect(byBulletinOrder({ startDate: '2027-01-03' }, { startDate: '2027-01-03', createdAt: null })).toBe(0);
});

test('한 칸 옮기기: 위·아래, 끝에서는 더 가지 않는다', () => {
  const xs = ['a', 'b', 'c'];
  expect(moveOne(xs, 'b', -1)).toEqual(['b', 'a', 'c']);
  expect(moveOne(xs, 'b', 1)).toEqual(['a', 'c', 'b']);
  expect(moveOne(xs, 'a', -1)).toBeNull();
  expect(moveOne(xs, 'c', 1)).toBeNull();
  expect(moveOne(xs, '없음', 1)).toBeNull();
  expect(xs).toEqual(['a', 'b', 'c']); // 원래 목록은 그대로
});
