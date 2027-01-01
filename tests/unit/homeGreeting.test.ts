import { expect, it } from 'vitest';
import { homeGreeting, homeSundayLabel, nearestSunday, toDateId } from '../../src/lib/dates';

it('주일 당일에는 오늘 예배를, 월요일과 토요일에는 다음 주일을 알려 준다', () => {
  expect(homeGreeting(new Date(2026, 11, 6))).toBe('오늘은 함께 예배하는 주일이에요.');
  for (const day of [7, 12]) {
    expect(homeGreeting(new Date(2026, 11, day))).toBe('다음 주일은 12월 13일이에요.');
  }
  expect(homeGreeting(new Date(2026, 11, 31))).toBe('다음 주일은 1월 3일이에요.');
});

it('홈 카드에는 실제 조회한 주일이 지난 주일인지 다가올 주일인지 표시한다', () => {
  const label = (today: Date) => homeSundayLabel(toDateId(nearestSunday(today)), toDateId(today));
  expect(label(new Date(2026, 11, 6))).toBe('12월 6일 주일');
  for (const day of [7, 10]) expect(label(new Date(2026, 11, day))).toBe('지난 주일 12월 6일');
  // 금요일부터는 다가오는 주일 자료를 쓴다
  for (const day of [11, 12]) expect(label(new Date(2026, 11, day))).toBe('다가오는 주일 12월 13일');
  expect(label(new Date(2026, 11, 31))).toBe('지난 주일 12월 27일');
  expect(label(new Date(2027, 0, 1))).toBe('다가오는 주일 1월 3일');
});
