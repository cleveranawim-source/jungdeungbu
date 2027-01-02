// 해시 라우터. 누구나 보는 화면은 아래 탭 다섯 — `#/`(이번 주) · `#/news`(소식) · `#/class`(우리 반) · `#/guide`(안내) · `#/rejoice`(리조이스) —
// 과 그 안의 화면 `#/bulletin/{날짜}`(지난 주보) · `#/sermon/{날짜}`(말씀) · `#/sermon`(지난 말씀) · `#/guide/archive`(지난 주보 목록) · `#/rejoice/{날짜}`(지난 찬양),
// 그리고 `#/prayer`(이번 주 화면 위에 기도 제목 쓰기를 연다). 관리자는 `#/t/{tab?}/{sub?}`(sub = 관리 탭 안의 화면).
// 예전 개인 링크 `#/s/{토큰}/{tab?}/{sub?}` 는 같은 공통 화면으로 옮긴다 — 토큰은 주소에서 떼어 낸다.

import { isDateId } from '../lib/dates';

export type OpenTab = 'bulletin' | 'news' | 'class' | 'guide' | 'rejoice' | 'sermon' | 'prayer';

export const DEFAULT_TEACHER_TAB = 'bulletin';

export type Route =
  | { kind: 'open'; tab: OpenTab; sub?: string }
  | { kind: 'teacher'; tab: string; sub?: string };

const OPEN: Route = { kind: 'open', tab: 'bulletin' };

function openRoute(tab: string | undefined, sub: string | undefined): Route {
  if (tab === 'prayer' || tab === 'news' || tab === 'class') return { kind: 'open', tab };
  // 안내 안의 화면은 「지난 주보」 목록 하나뿐이다
  if (tab === 'guide') return sub === 'archive' ? { kind: 'open', tab, sub } : { kind: 'open', tab };
  if (tab === 'sermon' || tab === 'bulletin') return sub ? { kind: 'open', tab, sub } : { kind: 'open', tab };
  // 리조이스 안의 화면은 지난 찬양 한 주일(날짜)뿐이다
  if (tab === 'rejoice') return sub && isDateId(sub) ? { kind: 'open', tab, sub } : { kind: 'open', tab };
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

/** 공통 화면 주소(해시만). 이번 주는 `#/`. */
export function openHref(tab: OpenTab = 'bulletin', sub?: string): string {
  if (tab === 'bulletin' && !sub) return '#/';
  const nested = tab === 'bulletin' || tab === 'sermon' || tab === 'rejoice' || (tab === 'guide' && sub === 'archive');
  return sub && nested ? `#/${tab}/${sub}` : `#/${tab}`;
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
