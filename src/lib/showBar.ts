/**
 * 예배 화면의 조작 줄을 언제 띄울지(docs/intent/show-quiet-bar.md).
 * 넘길 때마다 가사 위로 올라오지 않게, 화면 아래 가장자리로 내렸을 때만 부른다.
 */

export interface Point { x: number; y: number }

const ZONE_RATIO = 0.14;
const ZONE_MIN = 96;
const STIR = 8;

/** 조작 줄을 부르는 자리: 화면 높이의 아래 14%(낮은 화면에서도 적어도 96px) */
export function inBarZone(y: number, height: number): boolean {
  return y >= height - Math.max(ZONE_MIN, height * ZONE_RATIO);
}

/** 놓여 있던 자리에서 손을 움직였는가. 누를 때 생기는 작은 떨림(8px 미만)은 움직인 것이 아니다 */
export function movedEnough(rest: Point | null, to: Point): boolean {
  return rest === null || Math.hypot(to.x - rest.x, to.y - rest.y) >= STIR;
}
