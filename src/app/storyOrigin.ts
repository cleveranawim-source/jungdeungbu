import type { MouseEvent } from 'react';

// 링크로 다른 화면에 다녀온 뒤 초점을 그 링크로 돌려 준다(관리 › 주보의 「게시된 주보 보기」).
// 주소·본문이나 학생 정보는 기억하지 않는다.
type Origin = { from: string; to: string };
let origin: Origin | undefined;
let returning: Origin | undefined;

/** 한 번의 이동에만 복귀 정보를 쓴다. 자료가 늦게 와도 다른 화면의 초점은 건드리지 않는다. */
export function storyRouteChanged(from: string, to: string) {
  returning = undefined;
  if (origin?.from === from && origin.to === to) return;
  if (origin?.to === from && origin.from === to) returning = origin;
  origin = undefined;
}

export function rememberStoryOrigin(event: MouseEvent<HTMLAnchorElement>) {
  if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  origin = { from: location.hash, to: event.currentTarget.hash };
}

export function focusReturningStoryLink(link: HTMLAnchorElement | null) {
  if (!link || !returning || location.hash !== returning.from || link.hash !== returning.to) return;
  returning = undefined;
  link.focus();
}
