import { createContext, useCallback, useContext, useEffect, useMemo, useRef, type ReactNode } from 'react';

/**
 * 화면 안 이동(탭 바·"관리 메뉴")을 잠깐 붙잡는 장치. 편집 화면이 저장 안 한 내용이 있을 때 막는 함수를 걸어 두면,
 * 앱 안 메뉴로 나가려 할 때 그 함수가 이동 대신 불린다(편집 화면이 그 자리에서 물어보고, 괜찮다면 go()).
 * 복구본을 기기에 남기지 않는 양식은 브라우저 이동도 함께 보호한다.
 */
export type LeaveBlocker = (go: () => void) => void;

interface Api {
  set(b: LeaveBlocker | null): void;
  /** 막혀 있으면 막는 함수를 부르고 true. 아니면 false(부른 쪽이 그냥 이동) */
  intercept(go: () => void): boolean;
}

let historyGuard: ((destination: string) => boolean) | undefined;
export function interceptHistory(destination: string) {
  return historyGuard?.(destination) ?? false;
}

const Ctx = createContext<Api | null>(null);

export function LeaveGuardProvider({ children }: { children: ReactNode }) {
  const blocker = useRef<LeaveBlocker | null>(null);
  const api = useMemo<Api>(() => ({
    set(b) { blocker.current = b; },
    intercept(go) {
      if (!blocker.current) return false;
      blocker.current(go);
      return true;
    },
  }), []);
  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}

/** blocker 가 있는 동안(저장 안 한 내용이 있는 동안) 앱 안 이동을 붙잡는다. */
export function useLeaveGuard(blocker: LeaveBlocker | null, guardHistory = false): void {
  const api = useContext(Ctx);
  useEffect(() => {
    if (!api || !blocker) return;
    let approved = false;
    const ask = (go: () => void) => blocker(() => { approved = true; go(); });
    api.set(ask);
    if (!guardHistory) return () => api.set(null);

    const here = location.href;
    const index = () => window.navigation?.currentEntry?.index;
    const start = index();
    function onHashChange(destination: string) {
      if (approved) return false;
      // 라우터가 편집 화면을 내리기 전에 원래 항목으로 돌아간다. 승인하면 같은 이동을 다시 한다.
      if (destination === here) return true;
      const current = index();
      const delta = start != null && current != null ? current - start : 0;
      if (delta) {
        history.go(-delta);
        ask(() => history.go(delta));
      } else {
        // 방문 순서를 제공하지 않는 브라우저에는 주소만 돌려놓고 입력은 메모리에 둔다.
        history.pushState(null, '', here);
        ask(() => history.back());
      }
      return true;
    }
    // 전화·메일 앱을 여는 기본 동작도 일부 브라우저에서는 beforeunload를 보낸다.
    // 이 클릭에만 예외를 두고 다음 탐색과 새로고침은 계속 보호한다.
    let openingApp = false;
    let reset: number | undefined;
    function onClick(event: MouseEvent) {
      const link = event.target instanceof Element ? event.target.closest('a') : null;
      openingApp = !event.defaultPrevented && (link?.protocol === 'tel:' || link?.protocol === 'mailto:');
      window.clearTimeout(reset);
      if (openingApp) reset = window.setTimeout(() => { openingApp = false; }, 0);
    }
    function warn(event: BeforeUnloadEvent) {
      if (!approved && !openingApp) event.preventDefault();
      openingApp = false;
    }
    historyGuard = onHashChange;
    window.addEventListener('click', onClick);
    window.addEventListener('beforeunload', warn);
    return () => {
      api.set(null);
      historyGuard = undefined;
      window.clearTimeout(reset);
      window.removeEventListener('click', onClick);
      window.removeEventListener('beforeunload', warn);
    };
  }, [api, blocker, guardHistory]);
}

/** 다른 상위 탭으로 이동이 확정된 경우만 새 화면 위로 간다. 뒤로 가기의 위치 복원은 브라우저에 맡긴다. */
export function useTabNavigate(): (href: string) => void {
  const api = useContext(Ctx);
  return useCallback((href: string) => {
    const go = () => {
      history.replaceState({ ...history.state, tabScrollY: window.scrollY }, '');
      location.hash = href;
      window.scrollTo({ top: 0, behavior: 'instant' });
    };
    if (!api?.intercept(go)) go();
  }, [api]);
}

/**
 * 화면 안의 앱 링크(머리와 접힌 머리줄의 돌아가는 길 포함)를 누를 때: 지금 높이와 누른 링크를 이 주소의 기록에 남긴다.
 * 뒤로 돌아오면 자료가 다시 도착한 뒤 App 이 그 높이와 초점으로 맞춘다(브라우저 복원은 빈 화면에서 실패한다).
 * Shell 의 onClickCapture 에 건다.
 */
/** 이 주소로 가는 링크들(화면 읽기에서 숨긴 것은 빼고), 문서 순서대로. */
export function linksTo(href: string): HTMLAnchorElement[] {
  return Array.from(document.querySelectorAll<HTMLAnchorElement>('a[href]'))
    // 읽기에서 숨긴 접힌 머리줄의 링크, 잠깐 지나가는 화면(로그인 확인 중)의 링크는 뺀다
    .filter((a) => a.getAttribute('href') === href && !a.closest('[aria-hidden="true"]') && !a.hasAttribute('data-passing'));
}

export function rememberScrollOnLink(event: { target: EventTarget | null; button: number; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean; altKey: boolean }) {
  if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  const link = (event.target as Element | null)?.closest?.<HTMLAnchorElement>('a[href^="#/"]');
  // 새 창으로 여는 링크와 같은 화면 안에서만 움직이는 링크(구역 이동)는 이 화면을 떠나지 않는다
  if (!link || link.target === '_blank' || link.hash === location.hash) return;
  // 돌아왔을 때 초점도 이 링크로 되돌린다(키보드·화면 읽기 프로그램이 처음부터 다시 훑지 않게).
  // 같은 곳으로 가는 링크가 여럿이면 몇 번째였는지도 적는다. 접힌 머리줄의 링크(읽기에서 숨김)로는 돌려주지 않는다.
  const href = link.getAttribute('href') ?? '';
  const nth = linksTo(href).indexOf(link);
  history.replaceState({
    ...history.state, tabScrollY: window.scrollY, ...(nth >= 0 ? { tabFocus: href, tabFocusNth: nth } : {}),
  }, '');
  // 새 화면은 맨 위에서 시작한다(해시 이동은 높이를 그대로 둔다). 이 링크의 목적지로 갔을 때만, 잠깐만 기다린다.
  const top = () => { if (location.hash === link.hash) window.scrollTo({ top: 0, behavior: 'instant' }); };
  window.addEventListener('hashchange', top, { once: true });
  window.setTimeout(() => window.removeEventListener('hashchange', top), 500);
}

/** <a href> 의 onClick 에: 붙잡혀 있으면 기본 이동을 막고 편집 화면에 묻는다. */
export function useGuardedLinkClick(): (e: { preventDefault(): void; currentTarget: HTMLAnchorElement }) => void {
  const api = useContext(Ctx);
  return useCallback((e) => {
    const href = e.currentTarget.getAttribute('href');
    if (!api || href === null) return;
    if (api.intercept(() => { location.hash = href; })) e.preventDefault();
  }, [api]);
}
