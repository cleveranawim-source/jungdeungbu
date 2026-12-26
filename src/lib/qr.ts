import { encode } from 'uqr';

/** 검은 모듈마다 단위 정사각형 하나. 원문은 SVG 속성에 넣지 않는다. */
export function qrDrawing(text: string) {
  const { size, data } = encode(text, { ecc: 'M', border: 4 });
  let path = '';
  data.forEach((row, y) => row.forEach((dark, x) => {
    if (dark) path += `M${x},${y}h1v1h-1z`;
  }));
  return { size, path };
}
