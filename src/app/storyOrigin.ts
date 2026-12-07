import type { MouseEvent } from 'react';

type StoryOrigin = { from: string; to: string };
let origin: StoryOrigin | undefined;
let returning: StoryOrigin | undefined;

/** 일반 링크로 들어왔을 때만 브라우저의 바로 앞 기록과 누른 링크를 기억해요. */
export function rememberStoryOrigin(event: MouseEvent<HTMLAnchorElement>) {
  if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  origin = { from: location.hash, to: event.currentTarget.hash };
  returning = undefined;
}

export function returnToStoryOrigin(): boolean {
  const target = origin;
  origin = undefined;
  if (!target || location.hash !== target.to) return false;
  returning = target;
  history.back();
  return true;
}

/** 자료를 다시 불러온 뒤에도 링크가 실제로 생긴 시점에 초점을 돌려요. */
export function focusReturningStoryLink(link: HTMLAnchorElement | null) {
  if (!link || !returning || location.hash !== returning.from || link.hash !== returning.to) return;
  returning = undefined;
  link.focus();
}
