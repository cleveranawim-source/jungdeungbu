import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { useReducedMotion } from './useReducedMotion';

/**
 * 옆으로 넘기는 면(주보 네 면). 넘기는 일은 브라우저의 가로 스크롤과 scroll-snap 이 하고,
 * 여기서는 지금 어느 면인지 읽고, 그 면의 높이에 종이 높이를 맞추고, 단추로 넘기는 일만 한다.
 * enabled 가 false 면(편집기 미리보기처럼 네 면을 아래로 이어 보일 때) 아무것도 하지 않는다.
 */
export function useFacePager({
  count,
  enabled,
  initial = 0,
  onChange,
}: {
  count: number;
  enabled: boolean;
  /** 처음 펼칠 면(뒤로 돌아왔을 때 읽던 면) */
  initial?: number;
  onChange?(index: number): void;
}): {
  pager: RefObject<HTMLDivElement | null>;
  index: number;
  height: number | undefined;
  /** focus: 면 안의 단추로 넘길 때 — 넘긴 뒤 새 면의 제목([data-face-title])으로 초점을 옮긴다 */
  go(index: number, focus?: boolean): void;
} {
  const pager = useRef<HTMLDivElement>(null);
  const start = Math.min(count - 1, Math.max(0, initial));
  const [index, setIndex] = useState(start);
  const [height, setHeight] = useState<number>();
  const reduced = useReducedMotion();
  const current = useRef(start);
  // 폭이 바뀐 뒤 이 시각까지는 스크롤을 「넘김」으로 읽지 않는다
  const settleUntil = useRef(0);
  // 면 안의 단추로 넘기면 그 단추가 든 면이 inert 가 되어 초점을 잃는다: 넘긴 뒤 초점을 둘 면
  const focusFace = useRef<number | null>(null);
  const notify = useRef(onChange);
  useEffect(() => {
    notify.current = onChange;
  }, [onChange]);

  // 읽던 면으로 바로 연다(움직임 없이).
  useLayoutEffect(() => {
    const el = pager.current;
    if (el && enabled && start > 0) el.scrollLeft = start * el.clientWidth;
    // 처음 한 번만: 그 뒤에는 넘기는 대로 따라간다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled]);

  useEffect(() => {
    const el = pager.current;
    if (!el || !enabled) return;
    let frame = 0;
    const read = () => {
      frame = 0;
      const width = el.clientWidth;
      if (!width) return;
      // 폭이 바뀌어서 생긴 움직임(화면 회전·창 크기·세로 스크롤 막대)은 넘긴 것이 아니다: 읽던 면에 다시 맞춘다.
      // 폭이 바뀐 직후 잠깐은 브라우저가 스스로 자리를 다시 잡으며 스크롤 이벤트를 더 보내므로 그동안도 같다.
      if (realign()) return;
      if (performance.now() < settleUntil.current) {
        const left = current.current * width;
        if (Math.abs(el.scrollLeft - left) > 1) el.scrollLeft = left;
        return;
      }
      const next = Math.min(count - 1, Math.max(0, Math.round(el.scrollLeft / width)));
      if (next === current.current) return;
      current.current = next;
      setIndex(next);
      notify.current?.(next);
      // 긴 면을 내려 읽다가 넘기면 새 면의 머리부터 읽게 종이 위로 올린다.
      const sheet = el.parentElement;
      if (sheet && sheet.getBoundingClientRect().top < 0) sheet.scrollIntoView({ block: 'start' });
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(read);
    };
    // 종이를 ResizeObserver 로 보지 않는 까닭: 면 높이를 재는 관찰이 종이 높이를 바꾸므로,
    // 종이까지 관찰하면 브라우저가 "돌려주지 못한 알림" 오류를 낸다. 창 크기와 스크롤 때 폭을 견준다.
    let known = el.clientWidth;
    function realign(): boolean {
      const width = el!.clientWidth;
      if (width === known) return false;
      known = width;
      settleUntil.current = performance.now() + 250;
      el!.scrollLeft = current.current * width;
      return true;
    }
    el.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', realign);
    return () => {
      el.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', realign);
      cancelAnimationFrame(frame);
    };
  }, [count, enabled]);

  // 종이 높이 = 지금 면의 높이. 옆 면이 더 길어도 아래에 빈 종이가 남지 않게.
  useLayoutEffect(() => {
    const el = pager.current;
    const face = el?.children[index] as HTMLElement | undefined;
    if (!el || !face || !enabled) return;
    const measure = () => setHeight(face.offsetHeight);
    const watch = new ResizeObserver(measure);
    watch.observe(face);
    measure();
    return () => watch.disconnect();
  }, [index, enabled]);

  // 새 면이 그려진 뒤(inert 가 풀린 뒤) 그 면의 제목으로 초점을 옮긴다. 자리는 넘김이 맞추므로 스크롤하지 않는다.
  useEffect(() => {
    if (focusFace.current !== index) return;
    focusFace.current = null;
    pager.current?.children[index]?.querySelector<HTMLElement>('[data-face-title]')?.focus({ preventScroll: true });
  }, [index]);

  const go = useCallback(
    (next: number, focus = false) => {
      const el = pager.current;
      if (!el) return;
      const target = Math.min(count - 1, Math.max(0, next));
      focusFace.current = focus && target !== current.current ? target : null;
      settleUntil.current = 0; // 단추로 넘기는 것은 언제나 넘김이다
      el.scrollTo({ left: target * el.clientWidth, behavior: reduced ? 'auto' : 'smooth' });
    },
    [count, reduced],
  );

  return { pager, index, height: enabled ? height : undefined, go };
}
