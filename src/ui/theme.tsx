import { createContext, useContext, useEffect, useLayoutEffect, useState, type ReactNode } from 'react';

type Theme = 'light' | 'dark';
const KEY = 'jd-theme';

export function readTheme(): Theme {
  try {
    return localStorage.getItem(KEY) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export function saveTheme(theme: Theme): void {
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    // 저장이 막혀도 이 탭에서는 선택을 유지한다.
  }
}

export function nextTheme(theme: Theme): Theme {
  return theme === 'light' ? 'dark' : 'light';
}

const ThemeContext = createContext<{ theme: Theme; toggle: () => Theme } | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState(readTheme);

  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = theme;
    // 첫 그림을 위해 index.html에서 칠한 바탕을 걷고 CSS의 색 토큰을 쓴다.
    root.style.removeProperty('background-color');
    document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]')!.content = theme;
    // 주소 줄 색은 화면 맨 위의 그림 머리 색(밤에도 밝다)
    document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!.content =
      getComputedStyle(root).getPropertyValue('--cover-bg').trim();
  }, [theme]);

  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key === KEY || event.key === null) setTheme(readTheme());
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);

  function toggle() {
    const next = nextTheme(theme);
    setTheme(next);
    saveTheme(next);
    return next;
  }
  return <ThemeContext.Provider value={{ theme, toggle }}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const state = useContext(ThemeContext);
  if (!state) throw new Error('useTheme은 ThemeProvider 안에서만 쓸 수 있습니다');
  return state;
}
