import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type PointerEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { OfflineBar } from '../app/OfflineBar';
import { Atlas } from './Atlas';
import s from './StoryReader.module.css';

export interface StoryPage {
  key: string;
  title: string;
  content: ReactNode;
}
const reducedQuery = '(prefers-reduced-motion: reduce)';
const reduced = () => matchMedia(reducedQuery).matches;
function subscribeMotion(notify: () => void) {
  const media = matchMedia(reducedQuery);
  media.addEventListener('change', notify);
  return () => media.removeEventListener('change', notify);
}

export function StoryReader({
  pages,
  label,
  embedded = false,
  initialOpen = false,
  onExit,
}: {
  pages: StoryPage[];
  label: string;
  embedded?: boolean;
  initialOpen?: boolean;
  onExit?: () => boolean;
}) {
  const [open, setOpen] = useState(initialOpen || embedded);
  const [current, setCurrent] = useState('cover');
  const [playing, setPlaying] = useState(false);
  const [held, setHeld] = useState(false);
  const reduce = useSyncExternalStore(subscribeMotion, reduced);
  const dialog = useRef<HTMLDialogElement>(null);
  const launcher = useRef<HTMLButtonElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const gesture = useRef<{ x: number; y: number; at: number; id: number } | null>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const heading = useId();
  const index = Math.max(
    0,
    pages.findIndex((p) => p.key === current),
  );
  const page = pages[index];
  const next = pages[index + 1]?.key;

  useLayoutEffect(() => {
    const el = dialog.current;
    if (!open || !el || embedded) return;
    el.showModal();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeButton.current?.focus({ preventScroll: true });
    return () => {
      el.close();
      document.body.style.overflow = overflow;
    };
  }, [open, embedded]);
  useEffect(() => {
    if (reduce) setPlaying(false);
    if (!open || !playing || held || reduce) return;
    const timer = window.setTimeout(() => {
      if (next) setCurrent(next);
      else setPlaying(false);
    }, 6500);
    return () => window.clearTimeout(timer);
  }, [open, playing, held, reduce, next, current]);
  useLayoutEffect(() => {
    scroller.current?.scrollTo(0, 0);
  }, [page.key]);

  function turn(change: number) {
    const target = pages[index + change];
    if (target) setCurrent(target.key);
    setPlaying(false);
  }
  function close() {
    setOpen(false);
    setPlaying(false);
    setHeld(false);
    setCurrent('cover');
    if (initialOpen && onExit?.()) return;
    requestAnimationFrame(() => launcher.current?.focus());
  }
  function release(event: PointerEvent<HTMLElement>) {
    const start = gesture.current;
    gesture.current = null;
    setHeld(false);
    if (!start || start.id !== event.pointerId) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(dy) * 1.4) turn(dx < 0 ? 1 : -1);
    else if (Math.abs(dx) < 10 && Math.abs(dy) < 10 && performance.now() - start.at < 330) {
      const box = event.currentTarget.getBoundingClientRect();
      const fraction = (event.clientX - box.left) / box.width;
      if (fraction < 0.28 || fraction > 0.72) turn(fraction > 0.72 ? 1 : -1);
    }
  }
  const stage = (
    <section
      aria-label="주보 스토리"
      data-story={page.key}
      className={s.stage}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
          e.preventDefault();
          turn(e.key === 'ArrowRight' ? 1 : -1);
        }
        if (embedded && e.key === 'Escape') {
          e.preventDefault();
          close();
        }
      }}
    >
      <header className={s.tools}>
        <div className={s.progress} aria-hidden="true">
          {pages.map((p, i) => (
            <i key={p.key} data-read={i <= index} />
          ))}
        </div>
        <div className={s.bar}>
          <span aria-live="polite" aria-atomic="true">
            {index + 1} / {pages.length}
            <span className="sr-only">장 · {page.title}</span>
          </span>
          {!reduce && (
            <button
              type="button"
              aria-label={playing ? '자동 넘김 멈춤' : '자동 넘김 재생'}
              aria-pressed={playing}
              onClick={() => setPlaying(!playing)}
            >
              {playing ? 'Ⅱ' : '▷'}
            </button>
          )}
          <button ref={closeButton} type="button" aria-label="주보 닫기" onClick={close}>
            ×
          </button>
        </div>
      </header>
      <div
        ref={scroller}
        className={s.scroll}
        onPointerDown={(e) => {
          if (
            !e.isPrimary ||
            e.button !== 0 ||
            (e.target as Element).closest('a,button,summary,input,select,textarea')
          )
            return;
          gesture.current = { x: e.clientX, y: e.clientY, at: performance.now(), id: e.pointerId };
          e.currentTarget.setPointerCapture(e.pointerId);
          setHeld(true);
        }}
        onPointerUp={release}
        onPointerCancel={() => {
          gesture.current = null;
          setHeld(false);
        }}
      >
        <article key={page.key} className={s.sheet} aria-labelledby={heading} tabIndex={-1}>
          {embedded ? (
            <h2 id={heading} className={s.title}>
              {page.title}
            </h2>
          ) : (
            <h1 id={heading} className={s.title}>
              {page.title}
            </h1>
          )}
          {page.content}
        </article>
      </div>
      <footer className={s.foot}>
        <button type="button" disabled={!index} onClick={() => turn(-1)} aria-label="이전 장">
          ← 이전
        </button>
        {next ? (
          <button type="button" onClick={() => turn(1)} aria-label="다음 장">
            다음 →
          </button>
        ) : (
          <button type="button" onClick={close}>
            다 읽었어요 ✓
          </button>
        )}
      </footer>
      {!embedded && <OfflineBar />}
    </section>
  );
  return (
    <>
      {(!open || !embedded) && (
        <button
          ref={launcher}
          type="button"
          className={s.launch}
          aria-label={label + ' 열기'}
          onClick={() => setOpen(true)}
        >
          <span className={s.issueDate}>{label}</span>
          <span className={s.thumb}>
            <Atlas scene="entry" panoramic />
          </span>
          <strong>주보 열기 <span aria-hidden="true">↗</span></strong>
        </button>
      )}
      {open &&
        (embedded ? (
          <div className={s.frame}>{stage}</div>
        ) : (
          createPortal(
            <dialog
              data-atlas-dialog
              ref={dialog}
              aria-label="주보 읽기"
              className={s.dialog}
              onCancel={(e) => {
                e.preventDefault();
                close();
              }}
            >
              {stage}
            </dialog>,
            document.body,
          )
        ))}
    </>
  );
}
