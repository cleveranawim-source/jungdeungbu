import type { ReactNode } from 'react';
import { Icon } from './icons';
import s from './SectionJump.module.css';

/** 해시는 현재 화면 주소로 남기고 같은 화면 안에서만 초점을 옮긴다. */
export function SectionJump({ target, mobile, children }: { target: string; mobile?: boolean; children: ReactNode }) {
  return (
    <a className={mobile ? s.mobile : s.jump} href={location.hash} aria-controls={target} onClick={event => {
      event.preventDefault();
      const section = document.getElementById(target);
      section?.focus({ preventScroll: true });
      section?.scrollIntoView({ block: 'start' });
    }}>
      {children}<Icon name="chevronDown" size={18} />
    </a>
  );
}
