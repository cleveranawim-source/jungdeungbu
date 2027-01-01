// 악보와 가사를 「검은 잉크 + 투명한 바탕」으로 바꾸는 계산(docs/intent/worship-screen.md).
// 이렇게 해 두면 예배 화면이 우리 배경 위에 올리고 흰 외곽선을 두를 수 있다.
// 캔버스를 모르는 순수 함수다.

export interface InkOptions {
  /** 이보다 옅으면 종이로 본다 */
  low?: number;
  /** 이보다 짙으면 꽉 찬 잉크 */
  high?: number;
}

/**
 * RGBA 픽셀을 제자리에서 잉크로 바꾼다: 어둡거나 색이 있는 곳은 검정, 나머지는 투명.
 * 돌려주는 값은 잉크가 덮은 비율(0~1)과 잉크가 있는 네모 — 화면이 비었는지, 어디를 키워 보일지 정할 때 쓴다.
 */
export function toInk(rgba: Uint8ClampedArray, w: number, h: number, { low = 0.12, high = 0.55 }: InkOptions = {}):
  { cover: number; box: [number, number, number, number] | null } {
  let n = 0; let x0 = w; let y0 = h; let x1 = -1; let y1 = -1;
  for (let y = 0, p = 0; y < h; y++) {
    for (let x = 0; x < w; x++, p += 4) {
      const a = rgba[p + 3] / 255;
      const r = rgba[p]; const g = rgba[p + 1]; const b = rgba[p + 2];
      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      const chroma = (Math.max(r, g, b) - Math.min(r, g, b)) / 255;
      let ink = a * Math.max(1 - lum, chroma);
      ink = Math.min(1, Math.max(0, (ink - low) / (high - low)));
      ink = ink * ink * (3 - 2 * ink);
      rgba[p] = rgba[p + 1] = rgba[p + 2] = 0;
      rgba[p + 3] = Math.round(ink * 255);
      if (ink > 0.5) {
        n++;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
    }
  }
  return { cover: n / (w * h), box: x1 < 0 ? null : [x0 / w, y0 / h, (x1 + 1) / w, (y1 + 1) / h] };
}

/** 여러 장의 잉크 네모를 하나로 합친다(한 곡의 모든 장을 같은 크기로 키워 보이게). */
export function unionBox(boxes: ([number, number, number, number] | null)[]): [number, number, number, number] | null {
  const real = boxes.filter((b): b is [number, number, number, number] => b !== null);
  if (real.length === 0) return null;
  return [Math.min(...real.map((b) => b[0])), Math.min(...real.map((b) => b[1])), Math.max(...real.map((b) => b[2])), Math.max(...real.map((b) => b[3]))];
}
