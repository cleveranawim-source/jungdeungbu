// 직선 x + slope * y = boundary를 따라 자르고, 접힌 쪽을 그 직선에 대칭시킨다.
export function paperFold(w: number, h: number, amount: number) {
  const slope = 0.54;
  const boundary = (w + h * slope) * (1 - amount);
  const corners = [[0, 0], [w, 0], [w, h], [0, h]];
  const distance = ([x, y]: number[]) => x + slope * y - boundary;
  function polygon(front: boolean) {
    const points: number[][] = [];
    corners.forEach((start, i) => {
      const end = corners[(i + 1) % 4];
      const a = distance(start), b = distance(end);
      if (front ? a <= 0 : a >= 0) points.push(start);
      if (a * b < 0) points.push(start.map((v, j) => v + (end[j] - v) * a / (a - b)));
    });
    return 'polygon(' + points.map(([x, y]) => {
      const delta = front ? 0 : 2 * distance([x, y]) / (1 + slope ** 2);
      return `${x - delta}px ${y - slope * delta}px`;
    }).join(',') + ')';
  }
  return { face: polygon(true), flap: polygon(false) };
}

const rest = .09;

/** 포인터 중에는 두 면만 다시 그린다. 짧게 민 다음 생기는 click은 링크를 열지 않는다. */
export function bindFold(root: HTMLAnchorElement, face: HTMLElement, flap: HTMLElement, reduce: boolean) {
  const events = new AbortController();
  const options = { signal: events.signal };
  let frame = 0, amount = rest, dragged = false;
  let drag: { id: number; x: number; y: number } | undefined;
  function paint(value: number) {
    amount = value;
    const polygon = paperFold(root.clientWidth, root.clientHeight, value);
    face.style.clipPath = polygon.face;
    flap.style.clipPath = polygon.flap;
    flap.style.setProperty('--fold', (1 - value) * 100 + '%');
  }
  function settle(open: boolean) {
    const target = open ? .94 : rest;
    cancelAnimationFrame(frame);
    const start = amount;
    const now = performance.now();
    function tick() {
      const t = reduce ? 1 : Math.min(1, (performance.now() - now) / 220);
      paint(target + (start - target) * (1 - t) ** 3);
      if (t < 1) frame = requestAnimationFrame(tick);
      else if (open) root.click();
    }
    tick();
  }
  const resize = new ResizeObserver(() => paint(amount));
  resize.observe(root);
  paint(rest);
  root.addEventListener('click', event => {
    if (dragged && event.detail) {
      event.preventDefault();
      event.stopPropagation();
    }
  }, options);
  root.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    cancelAnimationFrame(frame);
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
    dragged = false;
    root.setPointerCapture(e.pointerId);
  }, options);
  root.addEventListener('pointermove', e => {
    if (drag?.id !== e.pointerId) return;
    const dx = drag.x - e.clientX, dy = drag.y - e.clientY;
    // 손끝이 조금 흔들린 탭은 링크의 기본 클릭에 맡긴다.
    const threshold = e.pointerType === 'touch' ? 12 : 6;
    if (Math.hypot(dx, dy) > threshold) dragged = true;
    if (dragged && !reduce) paint(Math.max(.04, Math.min(.92, rest + (dx + dy * .32) / root.clientWidth)));
  }, options);
  root.addEventListener('pointerup', e => {
    if (drag?.id !== e.pointerId) return;
    const dx = drag.x - e.clientX, dy = drag.y - e.clientY;
    drag = undefined;
    if (dragged) settle(dx > 12 && dx + dy * .32 > root.clientWidth * .24);
  }, options);
  function cancel(e: PointerEvent) {
    if (e.pointerId !== drag?.id) return;
    drag = undefined;
    settle(false);
  }
  root.addEventListener('pointercancel', cancel, options);
  root.addEventListener('lostpointercapture', cancel, options);
  return () => {
    events.abort();
    resize.disconnect();
    cancelAnimationFrame(frame);
  };
}
