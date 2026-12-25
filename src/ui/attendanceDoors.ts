import { shiftDateId } from '../lib/dates';

export const DOOR_SIZE = 14;

/** 첫 주일부터 문을 나눠야 한 주가 더 지나도 앞서 새긴 날짜가 다른 돌로 옮겨 가지 않는다. */
export function attendanceDoors(weeks: number, lastPresent: string | null): string[][] {
  const doors: string[][] = [];
  if (!lastPresent) return doors;
  for (let i = 0; i < weeks; i++) {
    if (i % DOOR_SIZE === 0) doors.push([]);
    doors[doors.length - 1].push(shiftDateId(lastPresent, -7 * (weeks - i - 1)));
  }
  return doors;
}
