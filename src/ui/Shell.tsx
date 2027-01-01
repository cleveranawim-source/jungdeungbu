import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { reducedMotion } from './motion';
import { ThemeButton } from './ThemeButton';
import s from './Shell.module.css';

export interface ShellProps {
  /** 화면 맨 위의 그림 머리(<Mast />) */
  mast: ReactNode;
  /** 읽어 내려가 머리가 화면 밖으로 나가면 위에 붙는 한 줄: 지금 화면 이름과 날짜, 또는 돌아가는 길 */
  compact: ReactNode;
  /** 아래 탭(<TabBar />) */
  tabBar?: ReactNode;
  /** 탭 위에 떠 있는 단추(기도 제목) */
  ask?: ReactNode;
  /** PC에서 종이 폭: true = 작성 화면처럼 넓게(목차·본문·미리보기), 'article' = 명단·설정처럼 조금 넓게 */
  wide?: boolean | 'article';
  /** 화면이 바뀌면 달라지는 값. 바뀔 때 본문이 짧게(0.2초) 자리 잡는다 */
  view: string;
  /** 종이 안의 모든 누름을 먼저 본다(머리·접힌 줄·본문의 링크를 누를 때 높이를 기억하는 데 쓴다) */
  onClickCapture?(event: MouseEvent): void;
  children: ReactNode;
}

/**
 * 종이 한 장: 그림 머리 → 본문, 아래에 탭과 기도 단추가 붙는다.
 * 화면 전환은 짧고 단순하게(5px, 0.2초). 그림이 화면을 덮거나 날아다니지 않는다.
 */
export function Shell({ mast, compact, tabBar, ask, wide, view, onClickCapture, children }: ShellProps) {
  const head = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const screen = useRef<HTMLDivElement>(null);
  const shown = useRef(view);
  const [folded, setFolded] = useState(false);

  // 머리가 접힌 줄 아래로 다 지나가면 접힌 머리줄을 보인다.
  useLayoutEffect(() => {
    const box = head.current;
    if (!box) return;
    const measure = () => {
      const rect = box.getBoundingClientRect();
      setFolded(rect.bottom <= 76);
      if (!reducedMotion() && rect.height > 0 && rect.bottom > 0) {
        box.style.setProperty('--fold', String(Math.min(1, Math.max(0, -rect.top / rect.height))));
      }
    };
    measure();
    window.addEventListener('scroll', measure, { passive: true });
    window.addEventListener('resize', measure);
    return () => {
      window.removeEventListener('scroll', measure);
      window.removeEventListener('resize', measure);
    };
  }, [view]);

  // 화면이 바뀌면 본문이 짧게 자리 잡는다. 화면을 새로 만들지 않고 움직임만 다시 튼다:
  // 쓰던 것(고른 주일·반, 작성 중인 글)은 화면을 오가도 그대로 남아야 한다.
  useLayoutEffect(() => {
    if (shown.current === view) return;
    shown.current = view;
    const el = screen.current;
    if (!el || reducedMotion()) return;
    el.style.animation = 'none';
    void el.offsetWidth;
    el.style.animation = '';
  }, [view]);

  // 접힌 머리줄은 머리에 있는 것(화면 이름·돌아가는 길·화면 단추)을 한 번 더 보여 주는 줄이다.
  // 같은 것이 두 번 읽히지 않게 읽기·탭 순서에서는 빼고, 눈으로 보고 손가락으로 누르는 데만 쓴다.
  // 키보드로는 머리의 같은 단추에 닿는다(초점이 가면 브라우저가 머리를 다시 보여 준다).
  // 숨긴 줄 안으로 초점이 들어가지 않게, 이 줄의 화면 단추는 눌러도 초점을 받지 않는다(ThemeButton quiet).
  useLayoutEffect(() => {
    for (const el of bar.current?.querySelectorAll<HTMLElement>('a[href], button') ?? []) el.tabIndex = -1;
  });

  // 기도 단추가 떠 있는 화면에서는 알림이 그 위로 올라오게 한다
  useEffect(() => {
    if (!ask) return;
    const root = document.documentElement;
    root.dataset.ask = '';
    return () => { delete root.dataset.ask; };
  }, [ask]);

  return (
    <div className={[s.paper, wide === true && s.wide, wide === 'article' && s.mid, !tabBar && !ask && s.bare].filter(Boolean).join(' ')}
      onClickCapture={onClickCapture}>
      <div ref={bar} className={s.compact} hidden={!folded} aria-hidden="true" data-compact>
        <div className={s.compactText}>{compact}</div>
        <ThemeButton className={s.compactMode} quiet />
      </div>
      <div ref={screen} className={s.screen} data-view={view}>
        <div ref={head}>{mast}</div>
        <main className={s.main}>{children}</main>
      </div>
      {(tabBar || ask) && (
        <div className={s.dock}>
          {ask}
          {tabBar}
        </div>
      )}
    </div>
  );
}
