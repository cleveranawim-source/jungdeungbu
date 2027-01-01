// 악보 그림 한 장을 예배 화면용 조각으로 자르는 계산(docs/intent/worship-screen.md).
// 음표나 가사를 읽지 않는다 — 오선 다섯 줄과 세로줄(마디줄)의 자리만 찾아 그림을 자른다.
// 화면(캔버스)을 모르는 순수 함수라서 단위 시험에서 지어낸 그림으로 돌린다.

/** 어두운 정도(0 = 흰 종이, 1 = 검은 잉크)를 줄 순서로 담은 그림 */
export interface DarkMap { w: number; h: number; d: Float32Array }

/** 오선 한 벌: 맨 윗줄과 맨 아랫줄의 y, 줄이 그어진 x 범위, 줄 사이 간격 */
export interface Staff {
  top: number; bottom: number; left: number; right: number; gap: number;
  /** 맨 윗줄의 위 끝 y 와 맨 아랫줄의 아래 끝 y(줄 굵기까지) */
  topEdge: number; bottomEdge: number;
}

export interface Rect { x: number; y: number; w: number; h: number }

/**
 * 잘라 낸 조각 하나. 반으로 나눈 줄은 같은 system 번호를 갖는다.
 * 오선은 마디줄에서, 가사와 코드 이름은 그 가까운 글자 사이에서 자르므로 조각은 네모 여럿(parts)으로 이뤄진다.
 * x·y·w·h 는 둘을 감싸는 네모.
 */
export interface Piece extends Rect { system: number; parts: Rect[] }

const INK = 0.3;

/** RGBA 픽셀 → 어두운 정도. 투명한 곳은 흰 종이로 본다. */
export function darkMap(rgba: Uint8ClampedArray, w: number, h: number): DarkMap {
  const d = new Float32Array(w * h);
  for (let i = 0, p = 0; i < d.length; i++, p += 4) {
    const a = rgba[p + 3] / 255;
    const lum = (0.299 * rgba[p] + 0.587 * rgba[p + 1] + 0.114 * rgba[p + 2]) / 255;
    d[i] = a * (1 - lum);
  }
  return { w, h, d };
}

/** 그 줄에서 가장 길게 이어진 잉크(작은 끊김은 이어 본다)의 시작·끝 */
function longestRun(m: DarkMap, y: number): { len: number; from: number; to: number } {
  const row = y * m.w;
  const bridge = Math.max(2, Math.round(m.w / 200));
  let best = { len: 0, from: 0, to: 0 };
  let from = -1; let last = -1;
  for (let x = 0; x <= m.w; x++) {
    const on = x < m.w && m.d[row + x] >= INK;
    if (on) { if (from < 0) from = x; last = x; continue; }
    if (from >= 0 && x - last > bridge) {
      if (last - from + 1 > best.len) best = { len: last - from + 1, from, to: last };
      from = -1;
    }
  }
  if (from >= 0 && last - from + 1 > best.len) best = { len: last - from + 1, from, to: last };
  return best;
}

/** 오선을 찾는다: 가로로 길게 그어진 줄 다섯이 같은 간격으로 놓인 곳. 위에서 아래 순서. */
export function findStaves(m: DarkMap): Staff[] {
  const need = m.w * 0.3;
  const lines: { y: number; y0: number; y1: number; from: number; to: number }[] = [];
  let start = -1; let from = 0; let to = 0;
  for (let y = 0; y <= m.h; y++) {
    const run = y < m.h ? longestRun(m, y) : { len: 0, from: 0, to: 0 };
    if (run.len >= need) {
      if (start < 0) { start = y; from = run.from; to = run.to; } else { from = Math.min(from, run.from); to = Math.max(to, run.to); }
    } else if (start >= 0) {
      lines.push({ y: (start + y - 1) / 2, y0: start, y1: y - 1, from, to });
      start = -1;
    }
  }
  const staves: Staff[] = [];
  for (let i = 0; i + 4 < lines.length;) {
    const five = lines.slice(i, i + 5);
    const gaps = [1, 2, 3, 4].map((k) => five[k].y - five[k - 1].y);
    const mid = [...gaps].sort((a, b) => a - b)[1];
    const even = gaps.every((g) => Math.abs(g - mid) <= Math.max(1.5, mid * 0.35));
    if (even && mid >= 2 && mid <= m.h / 12) {
      staves.push({
        top: Math.round(five[0].y), bottom: Math.round(five[4].y),
        left: Math.min(...five.map((l) => l.from)), right: Math.max(...five.map((l) => l.to)), gap: mid,
        topEdge: five[0].y0, bottomEdge: five[4].y1,
      });
      i += 5;
    } else i += 1;
  }
  return staves;
}

/** y 줄의 잉크 양(x 범위 안) */
function rowInk(m: DarkMap, y: number, x0: number, x1: number): number {
  let n = 0;
  for (let x = x0, p = y * m.w + x0; x <= x1; x++, p++) if (m.d[p] >= INK) n++;
  return n;
}

interface Band { from: number; to: number; ink: number }

/** y0~y1 사이에서 잉크가 이어진 띠들 */
function inkBands(m: DarkMap, y0: number, y1: number, x0: number, x1: number): Band[] {
  const bands: Band[] = [];
  let from = -1; let ink = 0;
  for (let y = y0; y <= y1 + 1; y++) {
    const n = y <= y1 ? rowInk(m, y, x0, x1) : 0;
    if (n > 0) { if (from < 0) { from = y; ink = 0; } ink += n; } else if (from >= 0) { bands.push({ from, to: y - 1, ink }); from = -1; }
  }
  return bands;
}

/**
 * 오선 아래 y1 까지에서 가사 띠를 찾는다: 잉크가 가장 짙은 띠. 가사가 두 줄(1절·2절)이면 마지막 가사 띠까지.
 * attached = y1 에 붙은 띠(아래 오선 위로 솟은 음표)는 가사가 아니므로 뺀다.
 */
function lyricBand(m: DarkMap, s: Staff, y1: number, x0: number, x1: number, attached: boolean): { first: Band; last: Band; bands: Band[] } | null {
  const bands = inkBands(m, s.bottom + 1, y1, x0, x1);
  const free = attached ? bands.filter((b) => b.to < y1) : bands;
  if (free.length === 0) return null;
  const most = Math.max(...free.map((b) => b.ink));
  const dense = free.filter((b) => b.ink >= most * 0.5);
  const first = dense[0];
  let last = dense[dense.length - 1];
  // 2절 가사가 줄의 앞부분에만 있으면 잉크가 옅어 위에서 빠진다: 바로 아래에 같은 높이로 바짝 붙은 띠는 가사로 이어 본다.
  // 아래 오선의 코드 이름은 가사에서 떨어져 오선 쪽에 붙어 있으므로(위 틈이 아래 틈보다 넓다) 여기에 걸리지 않는다.
  const height = (band: Band) => band.to - band.from + 1;
  for (let i = bands.indexOf(last) + 1; i < bands.length; i++) {
    const band = bands[i];
    if (!free.includes(band)) break;
    const above = band.from - last.to - 1;
    const next = bands[i + 1];
    const under = (next ? next.from : y1 + 1) - band.to - 1;
    const close = above <= Math.max(2, height(last) * 0.6) && (!attached || above < under);
    const alike = height(band) >= height(first) * 0.5 && height(band) <= height(first) * 1.6;
    if (!close || !alike || band.ink < most * 0.1) break;
    last = band;
  }
  return { first, last, bands };
}

function median(xs: number[], fallback: number): number {
  if (xs.length === 0) return fallback;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
}

/** 줄 하나의 위아래 경계와 가사가 시작하는 y */
export interface SystemBand { top: number; bottom: number; lyricTop: number }

/**
 * 줄마다 위아래 경계. 위 오선과 아래 오선 사이에는 위 줄의 가사와 아래 줄의 코드 이름이 함께 있다:
 * 가사 띠 바로 아래 빈 틈의 가운데를 자른다. 첫 줄의 위는 다른 줄들의 여유만큼(제목은 빠진다),
 * 마지막 줄의 아래는 가사 띠가 끝나는 곳까지.
 */
export function systemBands(m: DarkMap, staves: Staff[]): SystemBand[] {
  if (staves.length === 0) return [];
  const span = (a: Staff, b: Staff) => [Math.max(0, Math.min(a.left, b.left)), Math.min(m.w - 1, Math.max(a.right, b.right))] as const;
  const found = staves.map((s, i) => {
    const lower = staves[i + 1];
    if (lower) {
      const [x0, x1] = span(s, lower);
      const y1 = lower.top - 1;
      const lyric = y1 > s.bottom ? lyricBand(m, s, y1, x0, x1, true) : null;
      if (!lyric) return { cut: Math.round((s.bottom + lower.top) / 2), lyricTop: s.bottom + 1 };
      const next = lyric.bands.find((b) => b.from > lyric.last.to);
      return { cut: Math.round((lyric.last.to + 1 + (next ? next.from - 1 : y1)) / 2), lyricTop: lyric.first.from };
    }
    return null;
  });
  const cuts = found.flatMap((f) => (f ? [f.cut] : []));
  const above = median(cuts.map((c, i) => staves[i + 1].top - c), Math.round(staves[0].gap * 5));
  const below = median(cuts.map((c, i) => c - staves[i].bottom), Math.round(staves[0].gap * 7));
  return staves.map((s, i) => {
    const top = i === 0 ? Math.max(0, s.top - above) : cuts[i - 1] + 1;
    const f = found[i];
    if (f) return { top, bottom: f.cut, lyricTop: f.lyricTop };
    // 마지막 줄: 아래에 오선이 없으므로 가사 띠를 넉넉한 범위에서 찾는다
    const y1 = Math.min(m.h - 1, s.bottom + Math.round(below * 1.5));
    const lyric = lyricBand(m, s, y1, s.left, s.right, false);
    const bottom = lyric ? Math.min(m.h - 1, lyric.last.to + Math.round(s.gap)) : Math.min(m.h - 1, s.bottom + below);
    return { top, bottom, lyricTop: lyric ? lyric.first.from : s.bottom + 1 };
  });
}

/** 오선 안(맨 윗줄~맨 아랫줄)에서 x 칸의 잉크 양 */
function staffInk(m: DarkMap, s: Staff, x: number): number {
  let n = 0;
  for (let y = s.topEdge; y <= s.bottomEdge; y++) if (m.d[y * m.w + x] >= INK) n++;
  return n;
}

/**
 * 오선을 위에서 아래까지 가로지르는 세로줄(마디줄)의 x. 음표 기둥도 오선을 다 가로지를 때가 있어 둘을 거른다:
 * - 기둥은 음표 머리 때문에 오선 밖으로 조금이라도 나간다. 마디줄은 맨 윗줄과 맨 아랫줄에서 딱 끝난다.
 * - 꼬리 묶음(가로 막대)이 세로줄을 뚫고 지나가면 기둥이다. 마디줄은 양옆에 같은 높이로 걸친 잉크가 없다.
 */
export function findBarlines(m: DarkMap, s: Staff): number[] {
  const height = s.bottomEdge - s.topEdge + 1;
  const dark = (x: number, y: number) => x >= 0 && x < m.w && y >= 0 && y < m.h && m.d[y * m.w + x] >= INK;
  const counts: number[] = [];
  for (let x = s.left; x <= s.right; x++) counts.push(staffInk(m, s, x));
  // 오선 줄이 지나가는 y 는 어디서나 잉크가 있으므로 「걸친 잉크」를 셀 때 뺀다
  const lineRow: boolean[] = [];
  for (let y = s.topEdge; y <= s.bottomEdge; y++) lineRow.push(rowInk(m, y, s.left, s.right) >= (s.right - s.left) * 0.5);
  const side = Math.max(2, Math.round(s.gap * 0.4));
  const crossed = (from: number, to: number) => {
    let n = 0;
    for (let y = s.topEdge; y <= s.bottomEdge; y++) if (!lineRow[y - s.topEdge] && dark(from - side, y) && dark(to + side, y)) n++;
    return n >= 2;
  };
  // 음표 머리가 바로 옆에 붙어 있으면 기둥이다. 줄 바로 위아래 한 칸은 번짐이 있어 보지 않는다.
  const nearLine = lineRow.map((_, k) => Boolean(lineRow[k - 1] || lineRow[k] || lineRow[k + 1]));
  const attached = (from: number, to: number) => [[from, -1], [to, 1]].some(([edge, dir]) => {
    let n = 0;
    for (let y = s.topEdge; y <= s.bottomEdge; y++) if (!nearLine[y - s.topEdge] && dark(edge + dir * 2, y) && dark(edge + dir * 3, y)) n++;
    return n >= 2;
  });
  const out: number[] = [];
  let from = -1;
  for (let x = s.left; x <= s.right + 1; x++) {
    const on = x <= s.right && counts[x - s.left] >= height * 0.94
      && !dark(x, s.topEdge - 1) && !dark(x, s.topEdge - 2) && !dark(x, s.bottomEdge + 1) && !dark(x, s.bottomEdge + 2);
    if (on) { if (from < 0) from = x; } else if (from >= 0) {
      // 굵은 덩어리(꽉 찬 음표 묶음 등)는 마디줄이 아니다
      if (x - from <= Math.max(3, s.gap) && !crossed(from, x - 1) && !attached(from, x - 1)) out.push(Math.round((from + x - 1) / 2));
      from = -1;
    }
  }
  // 마디는 오선 간격의 네 배보다 좁지 않다: 그보다 가까이 모인 세로줄은 하나만 마디줄이고
  // 나머지는 바로 옆 음표의 기둥이다. 둘레가 가장 깨끗한 것을 남긴다.
  const kept: number[] = [];
  for (let i = 0; i < out.length;) {
    let j = i;
    while (j + 1 < out.length && out[j + 1] - out[j] < s.gap * 4) j++;
    let best = out[i];
    for (let k = i + 1; k <= j; k++) if (barClutter(m, s, out[k]) < barClutter(m, s, best)) best = out[k];
    kept.push(best);
    i = j + 1;
  }
  return kept;
}

/**
 * 세로줄 둘레가 얼마나 어수선한가(작을수록 깨끗하다). 마디줄 옆은 오선뿐이고,
 * 음표 기둥 옆에는 머리·꼬리·묶음 막대가 있다. 오선 줄의 잉크는 어느 자리에서나 같으므로 견줄 때는 상쇄된다.
 */
export function barClutter(m: DarkMap, s: Staff, x: number): number {
  const reach = Math.max(3, Math.round(s.gap * 0.8));
  const over = Math.round(s.gap);
  let n = 0;
  for (let y = Math.max(0, s.topEdge - over); y <= Math.min(m.h - 1, s.bottomEdge + over); y++) {
    for (let dx = 2; dx <= reach; dx++) {
      if (x - dx >= 0 && m.d[y * m.w + x - dx] >= INK) n++;
      if (x + dx < m.w && m.d[y * m.w + x + dx] >= INK) n++;
    }
  }
  return n;
}

/** 마디줄을 못 찾았을 때: want 가까이에서 오선 다섯 줄만 있는 빈 자리(음표 사이)의 가운데 x. 없으면 null. */
function staffGap(m: DarkMap, s: Staff, want: number, reach: number): number | null {
  const counts: number[] = [];
  for (let x = s.left; x <= s.right; x++) counts.push(staffInk(m, s, x));
  const plain = median(counts, 5);
  const need = Math.max(3, Math.round(s.gap));
  const empty = (x: number) => x >= s.left && x <= s.right && counts[x - s.left] <= plain;
  let best: number | null = null;
  for (let x = Math.round(want - reach); x <= want + reach; x++) {
    if (!empty(x)) continue;
    let b = x;
    while (empty(b + 1)) b++;
    if (b - x + 1 >= need) {
      const c = Math.round((x + b) / 2);
      if (best === null || Math.abs(c - want) < Math.abs(best - want)) best = c;
    }
    x = b;
  }
  return best;
}

/** 네모 안에서 잉크가 있는 x 범위(없으면 null) */
function inkSpan(m: DarkMap, y0: number, y1: number, x0: number, x1: number): { from: number; to: number } | null {
  let from = -1; let to = -1;
  for (let x = x0; x <= x1; x++) {
    let on = false;
    for (let y = y0; y <= y1 && !on; y++) on = m.d[y * m.w + x] >= INK;
    if (on) { if (from < 0) from = x; to = x; }
  }
  return from < 0 ? null : { from, to };
}

export interface SheetPlan { staves: Staff[]; pieces: Piece[] }

function bounds(parts: Rect[], system: number): Piece {
  const x = Math.min(...parts.map((p) => p.x)); const y = Math.min(...parts.map((p) => p.y));
  return {
    system, parts, x, y,
    w: Math.max(...parts.map((p) => p.x + p.w)) - x, h: Math.max(...parts.map((p) => p.y + p.h)) - y,
  };
}

/**
 * y0~y1 띠에서 want 와 가장 가까운 글자 사이 빈 칸의 x(없으면 want). 글자를 반으로 가르지 않으려는 것.
 * leftFirst 면 왼쪽을 끝까지 먼저 찾는다(오른쪽 틈이 더 가까워도).
 */
function lyricGap(m: DarkMap, y0: number, y1: number, want: number, reach: number, lo: number, hi: number, leftFirst = false): number {
  const blank = (x: number) => { for (let y = y0; y <= y1; y++) if (m.d[y * m.w + x] >= INK) return false; return true; };
  const order = [want];
  if (leftFirst) {
    for (let k = 1; k <= reach; k++) order.push(want - k);
    for (let k = 1; k <= reach; k++) order.push(want + k);
  } else for (let k = 1; k <= reach; k++) order.push(want + k, want - k);
  {
    for (const x of order) {
      if (x <= lo || x >= hi || !blank(x)) continue;
      // 빈 칸이 이어지면 그 가운데로(한쪽 글자에 바짝 붙지 않게), 다만 너무 멀리 가지는 않는다
      let a = x; let b = x;
      while (a - 1 > lo && x - a < reach && blank(a - 1)) a--;
      while (b + 1 < hi && b - x < reach && blank(b + 1)) b++;
      return Math.round((a + b) / 2);
    }
  }
  return want;
}

/**
 * 악보 그림을 조각으로 나눈다. 한 줄에 마디가 넷 이상이면 가운데 마디줄에서 반으로 나눠
 * 화면의 한 줄이 두 마디쯤 되게 한다(본보기 화면의 크기).
 */
export function planSheet(m: DarkMap): SheetPlan {
  const staves = findStaves(m);
  const bands = systemBands(m, staves);
  const inner = staves.map((s) => {
    const width = s.right - s.left;
    return findBarlines(m, s).filter((x) => x > s.left + width * 0.06 && x < s.right - width * 0.06);
  });
  // 한 줄에 마디가 넷쯤인 악보면 모든 줄을 반으로 나눈다(줄마다 다르게 하면 크기가 들쭉날쭉해진다)
  const halve = median(inner.map((xs) => xs.length), 0) >= 3;
  const widest = Math.max(0, ...staves.map((s) => s.right - s.left));
  const pieces: Piece[] = [];
  staves.forEach((s, i) => {
    const { top, bottom, lyricTop } = bands[i];
    const pad = Math.round(s.gap * 1.5);
    const span = inkSpan(m, top, bottom, 0, m.w - 1) ?? { from: s.left, to: s.right };
    const x0 = Math.max(0, span.from - pad); const x1 = Math.min(m.w - 1, span.to + pad);
    const width = s.right - s.left;
    const mid = (s.left + s.right) / 2;
    const whole: Rect = { x: x0, y: top, w: x1 - x0 + 1, h: bottom - top + 1 };
    // 가운데 가까운 마디줄. 둘레가 눈에 띄게 어수선한 것(마디줄로 잘못 잡힌 음표 기둥)은 고르지 않는다
    const near = inner[i].filter((x) => Math.abs(x - mid) <= width * 0.25).map((x) => ({ x, mess: barClutter(m, s, x) }));
    const clean = Math.min(...near.map((c) => c.mess));
    const bar = near.filter((c) => c.mess <= clean * 1.15).sort((a, b) => Math.abs(a.x - mid) - Math.abs(b.x - mid))[0]?.x;
    // 짧은 줄(마지막 줄 등)은 나누지 않는다
    const at = !halve || width < widest * 0.6 ? undefined
      : bar !== undefined ? bar + Math.max(2, Math.round(s.gap * 0.5)) : staffGap(m, s, mid, width * 0.15) ?? undefined;
    if (at === undefined) { pieces.push({ ...whole, system: i, parts: [whole] }); return; }
    const lyricCut = lyricTop <= bottom ? lyricGap(m, lyricTop, bottom, at, Math.round(width * 0.08), x0, x1) : at;
    // 오선 위의 코드 이름이 마디줄에 걸쳐 있으면 글자 사이로 비켜 자른다(Bm7 이 E 와 3m7 로 갈리지 않게).
    // 걸친 코드는 뒤 마디의 것이므로 왼쪽 틈부터 찾는다
    const staffTop = Math.max(top, s.topEdge);
    const aboveCut = staffTop > top ? lyricGap(m, top, staffTop - 1, at, Math.round(width * 0.04), x0, x1, true) : at;
    const rows = [
      { y: top, h: staffTop - top, cut: aboveCut },
      { y: staffTop, h: lyricTop - staffTop, cut: at },
      { y: lyricTop, h: bottom - lyricTop + 1, cut: lyricCut },
    ].filter((r) => r.h > 0);
    pieces.push(bounds(rows.map((r) => ({ x: x0, y: r.y, w: r.cut - x0 + 1, h: r.h })).filter((r) => r.w > 0), i));
    pieces.push(bounds(rows.map((r) => ({ x: r.cut + 1, y: r.y, w: x1 - r.cut, h: r.h })).filter((r) => r.w > 0), i));
  });
  return { staves, pieces };
}

/** 조각을 화면 한 장에 perSlide 개씩 묶는다. */
export function groupPieces<T>(pieces: T[], perSlide = 2): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < pieces.length; i += perSlide) out.push(pieces.slice(i, i + perSlide));
  return out;
}

/** 이 그림이 「여러 줄짜리 악보 한 장」인가: 오선이 셋 이상이면 그렇다고 본다(만들어진 PPT 화면은 한두 줄). */
export const looksLikeSheet = (staves: Staff[]): boolean => staves.length >= 3;
