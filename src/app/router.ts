// 해시 라우터. 누구나 보는 화면은 `#/`(이번 주 주보) · `#/bulletin/{날짜}` · `#/sermon` · `#/sermon/{날짜}` · `#/prayer`,
// 관리자는 `#/t/{tab?}/{sub?}`(sub = 관리 탭 안의 화면).
// 예전 개인 링크 `#/s/{토큰}/{tab?}/{sub?}` 는 같은 공통 화면으로 옮긴다 — 토큰은 주소에서 떼어 낸다.

export type OpenTab = 'bulletin' | 'sermon' | 'prayer';

export const DEFAULT_TEACHER_TAB = 'bulletin';

export type Route =
  | { kind: 'open'; tab: OpenTab; sub?: string }
  | { kind: 'teacher'; tab: string; sub?: string };

const OPEN: Route = { kind: 'open', tab: 'bulletin' };

function openRoute(tab: string | undefined, sub: string | undefined): Route {
  if (tab === 'prayer') return { kind: 'open', tab };
  if (tab === 'sermon' || tab === 'bulletin') return sub ? { kind: 'open', tab, sub } : { kind: 'open', tab };
  return OPEN;
}

export function parseHash(hash: string): Route {
  const [head, a, b, c] = hash.replace(/^#/, '').split('/').filter(Boolean);
  // 예전 개인 링크: 토큰 자리(a)는 버리고 탭(b)과 날짜(c)만 본다. 홈·나는 주보로.
  if (head === 's') return openRoute(b, c === 'read' ? undefined : c);
  if (head === 't') {
    const tab = a ?? DEFAULT_TEACHER_TAB;
    return b ? { kind: 'teacher', tab, sub: b } : { kind: 'teacher', tab };
  }
  return openRoute(head, a);
}

/** 공통 화면 주소(해시만). 이번 주 주보는 `#/`. */
export function openHref(tab: OpenTab = 'bulletin', sub?: string): string {
  if (tab === 'bulletin' && !sub) return '#/';
  return sub && tab !== 'prayer' ? `#/${tab}/${sub}` : `#/${tab}`;
}

/** 주소가 가리키는 화면의 바른 주소. 예전 개인 링크나 모르는 주소를 고쳐 쓸 때 쓴다. */
export function canonicalHash(route: Route): string {
  return route.kind === 'open' ? openHref(route.tab, route.sub) : teacherHref(route.tab === DEFAULT_TEACHER_TAB && !route.sub ? undefined : route.tab, route.sub);
}

/** 관리자 주소(해시만). sub 는 tab 이 있을 때만 붙는다(`#/t/admin/roster`). */
export function teacherHref(tab?: string, sub?: string): string {
  if (!tab) return '#/t';
  return sub ? `#/t/${tab}/${sub}` : `#/t/${tab}`;
}
