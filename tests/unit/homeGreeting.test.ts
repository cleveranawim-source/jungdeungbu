import { expect, it } from 'vitest';
import { homeGreeting } from '../../src/lib/dates';

it('주일 당일에는 오늘 예배를, 월요일과 토요일에는 다음 주일을 알려 준다', () => {
  expect(homeGreeting(new Date(2026, 11, 6))).toBe('오늘은 함께 예배하는 주일이에요.');
  for (const day of [7, 12]) {
    expect(homeGreeting(new Date(2026, 11, day))).toBe('다음 주일은 12월 13일이에요.');
  }
  expect(homeGreeting(new Date(2026, 11, 31))).toBe('다음 주일은 1월 3일이에요.');
});
