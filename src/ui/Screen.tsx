import {
  createContext, useCallback, useContext, useRef, useSyncExternalStore,
  type ComponentPropsWithoutRef, type ReactNode, type RefCallback,
} from 'react';
import { ThemeButton } from './ThemeButton';
import s from './Screen.module.css';

const wideMenu = () => matchMedia('(min-width: 900px)');
function subscribeMenu(callback: () => void) {
  const query = wideMenu();
  query.addEventListener('change', callback);
  return () => query.removeEventListener('change', callback);
}
const menuAtTop = () => wideMenu().matches;

// 본문과 메뉴 중 버튼이 올 쪽에만 같은 ref를 건넨다. 스토리의 버튼은 별개다.
const ThemeSlot = createContext<RefCallback<HTMLButtonElement> | null>(null);

export function ScreenThemeButton(props: ComponentPropsWithoutRef<typeof ThemeButton>) {
  const ref = useContext(ThemeSlot);
  return ref && <ThemeButton {...props} ref={ref} />;
}

export interface ScreenProps {
  /** 화면 제목(h1, 프리텐다드). 한 화면에 하나. */
  title?: ReactNode;
  /** 제목 아래 한 줄(날짜·반 이름 등) */
  sub?: ReactNode;
  /** 제목 오른쪽 작은 버튼들(로그아웃 등). size="sm" 버튼을 쓴다. */
  actions?: ReactNode;
  /** 하단 탭 바(<TabBar />). 넣으면 내용이 탭 바 뒤로 숨지 않게 아래 여백이 늘어난다. */
  tabBar?: ReactNode;
  /** 홈·주보처럼 읽기 면과 보조 소식을 나란히 놓는 화면만 넓혀요. */
  layout?: 'default' | 'reading' | 'admin';
  landscape?: boolean;
  headerArt?: ReactNode;
  children?: ReactNode;
}

/** 기본 640px, 읽기 화면은 넓을 때 1080px. 안전 영역과 탭 바 여백을 마련해요. */
export function Screen({ title, sub, actions, tabBar, layout = 'default', landscape, headerArt, children }: ScreenProps) {
  const wide = useSyncExternalStore(subscribeMenu, menuAtTop);
  const restoreFocus = useRef(false);
  const themeRef = useCallback<RefCallback<HTMLButtonElement>>((button) => {
    if (!button) return;
    if (restoreFocus.current) button.focus();
    // 이전 버튼이 DOM에서 빠지기 직전에만 초점을 확인한다.
    return () => { restoreFocus.current = document.activeElement === button; };
  }, []);

  // 같은 키의 메뉴와 본문을 재배치해 너비가 바뀌어도 입력 상태와 현재 탭 초점을 보존한다.
  const menu = <ThemeSlot key="menu" value={wide ? themeRef : null}>{tabBar}</ThemeSlot>;
  const content = (
    <div className={[s.screen, landscape && s.landscape, layout === 'reading' && s.reading, layout === 'admin' && s.admin, tabBar && s.withTabBar].filter(Boolean).join(' ')}>
      {(title || actions) && (
        <header className={s.head}>
          {headerArt && <div className={s.headArt}>{headerArt}</div>}
          <div className={s.titles}>
            {title && <h1>{title}</h1>}
            {sub && <p className={s.sub}>{sub}</p>}
          </div>
          {actions && <div className={s.actions}>{actions}</div>}
          <ScreenThemeButton />
        </header>
      )}
      <main className={s.main}>{children}</main>
    </div>
  );
  const screen = <ThemeSlot key="screen" value={wide && tabBar ? null : themeRef}>{content}</ThemeSlot>;
  return wide ? [menu, screen] : [screen, menu];
}
