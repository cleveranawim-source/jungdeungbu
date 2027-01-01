import { expect, test } from 'vitest';
import { isBirthdayWeek, isDateId, nearestSunday, toDateId, weekContains, yearStart } from '../../src/lib/dates';

test('토요일 23:59는 다음 날 주일', () => expect(toDateId(nearestSunday(new Date(2026,10,14,23,59)))).toBe('2026-11-15'));
test('일요일은 당일', () => expect(toDateId(nearestSunday(new Date(2026,10,15,10)))).toBe('2026-11-15'));
test('수요일은 지난 주일', () => expect(toDateId(nearestSunday(new Date(2026,10,18)))).toBe('2026-11-15'));
test('목요일 23:59까지는 지난 주일', () => expect(toDateId(nearestSunday(new Date(2026,10,19,23,59)))).toBe('2026-11-15'));
test('금요일 0시부터는 다가오는 주일', () => expect(toDateId(nearestSunday(new Date(2026,10,20,0,0)))).toBe('2026-11-22'));
test('금요일이 해를 넘겨도 다가오는 주일', () => expect(toDateId(nearestSunday(new Date(2027,0,1,9)))).toBe('2027-01-03'));
test('isDateId', () => { expect(isDateId('2026-11-15')).toBe(true); expect(isDateId('2026-1-5')).toBe(false); });
test('weekContains 양끝 포함', () => expect(weekContains('2026-11-15','2026-11-15','2026-11-15')).toBe(true));
test('생일 주간: 12-31 생일, 주일 01-03', () => expect(isBirthdayWeek('12-31','2027-01-03')).toBe(true));
test('생일 주간 아님', () => expect(isBirthdayWeek('03-10','2026-11-15')).toBe(false));
test('출석은 해마다 새로 센다: 그 주일이 든 해의 1월 1일부터', () => {
  expect(yearStart('2027-01-03')).toBe('2027-01-01');
  expect(yearStart('2027-12-26')).toBe('2027-01-01');
  // 연말의 금·토요일에는 「이번 주일」이 새해다: 그때부터 새로 센다
  expect(yearStart(toDateId(nearestSunday(new Date(2027, 11, 31))))).toBe('2028-01-01');
});
