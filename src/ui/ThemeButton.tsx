import { useRef, useState, type Ref } from 'react';
import { useTheme } from './theme';
import { useReducedMotion } from './useReducedMotion';
import s from './ThemeButton.module.css';

/** 그림은 누른 뒤의 화면을 가리킨다. 하늘색 표지 위에서는 밤에도 먹색 선을 쓴다. */
export function ThemeButton({ onArt = false, className, ref }: {
  onArt?: boolean;
  className?: string;
  ref?: Ref<HTMLButtonElement>;
}) {
  const { theme, toggle } = useTheme();
  const [announcement, setAnnouncement] = useState('');
  const reduce = useReducedMotion();
  const icon = useRef<SVGSVGElement>(null);
  const dark = theme === 'dark';
  const action = dark ? '밝은 화면으로 바꾸기' : '어두운 화면으로 바꾸기';

  const button = (
    <button
      ref={ref}
      type="button"
      className={[s.button, onArt && s.onArt, className].filter(Boolean).join(' ')}
      aria-label={action + (dark ? '. 지금은 어두운 화면이에요.' : '. 지금은 밝은 화면이에요.')}
      onBlur={() => setAnnouncement('')}
      onClick={event => {
        event.currentTarget.focus({ preventScroll: true });
        const next = toggle();
        setAnnouncement(next === 'dark' ? '어두운 화면으로 바뀌었어요' : '밝은 화면으로 바뀌었어요');
        if (!reduce) {
          icon.current?.animate(
            [{ transform: 'translateY(3px) rotate(-22deg)' }, { transform: 'none' }],
            { duration: 150, easing: 'cubic-bezier(.16, 1, .3, 1)' },
          );
        }
      }}
    >
      <svg ref={icon} aria-hidden="true" width="30" height="30" viewBox="0 0 28 28"
        fill="none" stroke="currentColor" strokeWidth="1.95" strokeLinecap="round" strokeLinejoin="round">
        {dark ? (
          <>
            <path fill="var(--marker)" d="M13.4 7.9c3.8-.5 7 2.4 6.9 6.1-.1 3.9-2.9 6.4-6.6 6.2-3.5-.1-6-2.7-6-6.1C7.7 10.9 10 8.4 13.4 7.9Z" />
            <path d="m13.7 1.6.1 3.1M21 7.2l2.1-2.4m.3 9 3-.3m-5.7 7.2 2.4 2.1m-9.3.5.1 3.2M7.3 20.6l-2.2 2.5m-.6-9.2-3 .2m5.6-7L4.8 4.9" />
            <path stroke="var(--pen)" strokeWidth=".95" d="m9.6 15.1 1.9-2.8m-.9 4.8 1.5-2.2m.2 3.3 1-1.2" />
          </>
        ) : (
          <>
            <path fill="var(--sky)" d="M12.9 3.5C8.2 4 4.1 8.1 3.8 13.7c-.4 6.6 5.1 11.2 11.3 10.8 5.2-.3 9-4 9.7-8.8-3.5 1.6-8 1.1-10.7-1.9-2.6-2.8-3-6.7-1.2-10.3Z" />
            <path fill="var(--white)" stroke="none" d="M10.6 6C9 9.6 10.3 14.3 13.2 16.5c2.6 2 6.1 2.7 9.2 1.7-1.1 2.4-4.1 4.9-7.9 5.2-4.7.1-8.8-3.3-9.5-7.4C4.1 11.8 6.6 7.5 10.6 6Z" />
            <path strokeWidth="1" d="m5.7 15.5 2.1-2.7M6.6 18l2.1-2.9m-.8 4.8 1.9-2.6m-.3 4 1.4-1.9" />
          </>
        )}
      </svg>
    </button>
  );

  // 버튼 곁에 빈 안내 영역을 미리 두면 전체 화면 주보에서도 대화상자 안에서만 읽힌다.
  return (
    <>
      {button}
      <div className="sr-only" role="status">{announcement}</div>
    </>
  );
}
