import { useLayoutEffect, useRef } from 'react';
import { focusReturningStoryLink, rememberStoryOrigin } from '../app/storyOrigin';
import { formatMonthDay } from '../lib/dates';
import type { BulletinContent } from '../types';
import { Footprints } from '../ui/Footprints';
import { InkArt } from '../ui/InkArt';
import { useReducedMotion } from '../ui/useReducedMotion';
import { bindFold } from './paperFold';
import s from './Notebook.module.css';

export function Notebook({ bulletin, href }: { bulletin: BulletinContent; href: string }) {
  const reduce = useReducedMotion();
  const root = useRef<HTMLAnchorElement>(null);
  const face = useRef<HTMLSpanElement>(null);
  const flap = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    focusReturningStoryLink(root.current);
    return bindFold(root.current!, face.current!, flap.current!, reduce);
  }, [reduce]);
  return (
    <a className={s.page} ref={root} draggable={false} href={href} onClick={rememberStoryOrigin}
      aria-label="이번 주 주보 보기" aria-describedby="issue-title">
      <span className={s.inside} aria-hidden="true">
        <span>{formatMonthDay(bulletin.date)} 주일예배</span>
        <b>{bulletin.sermonTitle || '이번 주 주보'}</b>
        <strong>{bulletin.scripture}</strong>
        <Footprints />
      </span>
      <span ref={face} className={s.face}>
        <span className={s.date}>{bulletin.date.slice(5).replace('-', '.')} <small>주일</small></span>
        <InkArt scene="home" priority />
        <strong className={s.sticker}>주보</strong>
        <span role="heading" aria-level={2} className={s.strip} id="issue-title">
          {bulletin.sermonTitle || '이번 주 주보'}
        </span>
        <span className={s.arrow}>
          <svg viewBox="0 0 88 46" fill="none" stroke="currentColor" strokeWidth="4" aria-hidden="true">
            <path d="M80 17C63 58 21-3 8 29m1-14L7 32l18-3" />
          </svg>
          밀어서 열기
        </span>
      </span>
      <span className={s.flap} ref={flap} aria-hidden="true" />
    </a>
  );
}
