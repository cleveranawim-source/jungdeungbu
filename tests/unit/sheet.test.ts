// 악보 그림을 자르는 계산(docs/intent/worship-screen.md). 진짜 악보 대신 지어낸 그림으로 돌린다:
// 오선 다섯 줄, 마디줄, 기둥 달린 음표, 그 아래 가사 글자 덩어리.
import { expect, test } from 'vitest';
import { toInk, unionBox } from '../../src/lib/ink';
import { barClutter, darkMap, findBarlines, findStaves, groupPieces, looksLikeSheet, planSheet, type DarkMap } from '../../src/lib/sheet';

const W = 900;
const GAP = 12;
const LEFT = 50;
const RIGHT = 850;

class Picture {
  readonly data: Uint8ClampedArray;
  readonly w: number;
  readonly h: number;
  constructor(w: number, h: number) {
    this.w = w; this.h = h;
    this.data = new Uint8ClampedArray(w * h * 4).fill(255);
  }
  rect(x: number, y: number, w: number, h: number, shade = 0): this {
    for (let yy = Math.max(0, y); yy < Math.min(this.h, y + h); yy++) {
      for (let xx = Math.max(0, x); xx < Math.min(this.w, x + w); xx++) {
        const p = (yy * this.w + xx) * 4;
        this.data[p] = this.data[p + 1] = this.data[p + 2] = shade;
      }
    }
    return this;
  }
  oval(cx: number, cy: number, rx: number, ry: number): this {
    for (let y = Math.floor(cy - ry); y <= cy + ry; y++) {
      for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
        if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1) this.rect(x, y, 1, 1);
      }
    }
    return this;
  }
  map(): DarkMap { return darkMap(this.data, this.w, this.h); }
}

const staffTop = (i: number) => 110 + i * 170;
const barX = (frac: number) => Math.round(LEFT + (RIGHT - LEFT) * frac);

/** 악보 한 장: 맨 위에 제목, 줄마다 코드 이름·오선·마디줄·음표·가사 */
function sheet(rows: number, bars: number[]): Picture {
  const pic = new Picture(W, staffTop(rows - 1) + 150);
  pic.rect(300, 20, 300, 36); // 제목
  for (let i = 0; i < rows; i++) {
    const top = staffTop(i);
    const bottom = top + 4 * GAP;
    for (let k = 0; k < 5; k++) pic.rect(LEFT, top + k * GAP, RIGHT - LEFT + 1, 1);
    for (const frac of bars) pic.rect(barX(frac), top, 2, 4 * GAP + 1);
    pic.rect(LEFT + 20, top - 30, 18, 14); // 코드 이름
    pic.rect(barX(0.5) - 6, top - 30, 22, 14); // 가운데 마디줄에 걸친 코드 이름
    // 음표: 머리가 맨 아랫줄에 걸리고 기둥이 오선을 끝까지 가로지른다(마디줄처럼 보이는 경우)
    for (const x of [140, 330, 560, 760]) {
      pic.oval(x - 7, bottom, 7, 5);
      pic.rect(x, top, 2, 4 * GAP + 1);
    }
    // 가사: 글자 덩어리. 하나는 가운데 마디줄 바로 아래에 걸쳐 놓는다
    const lyricY = bottom + 34;
    for (let x = LEFT + 10; x < RIGHT - 20; x += 26) pic.rect(x, lyricY, 18, 20);
  }
  return pic;
}

test('오선을 줄 수대로 찾고, 위아래 자리와 간격이 맞는다', () => {
  const m = sheet(4, [0.25, 0.5, 0.75, 1]).map();
  const staves = findStaves(m);
  expect(staves).toHaveLength(4);
  staves.forEach((s, i) => {
    expect(Math.abs(s.top - staffTop(i))).toBeLessThanOrEqual(1);
    expect(Math.abs(s.bottom - (staffTop(i) + 4 * GAP))).toBeLessThanOrEqual(1);
    expect(s.gap).toBeCloseTo(GAP, 0);
    expect(s.left).toBeLessThanOrEqual(LEFT + 1);
    expect(s.right).toBeGreaterThanOrEqual(RIGHT - 1);
  });
  expect(looksLikeSheet(staves)).toBe(true);
});

test('마디줄만 찾는다: 오선을 끝까지 가로지르는 음표 기둥은 머리가 붙어 있어 거른다', () => {
  const m = sheet(4, [0.25, 0.5, 0.75, 1]).map();
  const [first] = findStaves(m);
  const found = findBarlines(m, first);
  const want = [0.25, 0.5, 0.75].map(barX);
  for (const x of want) expect(found.some((f) => Math.abs(f - x) <= 2), `마디줄 ${x}`).toBe(true);
  for (const stem of [140, 330, 560, 760]) expect(found.some((f) => Math.abs(f - stem) <= 2), `기둥 ${stem}`).toBe(false);
});

test('한 줄에 마디가 넷이면 가운데 마디줄에서 반으로 나눈다. 가사는 글자 사이에서 자른다', () => {
  const pic = sheet(4, [0.25, 0.5, 0.75, 1]);
  const m = pic.map();
  const { staves, pieces } = planSheet(m);
  expect(pieces).toHaveLength(8);
  expect(pieces.map((p) => p.system)).toEqual([0, 0, 1, 1, 2, 2, 3, 3]);
  const dark = (x: number, y: number) => m.d[y * m.w + x] >= 0.3;
  pieces.forEach((piece, k) => {
    const s = staves[piece.system];
    const [above, upper, lower] = piece.parts;
    // 오선과 가사가 모두 들어 있다(코드 이름 자리까지 위로, 가사 글자 아래까지)
    expect(piece.y).toBeLessThanOrEqual(s.top - 30);
    expect(piece.y + piece.h).toBeGreaterThanOrEqual(s.bottom + 34 + 20);
    if (k % 2 === 0) {
      // 오선은 가운데 마디줄 바로 뒤에서 끝난다
      const cut = upper.x + upper.w - 1;
      expect(Math.abs(cut - barX(0.5))).toBeLessThanOrEqual(GAP);
      // 코드 이름은 글자를 가르지 않고 통째로 뒤 조각에 넘긴다
      const aboveCut = above.x + above.w - 1;
      expect(aboveCut).toBeLessThan(barX(0.5) - 6);
      for (let y = above.y; y < above.y + above.h; y++) expect(dark(aboveCut, y), `코드 자른 자리 ${aboveCut},${y}`).toBe(false);
      // 가사를 자른 세로줄에는 글자가 없다
      const lyricCut = lower.x + lower.w - 1;
      for (let y = lower.y; y < lower.y + lower.h; y++) expect(dark(lyricCut, y), `가사 자른 자리 ${lyricCut},${y}`).toBe(false);
    }
  });
  // 제목은 첫 조각에 들어가지 않는다
  expect(pieces[0].y).toBeGreaterThan(56);
  // 줄과 줄 사이는 겹치지 않는다
  expect(pieces[2].y).toBeGreaterThanOrEqual(pieces[0].y + pieces[0].h);
});

test('한 줄에 마디가 둘뿐인 악보는 나누지 않는다', () => {
  const { pieces } = planSheet(sheet(3, [0.5, 1]).map());
  expect(pieces).toHaveLength(3);
  expect(pieces.every((p) => p.parts.length === 1)).toBe(true);
});

test('사진이나 한두 줄짜리 화면은 악보 한 장으로 보지 않는다', () => {
  // 어두운 덩어리와 얼룩이 있는 사진
  const photo = new Picture(600, 400);
  photo.rect(0, 0, 600, 180, 40).rect(0, 180, 600, 220, 150);
  for (let i = 0; i < 400; i++) photo.rect((i * 37) % 600, (i * 91) % 400, 9, 7, (i * 53) % 255);
  expect(looksLikeSheet(findStaves(photo.map()))).toBe(false);
  // 이미 만들어진 PPT 한 장(가락 두 줄)
  expect(looksLikeSheet(findStaves(sheet(2, [0.5, 1]).map()))).toBe(false);
  expect(findStaves(new Picture(300, 200).map())).toEqual([]);
});

test('조각은 둘씩 한 화면에 묶는다', () => {
  expect(groupPieces([1, 2, 3, 4, 5])).toEqual([[1, 2], [3, 4], [5]]);
  expect(groupPieces([], 2)).toEqual([]);
});

test('잉크로 바꾸기: 어둡거나 색이 있는 곳은 검정, 종이는 투명', () => {
  const px = new Uint8ClampedArray([
    255, 255, 255, 255, // 흰 종이
    0, 0, 0, 255, // 검은 음표
    20, 170, 40, 255, // 초록 가사
    235, 235, 235, 255, // 옅은 회색 번짐
    0, 0, 0, 0, // 투명
    255, 255, 255, 255,
  ]);
  const { cover, box } = toInk(px, 3, 2);
  expect([...px.slice(0, 4)]).toEqual([0, 0, 0, 0]);
  expect([...px.slice(4, 8)]).toEqual([0, 0, 0, 255]);
  expect([...px.slice(8, 12)]).toEqual([0, 0, 0, 255]);
  expect(px[15]).toBe(0);
  expect(px[19]).toBe(0);
  expect(cover).toBeCloseTo(2 / 6);
  expect(box).toEqual([1 / 3, 0, 1, 0.5]);
  // 비어 있는 그림
  expect(toInk(new Uint8ClampedArray(16).fill(255), 2, 2)).toEqual({ cover: 0, box: null });
});

test('한 곡의 잉크 네모는 모든 장을 감싸는 하나로 합친다', () => {
  expect(unionBox([[0.2, 0.3, 0.6, 0.7], null, [0.1, 0.4, 0.5, 0.9]])).toEqual([0.1, 0.3, 0.6, 0.9]);
  expect(unionBox([null, null])).toBeNull();
});

test('마디줄 바로 옆의 음표 기둥에서는 자르지 않는다: 둘레가 깨끗한 쪽이 마디줄이다', () => {
  // 가운데 마디줄 바로 앞에, 오선 높이에 딱 맞는 기둥과 오선 안의 머리·꼬리가 있는 음표를 둔다
  const pic = sheet(3, [0.25, 0.5, 0.75, 1]);
  const stemX = barX(0.5) - 22;
  for (let i = 0; i < 3; i++) {
    const top = staffTop(i);
    pic.rect(stemX, top, 2, 4 * GAP + 1);
    // 작은 그림에서는 머리와 꼬리가 기둥에서 살짝 떨어져 보인다(붙어 있는지로는 가려내지 못하는 경우)
    pic.oval(stemX - 9, top + 3 * GAP + 6, 5, 4);
    pic.rect(stemX + 5, top + 2, 8, 5);
  }
  const m = pic.map();
  const staves = findStaves(m);
  for (const st of staves) {
    expect(barClutter(m, st, barX(0.5))).toBeLessThan(barClutter(m, st, stemX));
    const bars = findBarlines(m, st);
    expect(bars.some((x) => Math.abs(x - stemX) <= 2)).toBe(false);
    expect(bars.some((x) => Math.abs(x - barX(0.5)) <= 2)).toBe(true);
  }
  // 줄은 마디줄에서 반으로 나뉜다
  const cuts = planSheet(m).pieces.filter((_, i) => i % 2 === 1).map((p) => p.parts[1].x);
  for (const x of cuts) expect(Math.abs(x - barX(0.5))).toBeLessThanOrEqual(8);
});

test('2절 가사가 줄의 앞부분에만 있어도 그 줄에 함께 담긴다(다음 줄로 넘어가거나 잘리지 않는다)', () => {
  const pic = sheet(4, [0.25, 0.5, 0.75, 1]);
  // 1절 가사(bottom+34 ~ +53) 바로 아래에 2절 가사를 앞 아홉 글자만
  const verse2 = (i: number) => staffTop(i) + 4 * GAP + 34 + 20 + 5;
  for (let i = 0; i < 4; i++) for (let k = 0; k < 9; k++) pic.rect(LEFT + 10 + k * 26, verse2(i), 18, 20);
  const { pieces } = planSheet(pic.map());
  // 왼쪽 조각(줄마다 첫 조각)이 2절 가사의 아래 끝까지 담는다
  [0, 1, 2, 3].forEach((i) => {
    const left = pieces[i * 2];
    expect(left.y).toBeLessThan(staffTop(i));
    expect(left.y + left.h).toBeGreaterThanOrEqual(verse2(i) + 20);
    // 다음 줄의 코드 이름(오선 위 30)까지는 먹지 않는다
    if (i < 3) expect(left.y + left.h).toBeLessThan(staffTop(i + 1) - 30);
  });
});
