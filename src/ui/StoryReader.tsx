import {
  useEffect, useEffectEvent, useId, useLayoutEffect, useRef, useState,
  type PointerEvent, type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { focusReturningLauncher, rememberReading, takeReadingPosition, type bulletinStoryRoute } from '../app/storyOrigin';
import { useToast } from '../app/Toast';
import { useReducedMotion } from './useReducedMotion';
import { InkArt } from './InkArt';
import { Icon } from './icons';
import { ThemeButton } from './ThemeButton';
import s from './StoryReader.module.css';

export interface StoryPage {
  key: string;
  title: string;
  content: ReactNode;
}

interface ReaderProps {
  date: string;
  pages: StoryPage[];
  label: string;
  embedded?: boolean;
  focusOnOpen?: boolean;
  showDraft?: boolean;
  route?: ReturnType<typeof bulletinStoryRoute>;
}

export function StoryReader({ date, pages, label, embedded, focusOnOpen, showDraft, route }: ReaderProps) {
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
    <StoryStage date={date} pages={pages} embedded={embedded} focusOnOpen={focusPreview.current} showDraft={showDraft}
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
      <span className={s.thumb}><InkArt scene="cover" /></span>
      <strong>주보 열기 <span aria-hidden="true">↗</span></strong>
    </button>
  );
}

function StoryStage({ date, pages, embedded, focusOnOpen, showDraft, close }: Omit<ReaderProps, 'label' | 'route'> & { close(): void }) {
  const resume = useRef<ReturnType<typeof takeReadingPosition>>(undefined);
  const [position, setPosition] = useState({ key: 'cover', preceding: [] as string[] });
  const [playing, setPlaying] = useState(false);
  const [more, setMore] = useState(false);
  const [reading, setReading] = useState(false);
  const [held, setHeld] = useState(false);
  const reduce = useReducedMotion();
  const { setStoryHost } = useToast();
  const dialog = useRef<HTMLDialogElement>(null);
  const stage = useRef<HTMLElement>(null);
  const article = useRef<HTMLElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const rail = useRef<HTMLDivElement>(null);
  const motion = useRef<Animation | null>(null);
  const [side, setSide] = useState(0);
  const gesture = useRef<{ x: number; y: number; at: number; id: number } | null>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const moveFocus = useRef(false);
  const heading = useId();
  const destination = useId();

  // 이미 지나온 자리에 늦게 도착한 장을 끼워 번호를 바꾸지 않는다. 되짚으면 새 장도 읽을 수 있다.
  const ordinal = pages.findIndex(p => p.key === position.key);
  const visible = pages.filter((p, i) => i >= ordinal || position.preceding.includes(p.key));
  const index = Math.max(0, visible.findIndex(p => p.key === position.key));
  const page = visible[index];
  const next = visible[index + 1];
  const neighbor = side ? visible[index + side] : undefined;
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

  // 렌더 중에는 위치를 소모하지 않는다. 대화상자가 실제로 열렸을 때 한 번만 꺼낸다.
  useLayoutEffect(() => {
    if (embedded) return;
    const saved = takeReadingPosition(date);
    if (!saved) return;
    const i = pages.findIndex(p => p.key === saved.key);
    if (i < 0) return;
    resume.current = saved;
    setPosition({ key: saved.key, preceding: pages.slice(0, i).map(p => p.key) });
  }, [date, embedded, pages]);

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
    if (!playing || held || reduce || more || reading) return;
    const timer = window.setTimeout(advance, 6500);
    return () => window.clearTimeout(timer);
  }, [playing, held, reduce, page.key, more, reading]);
  useLayoutEffect(() => {
    const saved = resume.current?.key === page.key ? resume.current : undefined;
    scroller.current?.scrollTo(0, saved?.top ?? 0);
    if (saved) {
      resume.current = undefined;
      article.current?.querySelector('a')?.focus({ preventScroll: true });
    }
    const track = rail.current!;
    const stopMotion = () => {
      motion.current?.cancel();
      motion.current = null;
      track.style.transform = '';
    };
    stopMotion();
    gesture.current = null;
    setHeld(false);
    setSide(0);
    if (moveFocus.current) article.current?.focus({ preventScroll: true });
    moveFocus.current = false;
    return stopMotion;
  }, [page.key, reduce]);

  useLayoutEffect(() => {
    const el = scroller.current!;
    const measure = () => setMore(el.scrollHeight - el.scrollTop - el.clientHeight > 2);
    measure();
    // 접은 내용과 링크에 머무는 동안은 끝에 닿아도 읽는 시간을 보장한다.
    const checkReading = () => setReading(!!el.querySelector('a:focus, [aria-expanded="true"]'));
    checkReading();
    const expanded = new MutationObserver(checkReading);
    expanded.observe(el, { attributes: true, attributeFilter: ['aria-expanded'], childList: true, subtree: true });
    el.addEventListener('focusin', checkReading);
    el.addEventListener('focusout', checkReading);
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    observer.observe(article.current!);
    el.addEventListener('scroll', measure);
    return () => {
      observer.disconnect();
      expanded.disconnect();
      el.removeEventListener('focusin', checkReading);
      el.removeEventListener('focusout', checkReading);
      el.removeEventListener('scroll', measure);
    };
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

  // 옆 장은 손을 대고 있을 때만 함께 그린다. 스크롤·선택과 링크는 브라우저에 맡긴다.
  function drag(event: PointerEvent<HTMLDivElement>) {
    const start = gesture.current;
    if (!start || start.id !== event.pointerId || event.pointerType === 'mouse' || reduce) return;
    const dx = event.clientX - start.x;
    const direction = dx < 0 ? 1 : -1;
    const width = event.currentTarget.clientWidth;
    if (Math.abs(dx) < 6 && !rail.current!.style.transform) return;
    const offset = visible[index + direction] ? Math.min(Math.abs(dx), width) : 0;
    setSide(offset ? direction : 0);
    rail.current!.style.transform = `translateX(${-direction * offset}px)`;
  }

  function settle(direction: number) {
    gesture.current = null;
    const track = rail.current!;
    const finish = () => {
      // 장을 넘기면 새 본문이 커밋될 때까지 끝 프레임을 유지한다.
      // 위의 useLayoutEffect가 그때 애니메이션과 끌기 위치를 함께 정리한다.
      if (direction) return turn(direction);
      motion.current?.cancel();
      motion.current = null;
      track.style.transform = '';
      setHeld(false);
      setSide(0);
    };
    if (!track.style.transform || reduce) return finish();
    motion.current = track.animate([
      { transform: track.style.transform },
      { transform: `translateX(${-direction * 100}%)` },
    ], { duration: 180, easing: 'ease-out', fill: 'forwards' });
    motion.current.onfinish = finish;
  }

  function release(event: PointerEvent<HTMLDivElement>) {
    const start = gesture.current;
    if (!start || start.id !== event.pointerId) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    let change = 0;
    if (event.pointerType !== 'mouse' && Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      change = dx < 0 ? 1 : -1;
    } else if (Math.abs(dx) < 10 && Math.abs(dy) < 10 && performance.now() - start.at < 330 &&
      window.getSelection()?.isCollapsed !== false) {
      const box = event.currentTarget.getBoundingClientRect();
      const fraction = (event.clientX - box.left) / box.width;
      if (fraction < 0.28 || fraction > 0.72) change = fraction > 0.72 ? 1 : -1;
    }
    settle(visible[index + change] ? change : 0);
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
            {index + 1} / {visible.length}
            <span aria-hidden="true">
              {page.key === 'cover' ? <>표지<span className={s.swipeHint}> · 옆으로 넘겨요</span></> : page.title}
            </span>
            <span className="sr-only">장 · {page.title}</span>
          </span>
          {!embedded && <ThemeButton />}
          {!reduce && (
            <button type="button" aria-label={playing ? '자동 넘김 멈춤' : '자동 넘김 재생'}
              aria-pressed={playing} onClick={() => setPlaying(!playing)}>
              <Icon name={playing ? 'pause' : 'play'} />
            </button>
          )}
          <button ref={closeButton} type="button" aria-label={embedded ? '미리보기 접기' : '주보 닫기'} onClick={close}>
            {embedded ? '접기' : <Icon name="close" />}
          </button>
        </div>
      </header>
      <div className={s.window}
        onPointerDown={(e) => {
          if (motion.current || !e.isPrimary || e.button !== 0 ||
            (e.target as Element).closest('a,button,summary,input,select,textarea')) return;
          gesture.current = { x: e.clientX, y: e.clientY, at: performance.now(), id: e.pointerId };
          if (e.pointerType !== 'mouse') e.currentTarget.setPointerCapture(e.pointerId);
          setHeld(true);
        }}
        onPointerMove={drag} onPointerUp={release}
        onPointerCancel={e => { if (gesture.current?.id === e.pointerId) settle(0); }}
        onPointerLeave={e => { if (e.pointerType === 'mouse' && gesture.current) settle(0); }}>
        <div className={s.rail} ref={rail}>
          <div ref={scroller} className={s.scroll}>
            <article ref={article} key={page.key} className={s.sheet} data-page={page.key}
              aria-labelledby={heading} tabIndex={-1}
              onClick={e => {
                if (embedded || e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
                if ((e.target as Element).closest('a[href*="/sermon/"]')) {
                  rememberReading(date, page.key, scroller.current!.scrollTop);
                }
              }}>
              <Heading id={heading} className={s.title}>{page.title}</Heading>
              {page.content}
            </article>
          </div>
          {neighbor && (
            <div className={s.adjacent} inert aria-hidden="true" style={{ left: side * 100 + '%' }}>
              <div className={s.sheet} data-page={neighbor.key}>
                <div className={s.title}>{neighbor.title}</div>
                {neighbor.content}
              </div>
            </div>
          )}
        </div>
      </div>
      {showDraft && <p className={s.draft}>임시저장 · 학생에게는 아직 보이지 않아요</p>}
      <footer className={s.foot}>
        <button type="button" disabled={!index} onClick={() => turn(-1)} aria-label="이전 장">
          <Icon name="arrowLeft" /> 이전
        </button>
        {more && <span className={s.more}>아래로 ↓</span>}
        {next ? (
          <button type="button" onClick={() => turn(1)} aria-label="다음 장" aria-describedby={destination}>
            <span id={destination}>{next.title}</span> <Icon name="arrowRight" />
          </button>
        ) : (
          <button type="button" onClick={close}>다 읽었어요 <Icon name="check" /></button>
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
