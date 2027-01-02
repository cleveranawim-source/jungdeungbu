// 새 판이 올라간 뒤 옛 코드 조각을 못 받았을 때: 한 번만 새로 불러온다.
import { expect, test } from 'vitest';
import { mayReload, RELOAD_GAP_MS } from '../../src/lib/newBuild';

test('새로 불러온 적이 없거나 오래전이면 새로 불러온다', () => {
  expect(mayReload(null, 1_000_000)).toBe(true);
  expect(mayReload(1_000_000 - RELOAD_GAP_MS, 1_000_000)).toBe(true);
  // 저장된 값이 깨져 있어도 막히지 않는다
  expect(mayReload(Number('깨진 값'), 1_000_000)).toBe(true);
});

test('방금 새로 불러왔는데 또 실패하면 되풀이하지 않는다', () => {
  expect(mayReload(1_000_000 - 1, 1_000_000)).toBe(false);
  expect(mayReload(1_000_000 - RELOAD_GAP_MS + 1, 1_000_000)).toBe(false);
});

test('느린 연결에서 실패 하나가 수십 초 걸려도 되풀이하지 않는다', () => {
  expect(mayReload(1_000_000, 1_000_000 + 40_000)).toBe(false);
  expect(mayReload(1_000_000, 1_000_000 + 120_000)).toBe(false);
});
