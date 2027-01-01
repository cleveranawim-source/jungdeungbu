// 손에 답하기: 누르는 동안 단추·링크에 .pressed 를 붙인다(base.css 가 살짝 눌렀다 튀어 오르게 그린다).
// :active 는 손가락을 떼자마자 풀려 짧게 누르면 보이지 않는다. 그래서 pointerdown 에 붙이고 놓을 때 뗀다.
let installed = false;

export function installPress(): void {
  if (installed || typeof document === 'undefined') return;
  installed = true;
  let pressed: Element | null = null;
  const release = () => {
    pressed?.classList.remove('pressed');
    pressed = null;
  };
  document.addEventListener('pointerdown', (event) => {
    release();
    if (!event.isPrimary || event.button !== 0) return;
    const target = event.target instanceof Element ? event.target.closest('button, a[href], summary, label[data-press]') : null;
    if (!target || (target instanceof HTMLButtonElement && target.disabled)) return;
    pressed = target;
    target.classList.add('pressed');
  }, { passive: true });
  for (const type of ['pointerup', 'pointercancel', 'blur', 'scroll'] as const) {
    window.addEventListener(type, release, { passive: true });
  }
}
