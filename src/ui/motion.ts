// 스크롤과 함께 나타나는 움직임. 화면 전환은 짧게 두고, 읽어 내려가는 동안의 작은 움직임을 여기서 맡는다.
// 움직임 줄이기를 켠 기기에서는 아무것도 하지 않는다(내용은 처음부터 다 보인다).
import { useEffect, type RefObject } from 'react';

export const reducedMotion = (): boolean =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** 이번 방문에서 이미 보여 준 움직임(숫자 세기·형광펜·머리 등장). 탭을 오가도 되풀이하지 않는다. */
const seen = new Set<string>();
export const hasSeen = (key: string) => seen.has(key);
export function firstTime(key: string): boolean {
  if (seen.has(key)) return false;
  seen.add(key);
  return true;
}

const ENTER = [{ transform: 'translateY(6px) rotate(-.35deg)', opacity: 0.96 }, { transform: 'none', opacity: 1 }];

function countUp(el: HTMLElement, to: number, stop: { frame: number }) {
  let start: number | undefined;
  const tick = (t: number) => {
    start ??= t;
    const p = Math.min(1, (t - start) / 530);
    el.textContent = String(Math.round(to * (1 - (1 - p) ** 3)));
    if (p < 1) stop.frame = requestAnimationFrame(tick);
  };
  stop.frame = requestAnimationFrame(tick);
}

/**
 * root 안의 표시된 요소가 화면에 들어올 때 한 번씩 움직인다.
 * - `data-row`: 아래에서 6px 올라오며 자리 잡는다(한 번에 여러 줄이면 차례로).
 * - `data-count="46"`: 0부터 세어 올라간다(방문마다 한 번).
 * - `data-draw="이름"`: `.draw` 를 붙여 CSS 가 형광펜·폭죽을 그리게 한다(방문마다 한 번, 그 뒤로는 `.drawn`).
 * deps 가 바뀌면(자료가 도착하거나 반을 바꾸면) 다시 살핀다.
 */
export function useReveal(root: RefObject<HTMLElement | null>, deps: readonly unknown[]): void {
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const draws = el.querySelectorAll<HTMLElement>('[data-draw]');
    if (reducedMotion() || typeof IntersectionObserver !== 'function') {
      draws.forEach((node) => node.classList.add('drawn'));
      return;
    }
    // 이번 방문에서 이미 그린 것은 그려진 채로 둔다
    draws.forEach((node) => { if (seen.has(`draw:${node.dataset.draw}`)) node.classList.add('drawn'); });
    const stop = { frame: 0 };
    let busy = performance.now();
    const observer = new IntersectionObserver((entries) => {
      let step = 0;
      for (const { target, isIntersecting } of entries) {
        if (!isIntersecting || !(target instanceof HTMLElement)) continue;
        observer.unobserve(target);
        const count = target.dataset.count;
        const draw = target.dataset.draw;
        if (count !== undefined) {
          const to = Number(count);
          if (Number.isFinite(to) && to > 0 && firstTime(`count:${target.dataset.countKey ?? ''}`)) {
            countUp(target, to, stop);
            busy = performance.now() + 530;
          }
        } else if (draw !== undefined) {
          if (!target.classList.contains('drawn') && firstTime(`draw:${draw}`)) {
            const now = performance.now();
            target.style.setProperty('--wait', `${Math.max(0, busy - now)}ms`);
            target.classList.add('draw');
            busy = Math.max(busy, now) + 445;
          }
        } else if (target.getBoundingClientRect().bottom > 0) {
          const parts = target instanceof HTMLTableRowElement ? Array.from(target.cells) : [target];
          for (const part of parts) {
            part.animate(ENTER, { duration: 240, delay: Math.min(step, 8) * 42, easing: 'ease-out', fill: 'backwards' });
          }
          step++;
        }
      }
    }, { threshold: 0.06, rootMargin: '0px 0px -120px 0px' });
    el.querySelectorAll('[data-row], [data-count], [data-draw]').forEach((node) => observer.observe(node));
    return () => {
      observer.disconnect();
      cancelAnimationFrame(stop.frame);
      // 세던 숫자는 끝값으로 맞춰 둔다
      el.querySelectorAll<HTMLElement>('[data-count]').forEach((node) => { node.textContent = node.dataset.count ?? ''; });
    };
  }, deps);
}

/** 고른 항목이 바뀔 때(반 바꾸기) 새 항목들이 차례로 자리 잡는다. */
export function settleItems(items: readonly Element[]): void {
  if (reducedMotion()) return;
  items.forEach((item, i) => {
    item.animate(
      [{ opacity: 0.94, transform: `translate(${i % 2 ? 8 : -8}px, 8px)` }, { opacity: 1, transform: 'none' }],
      { duration: 290, delay: Math.floor(i / 3) * 42, easing: 'cubic-bezier(.2,.8,.24,1)', fill: 'backwards' },
    );
  });
}

/** 도장 찍듯: 커졌다가 살짝 눌리며 자리 잡는다(출석 표시·보냄 확인). */
export function stamp(el: Element | null, delay = 0): void {
  if (!el || reducedMotion()) return;
  el.animate(
    [{ transform: 'scale(1.6) rotate(-14deg)', opacity: 0.4 }, { transform: 'scale(.86) rotate(-8deg)' }, { transform: 'scale(1) rotate(-8deg)' }],
    { duration: 270, delay, fill: 'backwards' },
  );
}

/** 탭을 고를 때 아이콘이 고개를 까딱한다. */
export function nod(el: Element | null): void {
  if (!el || reducedMotion()) return;
  el.animate([{ transform: 'rotate(-13deg)' }, { transform: 'rotate(7deg)' }, { transform: 'none' }], { duration: 300, easing: 'ease-out' });
}
