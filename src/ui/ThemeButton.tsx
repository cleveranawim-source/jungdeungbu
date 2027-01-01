import { useRef, useState, type Ref } from 'react';
import { Icon } from './icons';
import { reducedMotion } from './motion';
import { useTheme } from './theme';
import s from './ThemeButton.module.css';

/**
 * 해/달 단추. 그림은 누른 뒤의 화면을 가리킨다(밝을 때는 달, 어두울 때는 해). 기기 설정을 따르지 않는다.
 * quiet = 화면 읽기에서 숨긴 자리(접힌 머리줄)에 한 번 더 두는 단추: 눌러도 초점을 받지 않고 바뀜을 따로 읽어 주지 않는다.
 */
export function ThemeButton({ className, ref, quiet }: { className?: string; ref?: Ref<HTMLButtonElement>; quiet?: boolean }) {
  const { theme, toggle } = useTheme();
  const [announcement, setAnnouncement] = useState('');
  const icon = useRef<HTMLSpanElement>(null);
  const dark = theme === 'dark';
  const action = dark ? '밝은 화면으로 바꾸기' : '어두운 화면으로 바꾸기';
  return (
    <>
      <button
        ref={ref}
        type="button"
        className={[s.button, className].filter(Boolean).join(' ')}
        aria-label={action + (dark ? '. 지금은 어두운 화면이에요.' : '. 지금은 밝은 화면이에요.')}
        onBlur={() => setAnnouncement('')}
        // 누를 때 브라우저가 주는 초점도 받지 않는다
        onPointerDown={quiet ? (event) => event.preventDefault() : undefined}
        onClick={(event) => {
          if (!quiet) event.currentTarget.focus({ preventScroll: true });
          const next = toggle();
          if (!quiet) setAnnouncement(next === 'dark' ? '어두운 화면으로 바뀌었어요' : '밝은 화면으로 바뀌었어요');
          if (!reducedMotion()) {
            icon.current?.animate(
              [{ transform: 'translateY(3px) rotate(-40deg)' }, { transform: 'none' }],
              { duration: 260, easing: 'cubic-bezier(.22, 1.32, .3, 1)' },
            );
          }
        }}
      >
        <span ref={icon} className={s.icon}><Icon name={dark ? 'sun' : 'moon'} size={22} /></span>
      </button>
      {/* 버튼 곁에 빈 안내 영역을 미리 두어 바뀐 뒤의 상태를 읽어 준다 */}
      {!quiet && <div className="sr-only" role="status">{announcement}</div>}
    </>
  );
}
