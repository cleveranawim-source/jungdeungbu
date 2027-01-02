import { useRef, type KeyboardEvent } from 'react';
import { Icon, type IconName } from '../ui/icons';
import { nod } from '../ui/motion';
import { useOnline } from './OfflineBar';
import s from './TabBar.module.css';

export interface TabItem<K extends string = string> {
  key: K;
  /** 짧은 이름(이번 주·소식·우리 반·안내·리조이스) */
  label: string;
  icon: IconName;
}

export interface TabBarProps<K extends string = string> {
  items: readonly TabItem<K>[];
  current: K;
  onChange(key: K): void;
  /** 화면 읽기용 이름. 기본 "메뉴" */
  label?: string;
  /** 고른 탭 아래의 다른 화면(지난 주보·말씀 등)에 있으면 true: 같은 탭을 다시 눌러 탭의 처음으로 간다. */
  reselect?: boolean;
}

/** 아래에 붙는 탭. 다섯 개 이하, 글자와 그림을 함께 보인다. 각 탭은 44px 이상. */
export function TabBar<K extends string>({ items, current, onChange, label = '메뉴', reselect = false }: TabBarProps<K>) {
  const online = useOnline();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  function choose(key: K, i: number) {
    onChange(key);
    // 고른 탭의 그림이 고개를 까딱한다(화면 전환 대신 손에 답하는 움직임)
    requestAnimationFrame(() => nod(refs.current[i]?.querySelector('svg') ?? null));
  }

  function onKeyDown(e: KeyboardEvent, i: number) {
    const last = items.length - 1;
    const next = e.key === 'ArrowRight' ? (i === last ? 0 : i + 1)
      : e.key === 'ArrowLeft' ? (i === 0 ? last : i - 1)
      : e.key === 'Home' ? 0
      : e.key === 'End' ? last
      : -1;
    if (next < 0) return;
    e.preventDefault();
    refs.current[next]?.focus();
    if (items[next].key !== current) choose(items[next].key, next);
  }

  return (
    <nav className={s.bar} data-offline={!online || undefined} aria-label={label}>
      <div className={s.list} role="tablist" aria-label={label}>
        {items.map((it, i) => {
          const selected = it.key === current;
          return (
            <button
              key={it.key}
              ref={(el) => { refs.current[i] = el; }}
              type="button"
              role="tab"
              className={s.tab}
              aria-selected={selected}
              tabIndex={selected ? 0 : -1}
              onClick={() => { if (!selected || reselect) choose(it.key, i); }}
              onKeyDown={(e) => onKeyDown(e, i)}
            >
              <span className={s.icon} aria-hidden="true"><Icon name={it.icon} size={23} stroke={selected ? 2.35 : 1.9} /></span>
              {it.label}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
