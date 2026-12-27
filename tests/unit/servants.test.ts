import { expect, test } from 'vitest';
import { wideRows } from '../../src/lib/servants';

// 「직책 — 이름」 목록을 두 칸으로 접을 때: 긴 줄은 한 줄을 다 쓰고, 짝이 없는 짧은 줄도 한 줄을 다 쓴다
test('wideRows: 짧은 줄은 둘씩 짝짓고, 홀수로 남은 마지막 줄은 한 줄을 다 쓴다', () => {
  const S = false; // 짧은 줄
  const L = true; // 긴 줄
  expect(wideRows([])).toEqual([]);
  expect(wideRows([S, S, S, S])).toEqual([false, false, false, false]);
  expect(wideRows([S, S, S])).toEqual([false, false, true]);
  expect(wideRows([S])).toEqual([true]);
  // 긴 줄 앞뒤로 따로 센다
  expect(wideRows([S, S, S, S, S, L, S])).toEqual([false, false, false, false, true, true, true]);
  expect(wideRows([L, S, S, L, L])).toEqual([true, false, false, true, true]);
});
