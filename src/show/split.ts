// 한 번 눌러 화면을 나눈다(docs/intent/presenter-screen.md): 예배 화면 창은 프로젝터에서 전체 화면이 되고,
// 노트북에는 발표자 화면 창이 뜬다. 크롬·엣지의 「창 관리」 기능을 쓴다. 다른 브라우저에서는 창만 열고 손으로 옮긴다.
import { DESK_WINDOW, deskFeatures, FULL_REQUEST, pickScreens, type ScreenBox } from '../lib/showLink';

export interface Screens { screens: readonly ScreenBox[]; currentScreen: ScreenBox }
type PlacingWindow = Window & { getScreenDetails?(): Promise<Screens> };
type OnScreen = FullscreenOptions & { screen?: ScreenBox };

/**
 * opened: 나누었다 / single: 화면이 하나로 잡혀 있다(확장이 아니다) /
 * again: 허락을 묻는 사이에 누른 손길이 식었다(한 번 더 누르면 된다) / blocked: 브라우저가 새 창을 막았다
 */
export type SplitResult = 'opened' | 'single' | 'again' | 'blocked';

const canPlace = () => typeof (window as PlacingWindow).getScreenDetails === 'function';

/** 이미 허락해 둔 컴퓨터에서만 화면 목록을 미리 읽어 둔다(여기서는 허락을 묻지 않는다) */
export async function knownScreens(): Promise<Screens | null> {
  if (!canPlace()) return null;
  try {
    const status = await navigator.permissions.query({ name: 'window-management' as PermissionName });
    if (status.state !== 'granted') return null;
    return await (window as PlacingWindow).getScreenDetails!();
  } catch {
    return null;
  }
}

/** 지금 전체 화면인가(F11 로 켠 것도 친다) */
export function isFull(): boolean {
  return document.fullscreenElement !== null || window.matchMedia('(display-mode: fullscreen)').matches;
}

/** 청중 화면을 전체 화면으로. 화면 목록을 알면 프로젝터 쪽으로 보낸다 */
export async function fullOnStage(known: Screens | null): Promise<void> {
  const picked = known ? pickScreens(known.screens, known.currentScreen) : null;
  const options: OnScreen | undefined = picked ? { screen: picked.stage } : undefined;
  await document.documentElement.requestFullscreen(options);
}

/** 「발표자 화면 열기」를 눌렀을 때. 브라우저가 허락하는 순서가 정해져 있다: 먼저 다른 화면에 전체 화면, 그다음 새 창 */
/** 자리를 잡지 않고 새 창으로만 연다: 화면이 하나일 때 미리 해 보거나, 창을 손으로 옮겨 쓸 때 */
export function openDeskPlain(url: string): SplitResult {
  return window.open(url, DESK_WINDOW, deskFeatures(null)) ? 'opened' : 'blocked';
}

export async function openDesk(url: string, cache: { current: Screens | null }): Promise<SplitResult> {
  const plain = () => openDeskPlain(url);
  if (!canPlace()) return plain();
  if ((window.screen as Screen & { isExtended?: boolean }).isExtended === false) return 'single';
  if (!cache.current) {
    try {
      cache.current = await (window as PlacingWindow).getScreenDetails!();
    } catch {
      // 창 관리를 허락하지 않았다: 자리는 잡아 주지 못하고 창만 연다. 묻는 사이에 손길이 식어 막혔으면 한 번 더 누르게 한다
      return plain() === 'opened' ? 'opened' : 'again';
    }
  }
  const picked = pickScreens(cache.current.screens, cache.current.currentScreen);
  if (!picked) return 'single';
  // 화면 정보는 살아 있는 값이다: 창이 프로젝터로 옮겨 가기 전에 노트북의 자리를 적어 둔다
  const features = deskFeatures({
    availLeft: picked.desk.availLeft, availTop: picked.desk.availTop, availWidth: picked.desk.availWidth, availHeight: picked.desk.availHeight,
  });
  try {
    await document.documentElement.requestFullscreen({ screen: picked.stage } as OnScreen);
  } catch {
    return 'again';
  }
  if (window.open(url, DESK_WINDOW, features)) return 'opened';
  void document.exitFullscreen().catch(() => {});
  return 'blocked';
}

/**
 * 발표자 화면에서 청중 화면 창에게: 전체 화면으로 펼쳐 달라. 누른 손길을 함께 넘겨야 브라우저가 허락한다.
 * 창을 연 쪽(청중 화면)을 모르면 false.
 */
export function askFull(): boolean {
  const stage = window.opener as Window | null;
  if (!stage || stage.closed) return false;
  const message = { t: FULL_REQUEST };
  try {
    stage.postMessage(message, { targetOrigin: window.location.origin, delegate: 'fullscreen' } as WindowPostMessageOptions);
  } catch {
    // 손길을 넘기는 기능이 없는 브라우저: 말만 보낸다(청중 화면이 못 펼쳤다고 알려 온다)
    try { stage.postMessage(message, window.location.origin); } catch { return false; }
  }
  return true;
}

/** 청중 화면 창에서: 발표자 화면이 보낸 「펼쳐 달라」를 듣는다 */
export function onFullRequest(run: () => void): () => void {
  const listen = (e: MessageEvent) => {
    if (e.origin !== window.location.origin) return;
    if (typeof e.data === 'object' && e.data !== null && (e.data as { t?: unknown }).t === FULL_REQUEST) run();
  };
  window.addEventListener('message', listen);
  return () => window.removeEventListener('message', listen);
}

const RESUME = 'jdb-show-resume';

/** 발표자 화면에서 「이 창에서 이어 하기」: 보던 장을 적어 두고 예배 화면으로 간다 */
export function saveResume(dateId: string, at: number): void {
  try { sessionStorage.setItem(RESUME, JSON.stringify({ dateId, at })); } catch { /* 저장소가 막혀 있으면 처음 장부터 */ }
}

/** 예배 화면을 열 때: 이어 할 장이 적혀 있으면 그 장부터 */
export function readResume(dateId: string): number {
  try {
    const saved: unknown = JSON.parse(sessionStorage.getItem(RESUME) ?? 'null');
    if (typeof saved !== 'object' || saved === null) return 0;
    const { dateId: d, at } = saved as { dateId?: unknown; at?: unknown };
    return d === dateId && typeof at === 'number' && Number.isInteger(at) && at >= 0 ? at : 0;
  } catch {
    return 0;
  }
}

export function clearResume(): void {
  try { sessionStorage.removeItem(RESUME); } catch { /* 위와 같음 */ }
}
