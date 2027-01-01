// 올린 파일(PDF·그림)을 예배 화면의 장으로 바꾼다(docs/intent/worship-screen.md). 브라우저 캔버스를 쓴다.
//  · 악보 한 장(오선이 세 줄 이상인 흰 종이): 줄마다 반으로 잘라 「가락 두 줄 + 큰 가사」 화면을 새로 만든다.
//  · 파워포인트에서 PDF 로 저장한 곡: 쪽마다 한 장. 배경 그림을 떼어 낼 수 있으면 검은 잉크만 남겨
//    우리 배경 위에 올리고(ink), 쪽 전체가 그림 한 장이면 올린 모습 그대로 둔다(plain).
//  · 설교 자료: 쪽마다 그대로.
// PDF 를 읽는 도구(pdf.js)는 올릴 때만 내려받는다 — 주보를 보는 화면에는 실리지 않는다.
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
import { SLIDE_MAX_BYTES, DECK_MAX_PAGES, type NewSlide } from '../data/decks';
import { uploadKind } from '../lib/deckFiles';
import { toInk, unionBox } from '../lib/ink';
import { darkMap, groupPieces, looksLikeSheet, planSheet, type DarkMap, type Piece } from '../lib/sheet';
import type { DeckKind, DeckMade, InkBox } from '../types';

export interface Converted {
  slides: NewSlide[];
  made: DeckMade;
  box: InkBox | null;
  /** 원본 그림이 작아 글자가 흐릴 수 있다 */
  soft?: boolean;
  /** 악보 PDF 에서 오선을 찾지 못해 뺀 쪽의 수(올린 사람에게 알린다) */
  skipped?: number;
}

/** 사용자에게 그대로 보여 줄 수 있는 말로 된 오류 */
export class ConvertError extends Error {}

// 새로 만드는 찬양 화면: 곡 제목 띠 아래에 들어가는 2:1 그림
const SHEET_W = 1760;
const SHEET_H = 880;
const SHEET_PAD = 50;
const SHEET_GAP = 30;
const SHEET_GAP_MAX = 96;
/** 악보 그림에서 잉크로 보는 문턱: 옅은 번짐은 버려야 오선이 뭉개지지 않는다 */
const SHEET_INK = { low: 0.3, high: 0.62 };
/** 쪽을 그대로 옮길 때의 긴 변(픽셀) */
const PAGE_LONG = 1600;
const PLAIN_LONG = 1440;
/** 악보 한 장을 읽을 때의 긴 변: 잘라서 크게 키우므로 넉넉하게 그린다 */
const SHEET_LONG = 3000;
/**
 * 악보로 읽어 새로 만드는 PDF 의 쪽 수 한도. 쪽마다 큰 캔버스를 들고 있어야 해서(한 쪽에 25MB 쯤) 더 긴 파일은
 * 쪽마다 한 장으로 옮긴다 — 악보는 몇 쪽이면 끝나고, 더 길면 악보집이거나 잘못 알아본 문서다.
 */
const SHEET_MAX_PAGES = 8;

function canvasOf(w: number, h: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w));
  canvas.height = Math.max(1, Math.round(h));
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new ConvertError('이 브라우저에서는 그림을 만들지 못해요');
  return { canvas, ctx };
}

const release = (c: HTMLCanvasElement) => { c.width = 0; c.height = 0; };

const blobOf = (c: HTMLCanvasElement, type: string, quality?: number) =>
  new Promise<Blob | null>((resolve) => c.toBlob(resolve, type, quality));

function scaled(c: HTMLCanvasElement, factor: number): HTMLCanvasElement {
  const { canvas, ctx } = canvasOf(c.width * factor, c.height * factor);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(c, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/**
 * 캔버스를 한 장의 그림으로. WebP 를 만들지 못하는 브라우저(사파리)는 PNG(잉크)·JPEG(그대로)로.
 * 문서 하나의 한도(1MiB)를 넘으면 화질과 크기를 조금씩 낮춘다.
 */
async function encode(source: HTMLCanvasElement, mode: NewSlide['mode']): Promise<NewSlide> {
  let canvas = source;
  try {
    for (let attempt = 0; attempt < 6; attempt++) {
      const quality = mode === 'ink' ? 0.8 : 0.8 - attempt * 0.06;
      let blob = await blobOf(canvas, 'image/webp', quality);
      if (!blob || blob.type !== 'image/webp') blob = await blobOf(canvas, mode === 'ink' ? 'image/png' : 'image/jpeg', quality);
      if (!blob) throw new ConvertError('이 브라우저에서는 그림을 만들지 못해요');
      if (blob.size <= SLIDE_MAX_BYTES) return { mode, w: canvas.width, h: canvas.height, bytes: new Uint8Array(await blob.arrayBuffer()) };
      const smaller = scaled(canvas, 0.82);
      if (canvas !== source) release(canvas);
      canvas = smaller;
    }
    throw new ConvertError('그림이 너무 커서 올리지 못해요');
  } finally {
    if (canvas !== source) release(canvas);
  }
}

/**
 * 흰 종이 위의 악보인가: 종이(밝은 곳)가 그림의 절반 가까이는 돼야 한다. 사진 배경 위의 악보는 잘라서 새로 만들 수 없다.
 * 어두운 곳의 비율로 재면 안 된다 — 작은 그림의 빽빽한 악보는 번진 잉크만으로 넷에 하나가 어둡다.
 */
function paperLike(m: DarkMap): boolean {
  let light = 0;
  const step = 7; // 골고루 뽑아 본다
  let seen = 0;
  for (let i = 0; i < m.d.length; i += step) { seen++; if (m.d[i] < 0.12) light++; }
  return light / Math.max(1, seen) >= 0.45;
}

interface SheetSource { canvas: HTMLCanvasElement; pieces: Piece[] }

/**
 * 그림이 악보 한 장이면 자를 자리를 돌려준다. 아니면 null.
 * following = 앞 쪽이 이미 악보로 읽힌 PDF 의 다음 쪽: 곡의 끝이 한두 줄만 넘어온 쪽도 악보로 받는다.
 */
function readSheet(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D, following = false): Piece[] | null {
  const m = darkMap(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
  if (!paperLike(m)) return null;
  const plan = planSheet(m);
  const sheet = following ? plan.staves.length >= 1 : looksLikeSheet(plan.staves);
  return sheet && plan.pieces.length > 0 ? plan.pieces : null;
}

/** 원본이 작아 이만큼 넘게 키워야 하면 글자가 흐리다: 올린 사람에게 알린다 */
const SOFT_SCALE = 2.2;

/**
 * 가사 띠의 잉크 문턱. 작은 그림을 크게 키우면 획 사이의 옅은 번짐까지 잉크가 돼
 * 「를」·「들」 같은 글자가 덩어리로 메워진다 — 키우는 만큼 문턱을 올려 획 사이를 비운다.
 * 오선과 코드 이름은 원래 옅고 가는 줄이라 같은 문턱을 쓰면 사라지므로 그대로 둔다.
 */
function textInk(scale: number) {
  const t = Math.min(1, Math.max(0, (scale - 1.4) / 2));
  return { low: SHEET_INK.low + 0.2 * t, high: SHEET_INK.high + 0.12 * t };
}

/**
 * 자른 조각을 둘씩 한 화면에 올린다. 곡 전체가 같은 크기로 보이게 배율과 줄 사이는 하나만 쓴다.
 * 줄은 왼쪽 끝을 맞춘다(악보를 읽는 눈이 다음 줄의 같은 자리로 돌아온다).
 */
async function buildSheetSlides(sources: SheetSource[], tick: () => void): Promise<Converted> {
  const all = sources.flatMap((s) => s.pieces.map((piece) => ({ piece, canvas: s.canvas })));
  const groups = groupPieces(all, 2);
  const scale = Math.min(...groups.map((g) => Math.min(
    (SHEET_W - 2 * SHEET_PAD) / Math.max(...g.map((x) => x.piece.w)),
    (SHEET_H - SHEET_GAP * (g.length - 1)) / g.reduce((sum, x) => sum + x.piece.h, 0),
  )));
  // 높이가 남으면 줄 사이를 벌린다: 윗줄의 가사와 아랫줄의 코드 이름이 한 덩어리로 붙어 보이지 않게
  const spare = Math.min(...groups.filter((g) => g.length > 1).map((g) => (SHEET_H - g.reduce((sum, x) => sum + x.piece.h * scale, 0)) / (g.length - 1)), SHEET_GAP_MAX);
  const gap = Math.max(SHEET_GAP, Math.min(SHEET_GAP_MAX, spare * 0.7));
  const text = textInk(scale);
  const slides: NewSlide[] = [];
  for (const g of groups) {
    const { canvas, ctx } = canvasOf(SHEET_W, SHEET_H);
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, SHEET_W, SHEET_H);
    ctx.imageSmoothingQuality = 'high';
    const total = g.reduce((sum, x) => sum + x.piece.h * scale, 0) + gap * (g.length - 1);
    const left = (SHEET_W - Math.max(...g.map((x) => x.piece.w)) * scale) / 2;
    let y = (SHEET_H - total) / 2;
    const bands: { x: number; y: number; w: number; h: number; lyric: boolean }[] = [];
    for (const { piece, canvas: from } of g) {
      piece.parts.forEach((r, i) => {
        const to = { x: left + (r.x - piece.x) * scale, y: y + (r.y - piece.y) * scale, w: r.w * scale, h: r.h * scale };
        ctx.drawImage(from, r.x, r.y, r.w, r.h, to.x, to.y, to.w, to.h);
        // parts 는 [오선 위, 오선, 가사] 차례다(lib/sheet.ts). 코드 이름은 획이 가늘어 오선과 같은 문턱을 쓴다
        bands.push({ ...to, lyric: i === 2 });
      });
      y += piece.h * scale + gap;
    }
    // 띠마다 잉크로: 오선과 코드 이름은 옅은 줄까지 살리고, 가사는 획 사이를 비운다
    const inked = bands.map((b) => {
      const x = Math.max(0, Math.floor(b.x)); const top = Math.max(0, Math.floor(b.y));
      const w = Math.min(SHEET_W - x, Math.ceil(b.w) + 1); const h = Math.min(SHEET_H - top, Math.ceil(b.h) + 1);
      if (w <= 0 || h <= 0) return null;
      const image = ctx.getImageData(x, top, w, h);
      toInk(image.data, w, h, b.lyric ? text : SHEET_INK);
      return { image, x, top };
    });
    ctx.clearRect(0, 0, SHEET_W, SHEET_H);
    for (const part of inked) if (part) ctx.putImageData(part.image, part.x, part.top);
    slides.push(await encode(canvas, 'ink'));
    release(canvas);
    tick();
  }
  // 새로 만든 화면은 이미 여백까지 맞춰 놓았다: 더 키우지 않는다(box 없음)
  return { slides, made: 'sheet', box: null, soft: scale > SOFT_SCALE };
}

// ---------- 그림 파일 ----------

async function loadImage(file: Blob): Promise<{ canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D }> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new ConvertError('그림을 읽지 못했어요. PNG·JPG 그림인지 확인해 주세요');
  }
  // 너무 큰 사진은 줄여서 읽는다
  const factor = Math.min(1, 4000 / Math.max(bitmap.width, bitmap.height));
  const { canvas, ctx } = canvasOf(bitmap.width * factor, bitmap.height * factor);
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return { canvas, ctx };
}

async function plainFrom(canvas: HTMLCanvasElement): Promise<NewSlide> {
  const factor = Math.min(1, PLAIN_LONG / Math.max(canvas.width, canvas.height));
  if (factor === 1) return encode(canvas, 'plain');
  const small = scaled(canvas, factor);
  try { return await encode(small, 'plain'); } finally { release(small); }
}

async function convertImage(file: Blob, kind: DeckKind, progress: Progress): Promise<Converted> {
  const { canvas, ctx } = await loadImage(file);
  try {
    const pieces = kind === 'song' ? readSheet(canvas, ctx) : null;
    if (pieces) {
      const slideCount = Math.ceil(pieces.length / 2);
      let done = 0;
      progress(0, slideCount);
      return await buildSheetSlides([{ canvas, pieces }], () => progress(++done, slideCount));
    }
    progress(0, 1);
    const slide = await plainFrom(canvas);
    progress(1, 1);
    return { slides: [slide], made: 'pages', box: null };
  } finally {
    release(canvas);
  }
}

// ---------- PDF ----------

type Pdfjs = typeof import('pdfjs-dist');
let pdfjsReady: Promise<Pdfjs> | null = null;

function loadPdfjs(): Promise<Pdfjs> {
  pdfjsReady ??= (async () => {
    const [lib, worker] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')]);
    lib.GlobalWorkerOptions.workerSrc = worker.default;
    return lib;
  })();
  pdfjsReady.catch(() => { pdfjsReady = null; });
  return pdfjsReady;
}

async function renderPage(page: PDFPageProxy, long: number, more: Record<string, unknown> = {}) {
  const base = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: long / Math.max(base.width, base.height) });
  const made = canvasOf(viewport.width, viewport.height);
  await page.render({ canvas: made.canvas, viewport, ...more }).promise;
  return made;
}

interface Boxes { length: number; isEmpty(i: number): boolean; minX(i: number): number; minY(i: number): number; maxX(i: number): number; maxY(i: number): number }
interface ObjStore { get(id: string, callback: (value: unknown) => void): void }

/**
 * 그림 객체가 배경·장식인가: 색이 있거나 회색조가 많은 그림.
 * 회색빛 종이에 검은 잉크가 얹힌 그림(악보를 스캔한 조각)은 배경이 아니다 — 떼어 내면 악보가 사라진다.
 */
function looksLikeBackdrop(bitmap: CanvasImageSource): { opaque: number; decor: boolean; paper: boolean } {
  const { canvas, ctx } = canvasOf(64, 64);
  ctx.drawImage(bitmap, 0, 0, 64, 64);
  const d = ctx.getImageData(0, 0, 64, 64).data;
  release(canvas);
  let opaque = 0; let color = 0; let mid = 0; let dark = 0;
  for (let p = 0; p < d.length; p += 4) {
    if (d[p + 3] < 40) continue;
    opaque++;
    const r = d[p]; const g = d[p + 1]; const b = d[p + 2];
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    if (Math.max(r, g, b) - Math.min(r, g, b) > 50) color++;
    else if (lum > 0.25 && lum < 0.8) mid++;
    else if (lum <= 0.25) dark++;
  }
  const n = Math.max(1, opaque);
  // 종이 위의 잉크처럼 보이는 그림(악보·글을 스캔한 것): 색이 거의 없고 검은 잉크가 조금 있다
  const paper = color / n <= 0.15 && dark / n > 0.01 && dark / n < 0.3;
  return { opaque: opaque / 4096, decor: opaque / 4096 > 0.3 && (color / n > 0.15 || (mid / n > 0.4 && !paper)), paper };
}

/** '#rrggbb' 가 흰 종이 위에서 사라질 만큼 밝은 색인가 */
function lightColor(hex: string): boolean {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!m) return false;
  const [r, g, b] = [m[1], m[2], m[3]].map((x) => parseInt(x, 16));
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.8;
}

/**
 * 이 쪽에서 건너뛸 그리기 명령(배경 그림)과, 잉크로 바꾸면 내용이 사라질 쪽인지. 첫 렌더가 끝난 뒤에 부른다.
 *  · lightText: 밝은 색 글자가 있다 — 흰 가사는 배경을 떼면 흰 바탕에서 사라진다.
 *  · lostPaper: 쪽을 넓게 덮은 그림이 종이 위의 악보처럼 보인다 — 떼면 글자만 남고 악보가 사라진다.
 * 둘 중 하나면 그 쪽은 올린 모습 그대로 둔다.
 */
async function backdropOps(lib: Pdfjs, page: PDFPageProxy): Promise<{ skip: Set<number>; lightText: boolean; lostPaper: boolean }> {
  const skip = new Set<number>();
  const boxes = (page as unknown as { recordedBBoxes: Boxes | null }).recordedBBoxes;
  const ops = await page.getOperatorList();
  const O = lib.OPS as Record<string, number>;
  const imageOps = new Set([O.paintImageXObject, O.paintInlineImageXObject, O.paintImageXObjectRepeat].filter((x) => x !== undefined));
  const stores = page as unknown as { objs: ObjStore; commonObjs: ObjStore };
  // 글자를 그리는 명령이 나올 때의 채움 색을 따라간다(pdf.js 는 채움 색을 모두 '#rrggbb' 하나로 바꿔 준다)
  const textOps = new Set([O.showText, O.showSpacedText, O.nextLineShowText, O.nextLineSetSpacingShowText].filter((x) => x !== undefined));
  let fill = '#000000';
  const saved: string[] = [];
  let lightText = false;
  let lostPaper = false;
  for (let i = 0; i < ops.fnArray.length; i++) {
    const fn = ops.fnArray[i];
    if (fn === O.save || fn === O.paintFormXObjectBegin) saved.push(fill);
    else if (fn === O.restore || fn === O.paintFormXObjectEnd) fill = saved.pop() ?? fill;
    else if (fn === O.setFillRGBColor) {
      const color: unknown = (ops.argsArray[i] as unknown[] | null)?.[0];
      if (typeof color === 'string') fill = color;
    } else if (textOps.has(fn) && lightColor(fill)) lightText = true;
    if (!imageOps.has(fn)) continue;
    const area = boxes && i < boxes.length && !boxes.isEmpty(i) ? (boxes.maxX(i) - boxes.minX(i)) * (boxes.maxY(i) - boxes.minY(i)) : 0;
    const arg: unknown = (ops.argsArray[i] as unknown[] | null)?.[0];
    let obj: unknown = arg;
    if (typeof arg === 'string') {
      const store = arg.startsWith('g_') ? stores.commonObjs : stores.objs;
      obj = await Promise.race([
        new Promise((resolve) => { try { store.get(arg, resolve); } catch { resolve(null); } }),
        new Promise((resolve) => setTimeout(() => resolve(null), 3000)),
      ]);
    }
    const bitmap = (obj as { bitmap?: CanvasImageSource } | null)?.bitmap;
    if (!bitmap) continue;
    const { opaque, decor, paper } = looksLikeBackdrop(bitmap);
    if (decor || (area >= 0.5 && opaque >= 0.9)) {
      skip.add(i);
      if (paper) lostPaper = true;
    }
  }
  return { skip, lightText, lostPaper };
}

/** 쪽 하나를 한 장으로: 배경을 떼어 잉크만 남길 수 있으면 ink, 아니면 그대로 */
async function pageSlide(lib: Pdfjs, page: PDFPageProxy, allowInk: boolean): Promise<{ slide: NewSlide; box: InkBox | null }> {
  const full = await renderPage(page, PAGE_LONG, allowInk ? { recordOperations: true } : {});
  try {
    if (allowInk) {
      const found = await backdropOps(lib, page).catch(() => null);
      if (found && !found.lightText && !found.lostPaper) {
        const { skip } = found;
        const bare = skip.size === 0 ? full : await renderPage(page, PAGE_LONG, { operationsFilter: (i: number) => !skip.has(i) });
        try {
          const image = bare.ctx.getImageData(0, 0, bare.canvas.width, bare.canvas.height);
          const { cover, box } = toInk(image.data, bare.canvas.width, bare.canvas.height);
          // 잉크가 거의 없으면 쪽 전체가 그림 한 장이었던 것, 너무 많으면 사진이 남은 것 → 그대로 둔다
          if (cover >= 0.008 && cover <= 0.3 && box) {
            const ink = canvasOf(bare.canvas.width, bare.canvas.height);
            ink.ctx.putImageData(image, 0, 0);
            try { return { slide: await encode(ink.canvas, 'ink'), box }; } finally { release(ink.canvas); }
          }
        } finally {
          if (bare !== full) release(bare.canvas);
        }
      }
    }
    return { slide: await plainFrom(full.canvas), box: null };
  } finally {
    release(full.canvas);
  }
}

async function convertPdf(file: Blob, kind: DeckKind, progress: Progress): Promise<Converted> {
  const lib = await loadPdfjs().catch(() => { throw new ConvertError('PDF를 읽는 도구를 내려받지 못했어요. 연결을 확인하고 다시 해 주세요'); });
  let pdf: PDFDocumentProxy;
  try {
    pdf = await lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  } catch (e) {
    const name = (e as { name?: string } | null)?.name;
    throw new ConvertError(name === 'PasswordException' ? '암호가 걸린 PDF는 올리지 못해요' : 'PDF를 읽지 못했어요. 파일이 깨지지 않았는지 확인해 주세요');
  }
  try {
    if (pdf.numPages > DECK_MAX_PAGES) throw new ConvertError(`${DECK_MAX_PAGES}쪽까지 올릴 수 있어요(이 파일은 ${pdf.numPages}쪽)`);
    progress(0, pdf.numPages);

    // 찬양: 첫 쪽이 악보 한 장이면 모든 쪽을 잘라 새로 만든다
    if (kind === 'song' && pdf.numPages <= SHEET_MAX_PAGES) {
      const sources: SheetSource[] = [];
      let skipped = 0;
      try {
        for (let n = 1; n <= pdf.numPages; n++) {
          const page = await pdf.getPage(n);
          const drawn = await renderPage(page, SHEET_LONG, { background: 'white' });
          let pieces: Piece[] | null = null;
          try {
            pieces = readSheet(drawn.canvas, drawn.ctx, n > 1);
          } finally {
            if (!pieces) release(drawn.canvas);
          }
          if (pieces) sources.push({ canvas: drawn.canvas, pieces });
          else if (n === 1) break; // 첫 쪽이 악보가 아니면 쪽마다 한 장으로 옮긴다
          else skipped++; // 오선이 없는 쪽(표지·가사만 적은 쪽): 빼고, 올린 사람에게 알린다
        }
        if (sources.length > 0) {
          const slideCount = Math.ceil(sources.reduce((sum, s) => sum + s.pieces.length, 0) / 2);
          let done = 0;
          progress(0, slideCount);
          return { ...(await buildSheetSlides(sources, () => progress(++done, slideCount))), skipped };
        }
      } finally {
        for (const s of sources) release(s.canvas);
      }
    }

    const slides: NewSlide[] = [];
    const boxes: (InkBox | null)[] = [];
    for (let n = 1; n <= pdf.numPages; n++) {
      const page = await pdf.getPage(n);
      const { slide, box } = await pageSlide(lib, page, kind === 'song');
      slides.push(slide);
      if (slide.mode === 'ink') boxes.push(box);
      page.cleanup();
      progress(n, pdf.numPages);
    }
    return { slides, made: 'pages', box: unionBox(boxes) };
  } finally {
    void pdf.loadingTask.destroy();
  }
}

type Progress = (done: number, total: number) => void;

/** 올린 파일 하나를 화면 장들로 바꾼다. 읽지 못하는 파일은 ConvertError(사용자에게 보일 말). */
export async function convertFile(file: File, kind: DeckKind, onProgress: Progress = () => {}): Promise<Converted> {
  const type = uploadKind(file.name, file.type);
  if (type === 'powerpoint') throw new ConvertError('파워포인트 파일은 바로 읽지 못해요. 파워포인트에서 「PDF로 저장」한 파일을 올려 주세요');
  if (type === 'pdf') return convertPdf(file, kind, onProgress);
  if (type === 'image') return convertImage(file, kind, onProgress);
  throw new ConvertError('PDF나 그림(PNG·JPG) 파일을 올려 주세요');
}
