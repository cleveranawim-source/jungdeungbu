import {
  useEffect, useEffectEvent, useId, useLayoutEffect, useRef, useState,
  type PointerEvent, type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { focusReturningLauncher, type bulletinStoryRoute } from '../app/storyOrigin';
import { useToast } from '../app/Toast';
import { useReducedMotion } from './useReducedMotion';
import { Atlas } from './Atlas';
import s from './StoryReader.module.css';

export interface StoryPage {
  key: string;
  title: string;
  content: ReactNode;
}

interface ReaderProps {
  pages: StoryPage[];
  label: string;
  embedded?: boolean;
  focusOnOpen?: boolean;
  showDraft?: boolean;
  route?: ReturnType<typeof bulletinStoryRoute>;
}

export function StoryReader({ pages, label, embedded, focusOnOpen, showDraft, route }: ReaderProps) {
  const [previewOpen, setPreviewOpen] = useState(true);
  const focusPreview = useRef(focusOnOpen);
  const launcher = useRef<HTMLButtonElement>(null);
  const open = embedded ? previewOpen : route?.open;
  useLayoutEffect(() => {
    if (!open) {
      if (embedded) launcher.current?.focus();
      else focusReturningLauncher(launcher.current);
    }
  }, [open, embedded]);

  if (open) return (
    <StoryStage pages={pages} embedded={embedded} focusOnOpen={focusPreview.current} showDraft={showDraft}
      close={() => embedded ? setPreviewOpen(false) : route?.close()} />
  );
  return (
    <button ref={launcher} type="button" className={s.launch} aria-label={label + ' 열기'}
      onClick={() => {
        if (embedded) {
          focusPreview.current = true;
          setPreviewOpen(true);
        } else route?.launch();
      }}>
      <span className={s.issueDate}>{label}</span>
      <span className={s.thumb}><Atlas scene="entry" panoramic /></span>
      <strong>주보 열기 <span aria-hidden="true">↗</span></strong>
    </button>
  );
}

function StoryStage({ pages, embedded, focusOnOpen, showDraft, close }: Omit<ReaderProps, 'label' | 'route'> & { close(): void }) {
  const [position, setPosition] = useState({ key: 'cover', preceding: [] as string[] });
  const [playing, setPlaying] = useState(false);
  const [held, setHeld] = useState(false);
  const reduce = useReducedMotion();
  const { setStoryHost } = useToast();
  const dialog = useRef<HTMLDialogElement>(null);
  const stage = useRef<HTMLElement>(null);
  const article = useRef<HTMLElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const gesture = useRef<{ x: number; y: number; at: number; id: number } | null>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const moveFocus = useRef(false);
  const heading = useId();

  // 이미 지나온 자리에 늦게 도착한 장을 끼워 번호를 바꾸지 않는다. 되짚으면 새 장도 읽을 수 있다.
  const ordinal = pages.findIndex(p => p.key === position.key);
  const visible = pages.filter((p, i) => i >= ordinal || position.preceding.includes(p.key));
  const index = Math.max(0, visible.findIndex(p => p.key === position.key));
  const page = visible[index];
  const next = visible[index + 1];
  if (ordinal < 0) setPosition({ key: 'cover', preceding: [] });

  useLayoutEffect(() => {
    if (embedded) {
      if (focusOnOpen) closeButton.current?.focus();
      return;
    }
    const el = dialog.current!;
    el.showModal();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeButton.current?.focus({ preventScroll: true });
    // 전체 화면 주보와 알림은 body의 별도 대화상자에 있다.
    const background = document.getElementById('root')!;
    const previousInert = background.inert;
    const previousHidden = background.ariaHidden;
    background.inert = true;
    background.ariaHidden = 'true';
    return () => {
      background.inert = previousInert;
      background.ariaHidden = previousHidden;
      el.close();
      document.body.style.overflow = overflow;
    };
  }, [embedded, focusOnOpen]);

  function go(target: StoryPage) {
    const before = visible.slice(0, visible.indexOf(target)).map(p => p.key);
    setPosition({ key: target.key, preceding: before });
  }
  function turn(change: number) {
    const target = visible[index + change];
    if (target) {
      moveFocus.current = true;
      go(target);
    }
    setPlaying(false);
  }
  const advance = useEffectEvent(() => {
    if (next) go(next);
    else setPlaying(false);
  });
  useEffect(() => {
    if (reduce) setPlaying(false);
    if (!playing || held || reduce) return;
    const timer = window.setTimeout(advance, 6500);
    return () => window.clearTimeout(timer);
  }, [playing, held, reduce, page.key]);
  useLayoutEffect(() => {
    scroller.current?.scrollTo(0, 0);
    if (moveFocus.current) article.current?.focus({ preventScroll: true });
    moveFocus.current = false;
  }, [page.key]);

  const handleKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.defaultPrevented || event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return;
    if (embedded && !stage.current?.contains(event.target as Node)) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      turn(event.key === 'ArrowRight' ? 1 : -1);
    }
  });
  useEffect(() => {
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, []);

  function cancelGesture() {
    gesture.current = null;
    setHeld(false);
  }
  function release(event: PointerEvent<HTMLElement>) {
    const start = gesture.current;
    if (!start || start.id !== event.pointerId) return;
    cancelGesture();
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (event.pointerType !== 'mouse' && Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      turn(dx < 0 ? 1 : -1);
    } else if (Math.abs(dx) < 10 && Math.abs(dy) < 10 && performance.now() - start.at < 330) {
      if (event.pointerType === 'mouse' && window.getSelection()?.isCollapsed === false) return;
      const box = event.currentTarget.getBoundingClientRect();
      const fraction = (event.clientX - box.left) / box.width;
      if (fraction < 0.28 || fraction > 0.72) turn(fraction > 0.72 ? 1 : -1);
    }
  }

  const Heading = embedded ? 'h2' : 'h1';
  const view = (
    <section ref={stage} aria-label="주보 스토리" data-story={page.key} className={s.stage}>
      <header className={s.tools}>
        <div className={s.progress} aria-hidden="true">
          {visible.map((p, i) => <i key={p.key} data-read={i <= index} />)}
        </div>
        <div className={s.bar}>
          <span aria-live="polite" aria-atomic="true">
            {index + 1} / {visible.length}<span className="sr-only">장 · {page.title}</span>
          </span>
          {!reduce && (
            <button type="button" aria-label={playing ? '자동 넘김 멈춤' : '자동 넘김 재생'}
              aria-pressed={playing} onClick={() => setPlaying(!playing)}>
              {playing ? 'Ⅱ' : '▷'}
            </button>
          )}
          <button ref={closeButton} type="button" aria-label="주보 닫기" onClick={close}>×</button>
        </div>
      </header>
      <div ref={scroller} className={s.scroll}
        onPointerDown={(e) => {
          if (!e.isPrimary || e.button !== 0 ||
            (e.target as Element).closest('a,button,summary,input,select,textarea')) return;
          gesture.current = { x: e.clientX, y: e.clientY, at: performance.now(), id: e.pointerId };
          if (e.pointerType !== 'mouse') e.currentTarget.setPointerCapture(e.pointerId);
          setHeld(true);
        }}
        onPointerUp={release} onPointerCancel={cancelGesture}
        onPointerLeave={e => { if (e.pointerType === 'mouse') cancelGesture(); }}>
        <article ref={article} key={page.key} className={s.sheet} aria-labelledby={heading} tabIndex={-1}>
          <Heading id={heading} className={s.title}>{page.title}</Heading>
          {page.content}
        </article>
      </div>
      {showDraft && <p className={s.draft}>임시저장 · 학생에게는 아직 보이지 않아요</p>}
      <footer className={s.foot}>
        <button type="button" disabled={!index} onClick={() => turn(-1)} aria-label="이전 장">
          <span aria-hidden="true">←</span> 이전
        </button>
        {next ? (
          <button type="button" onClick={() => turn(1)} aria-label="다음 장">
            다음 <span aria-hidden="true">→</span>
          </button>
        ) : (
          <button type="button" onClick={close}>다 읽었어요 <span aria-hidden="true">✓</span></button>
        )}
      </footer>
      {!embedded && <div ref={setStoryHost} className={s.notifications} />}
    </section>
  );
  return embedded ? <div className={s.frame}>{view}</div> : createPortal(
    <dialog ref={dialog} aria-label="주보 읽기" className={s.dialog}
      onCancel={e => { e.preventDefault(); close(); }}>
      {view}
    </dialog>, document.body,
  );
}
