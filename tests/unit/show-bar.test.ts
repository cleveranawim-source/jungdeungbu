// 예배 화면의 조작 줄(docs/intent/show-quiet-bar.md): 화면 아래 가장자리로 내렸을 때만 올라온다.
import { expect, test } from 'vitest';
import { inBarZone, movedEnough } from '../../src/lib/showBar';

test('조작 줄을 부르는 자리는 화면 높이의 아래 14%', () => {
  // 1080 높이: 아래 151.2px
  expect(inBarZone(1080 - 152, 1080)).toBe(false);
  expect(inBarZone(1080 - 151, 1080)).toBe(true);
  expect(inBarZone(1079, 1080)).toBe(true);
  // 가운데와 위쪽(가사·제목 자리)은 아니다
  expect(inBarZone(540, 1080)).toBe(false);
  expect(inBarZone(0, 1080)).toBe(false);
});

test('낮은 화면에서도 부르는 자리는 적어도 96px', () => {
  // 500 높이의 14%는 70px이지만 96px까지 넓힌다
  expect(inBarZone(500 - 96, 500)).toBe(true);
  expect(inBarZone(500 - 97, 500)).toBe(false);
});

test('놓여 있던 자리에서 8px은 움직여야 손을 움직인 것으로 친다', () => {
  const rest = { x: 600, y: 700 };
  // 누를 때 생기는 떨림
  expect(movedEnough(rest, { x: 601, y: 700 })).toBe(false);
  expect(movedEnough(rest, { x: 605, y: 705 })).toBe(false); // 약 7.1px
  expect(movedEnough(rest, { x: 608, y: 700 })).toBe(true);
  expect(movedEnough(rest, { x: 600, y: 660 })).toBe(true);
  // 놓여 있던 자리를 모르면(처음) 움직인 것으로 친다
  expect(movedEnough(null, { x: 0, y: 0 })).toBe(true);
});
