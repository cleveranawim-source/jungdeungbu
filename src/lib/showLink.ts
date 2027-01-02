/**
 * 발표자 화면과 청중 화면을 잇는 계산(docs/intent/presenter-screen.md).
 * 같은 컴퓨터의 창 둘이다: 예배 화면 창은 프로젝터에서 청중 화면이 되고, 새로 뜨는 창이 노트북의 발표자 화면이다.
 * 두 창은 같은 브라우저 안에서만 말을 주고받는다(서버를 거치지 않는다).
 */

/** 브라우저가 알려 주는 화면 하나(Window Management API 의 ScreenDetailed 에서 쓰는 것만) */
export interface ScreenBox {
  left: number; top: number; width: number; height: number;
  availLeft: number; availTop: number; availWidth: number; availHeight: number;
  /** 노트북에 붙은 화면이면 true, 바깥에 꽂은 화면이면 false. 알려 주지 않는 기기도 있다 */
  isInternal?: boolean;
}

const sameScreen = (a: ScreenBox, b: ScreenBox) =>
  a === b || (a.left === b.left && a.top === b.top && a.width === b.width && a.height === b.height);

/**
 * 어느 화면에 청중 화면(stage)을, 어느 화면에 발표자 화면(desk)을 띄울지.
 * 노트북과 프로젝터면 창이 지금 어디에 있든 프로젝터가 청중 화면이다. 안팎을 알 수 없으면 지금 보는 화면이 발표자 화면이다.
 */
export function pickScreens<T extends ScreenBox>(screens: readonly T[], current: ScreenBox): { stage: T; desk: T } | null {
  const here = screens.find((s) => sameScreen(s, current));
  const others = screens.filter((s) => s !== here);
  if (!here || others.length === 0) return null;
  const inside = others.find((s) => s.isInternal === true);
  if (here.isInternal === false && inside) return { stage: here, desk: inside };
  return { stage: others.find((s) => s.isInternal === false) ?? others[0], desk: here };
}

/** 발표자 화면 창을 여는 자리(window.open 의 세 번째 값). 화면을 모르면 보통 크기의 창 */
export function deskFeatures(box: Pick<ScreenBox, 'availLeft' | 'availTop' | 'availWidth' | 'availHeight'> | null): string {
  if (!box) return 'popup,width=1180,height=760';
  return `popup,left=${box.availLeft},top=${box.availTop},width=${box.availWidth},height=${box.availHeight}`;
}

export type LinkRole = 'stage' | 'desk';

/** 두 창이 주고받는 말 */
export type LinkMessage =
  /** 청중 화면이 2초마다, 그리고 발표자 화면이 물을 때: 살아 있다, 지금 이 장이다 */
  | { t: 'ping'; from: 'stage'; at: number; dim: boolean; full: boolean; auto: boolean; w: number; h: number }
  /** 발표자 화면이 핑에 답한다 */
  | { t: 'pong'; from: 'desk' }
  /** 발표자 화면도 2초마다 두드린다: 청중 화면이 받는 즉시 핑으로 답한다(가려진 창은 브라우저가 타이머를 늦춘다) */
  | { t: 'poke'; from: 'desk' }
  /** 창이 열렸다: 상대가 지금 장을 알려 준다 */
  | { t: 'hello'; from: LinkRole }
  /** 어느 쪽에서든 넘겼다 */
  | { t: 'at'; from: LinkRole; at: number; dim: boolean }
  /** 창을 닫는다 */
  | { t: 'bye'; from: LinkRole }
  /** 발표자 화면에서 끝내기를 골랐다 */
  | { t: 'leave'; from: 'desk' }
  /** 청중 화면이 전체 화면으로 펼치지 못했다(브라우저가 막았다) */
  | { t: 'nofull'; from: 'stage' };

const isAt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0;

/** 받은 말이 우리 것이 맞는지 본다. 모양이 다르면 버린다 */
export function readMessage(data: unknown): LinkMessage | null {
  if (typeof data !== 'object' || data === null) return null;
  const m = data as Record<string, unknown>;
  const from = m.from;
  if (from !== 'stage' && from !== 'desk') return null;
  switch (m.t) {
    case 'ping':
      return from === 'stage' && isAt(m.at) && typeof m.dim === 'boolean' && typeof m.full === 'boolean' && typeof m.auto === 'boolean'
        && typeof m.w === 'number' && typeof m.h === 'number'
        ? { t: 'ping', from, at: m.at, dim: m.dim, full: m.full, auto: m.auto, w: m.w, h: m.h } : null;
    case 'at':
      return isAt(m.at) && typeof m.dim === 'boolean' ? { t: 'at', from, at: m.at, dim: m.dim } : null;
    case 'pong': return from === 'desk' ? { t: 'pong', from } : null;
    case 'poke': return from === 'desk' ? { t: 'poke', from } : null;
    case 'leave': return from === 'desk' ? { t: 'leave', from } : null;
    case 'nofull': return from === 'stage' ? { t: 'nofull', from } : null;
    case 'hello': return { t: 'hello', from };
    case 'bye': return { t: 'bye', from };
    default: return null;
  }
}

/** 청중 화면이 살아 있다고 알리는 간격 */
export const PING_EVERY = 2000;
/** 이만큼 소식이 없으면 상대 창이 닫힌 것으로 본다 */
export const GONE_AFTER = 6000;

export function isGone(lastSeen: number | null, now: number): boolean {
  return lastSeen === null || now - lastSeen > GONE_AFTER;
}

/** 발표자 화면의 「지금 장」 비율: 청중 화면 창의 비율을 따른다. 모르면 16:9 */
export function stageRatio(w: number | undefined, h: number | undefined): number {
  if (!w || !h || w <= 0 || h <= 0) return 16 / 9;
  return Math.min(2.4, Math.max(1, w / h));
}

/** 두 창이 말을 주고받는 통로의 이름(주일마다 따로) */
export const linkChannel = (dateId: string) => `jdb-show-${dateId}`;
/** 발표자 화면 창의 이름: 다시 눌러도 창이 하나만 뜬다 */
export const DESK_WINDOW = 'jdb-show-desk';
/** 청중 화면을 전체 화면으로 펼쳐 달라는 말(창에서 창으로 바로 보낸다: 누른 손길을 함께 넘겨야 브라우저가 허락한다) */
export const FULL_REQUEST = 'jdb-show-full';
