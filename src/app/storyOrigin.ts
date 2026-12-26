import type { MouseEvent } from 'react';
import { parseHash } from './router';
import { isDateId } from '../lib/dates';

type StoryOrigin = { from: string; to: string; launcher?: boolean };
let origin: StoryOrigin | undefined;
let returning: StoryOrigin | undefined;

// 설교 상세를 바로 다녀올 때만 쓴다. 주소·본문이나 학생 정보는 복사하지 않는다.
let spot: { date: string; key: string; top: number } | undefined;
let restored: typeof spot;
export function rememberReading(date: string, key: string, top: number) {
  spot = { date, key, top };
}

/** 'read'도 주일이 바뀌면 다른 문서다. 일치하지 않는 위치도 다음 열기에 남겨 두지 않는다. */
export function takeReadingPosition(date: string) {
  const saved = restored;
  restored = undefined;
  return saved?.date === date ? saved : undefined;
}

/** 한 번의 이동에만 복귀 정보를 쓴다. 자료가 늦게 와도 다른 화면의 초점은 건드리지 않는다. */
export function storyRouteChanged(from: string, to: string) {
  returning = undefined;
  restored = undefined;
  if (spot) {
    const a = parseHash(from);
    const b = parseHash(to);
    if (a.kind === 'student' && b.kind === 'student' && a.token === b.token) {
      if (a.tab === 'bulletin' && b.tab === 'sermon' && b.sub === spot.date) return;
      if (a.tab === 'sermon' && a.sub === spot.date && b.tab === 'bulletin' && (b.sub === 'read' || b.sub === spot.date)) {
        restored = spot;
        spot = undefined;
        return;
      }
    }
    spot = undefined;
  }
  if (origin?.from === from && origin.to === to) return;
  if (origin?.to === from && origin.from === to) returning = origin;
  origin = undefined;
}

export function rememberStoryOrigin(event: MouseEvent<HTMLAnchorElement>) {
  if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  origin = { from: location.hash, to: event.currentTarget.hash };
}

export function focusReturningStoryLink(link: HTMLAnchorElement | null) {
  if (!link || !returning || returning.launcher || location.hash !== returning.from || link.hash !== returning.to) return;
  returning = undefined;
  link.focus();
}

export function focusReturningLauncher(button: HTMLButtonElement | null) {
  if (!button || !returning?.launcher || location.hash !== returning.from) return;
  returning = undefined;
  button.focus();
}

export function bulletinStoryRoute(base: string, sub?: string) {
  return {
    open: (sub === 'read' || (sub !== undefined && isDateId(sub))) &&
      location.hash.replace(/\/+$/, '') === base + '/' + sub,
    launch() {
      const to = base + '/read';
      origin = { from: location.hash, to, launcher: true };
      location.hash = to;
    },
    close() {
      if (origin?.to === location.hash) {
        history.back();
      } else {
        // 바로 받은 날짜·읽기 주소에는 이전 앱 화면이 없을 수 있다.
        origin = { from: base, to: location.hash, launcher: true };
        location.replace(base);
      }
    },
  };
}
