import { expect, test } from 'vitest';
import { attendanceDoors } from '../../src/ui/attendanceDoors';

test.each([
  [0, null, []],
  [0, '2026-09-27', []],
  [1, '2026-10-04', [1]],
  [3, '2026-10-18', [3]],
  [8, '2026-11-22', [8]],
  [14, '2027-01-03', [14]],
  [15, '2027-01-10', [14, 1]],
  [28, '2027-04-11', [14, 14]],
  [40, '2027-07-04', [14, 14, 12]],
] as const)('%i주에는 첫 주부터 열네 날짜씩 한 문에 담는다', (weeks, last, sizes) => {
  const doors = attendanceDoors(weeks, last);
  expect(doors.map(dates => dates.length)).toEqual(sizes);
  if (weeks) {
    expect(doors[0][0]).toBe('2026-10-04');
    expect(doors.at(-1)?.at(-1)).toBe(last);
  }
});

test('해를 넘겨도 완성한 문의 날짜가 그대로 남고 새 문지방에 다음 주가 온다', () => {
  const [first] = attendanceDoors(14, '2027-01-03');
  const [previous, current] = attendanceDoors(15, '2027-01-10');
  expect(previous).toEqual(first);
  expect(first.slice(-3)).toEqual(['2026-12-20', '2026-12-27', '2027-01-03']);
  expect(current).toEqual(['2027-01-10']);
});

test.each([null, '', '2027/01/03', '2027-1-3', '2027-02-29', '2027-13-01'])(
  '마지막 출석일이 없거나 잘못된 날짜(%s)면 돌을 놓지 않는다', last => {
    expect(attendanceDoors(3, last)).toEqual([]);
  },
);

test.each([-1, 2.5, NaN, Infinity, Number.MAX_SAFE_INTEGER])(
  '유효한 주 수가 아니거나 역산할 수 없는 범위(%s)면 돌을 놓지 않는다', weeks => {
    expect(attendanceDoors(weeks, '2027-01-03')).toEqual([]);
  },
);
