import { isDateId, shiftDateId } from '../lib/dates';

export const DOOR_SIZE = 14;

/** 첫 주일부터 문을 나눠야 한 주가 더 지나도 앞서 새긴 날짜가 다른 돌로 옮겨 가지 않는다. */
export function attendanceDoors(weeks: number, lastPresent: string | null): string[][] {
  const doors: string[][] = [];
  if (!Number.isSafeInteger(weeks) || weeks <= 0) return doors;
  // 달력에 없는 날짜가 다음 달로 넘어가거나 첫 주가 날짜 형식을 벗어나면 그리지 않는다.
  if (typeof lastPresent !== 'string' || !isDateId(lastPresent)) return doors;
  if (shiftDateId(lastPresent, 0) !== lastPresent) return doors;
  if (!isDateId(shiftDateId(lastPresent, -7 * (weeks - 1)))) return doors;
  for (let i = 0; i < weeks; i++) {
    if (i % DOOR_SIZE === 0) doors.push([]);
    doors[doors.length - 1].push(shiftDateId(lastPresent, -7 * (weeks - i - 1)));
  }
  return doors;
}
