import { useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '../ui/Button';
import s from './PrintBulletin.module.css';

export function usePrintScale(preview: RefObject<HTMLDivElement | null>, sheetClass: string, loaded = true) {
  useLayoutEffect(() => {
    const root = preview.current;
    if (!root || !loaded) return;
    const resize = () => {
      const sheet = root.querySelector<HTMLElement>('.' + sheetClass);
      if (sheet && root.clientWidth) {
        root.style.setProperty('--print-scale', String(root.clientWidth / parseFloat(getComputedStyle(sheet).width)));
      }
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(root);
    return () => observer.disconnect();
  }, [preview, sheetClass, loaded]);
}

export function PrintLayer({ onClose, children }: { onClose(): void; children: ReactNode }) {
  const layer = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const app = document.getElementById('root')!;
    const previous = document.activeElement;
    app.inert = true;
    layer.current?.focus();
    return () => {
      app.inert = false;
      if (previous instanceof HTMLElement) previous.focus({ preventScroll: true });
    };
  }, []);

  return createPortal(
    <div ref={layer} className={s.layer} role="dialog" aria-label="인쇄 준비" aria-modal="true" tabIndex={-1}
      onKeyDown={(e) => { if (e.key === 'Escape' && !e.nativeEvent.isComposing) onClose(); }}>
      <div className={s.layerPage}>
        <header className={s.layerHead}>
          <h1>인쇄 준비</h1>
          <Button variant="secondary" size="sm" onClick={onClose}>닫기</Button>
        </header>
        <main className={s.work}>
          {children}
        </main>
      </div>
    </div>,
    document.body,
  );
}
