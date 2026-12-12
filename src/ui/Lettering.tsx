import { useId } from 'react';

/** 관리자가 다른 표어를 입력하면 이 필체 대신 실제 문구를 쓴다. */
export function Lettering() {
  const filter = useId();
  const letters = useId();
  return (
    <svg viewBox="-3 -20 360 120" fill="none" aria-hidden="true" stroke="currentColor"
      strokeWidth="3.3" strokeLinecap="round" strokeLinejoin="round">
      <defs>
        <filter id={filter}>
          <feTurbulence baseFrequency=".097" type="fractalNoise" numOctaves="3" seed="29" result="f" />
          <feDisplacementMap in="SourceGraphic" in2="f" scale="2.1" />
        </filter>
        <g id={letters} transform="translate(9 18) rotate(-6)">
          <path d="M5 5L39 4M8 5l-1 14 32-1M22 20l-1 9M0 31l46-2M18 40c-17 6-11 23 9 18s9-23-9-18Z"/>
          <path d="M62 7L73 8M53 15l28-2M60 26c-1 10 17 8 16-2s-16-6-16 2M88 4l-2 29m2-14 11-1M101 2l-2 36M72 43c-15 8-4 22 15 15s6-22-15-15"/>
          <path d="M119 10l12 1m-21 11 32-3m-23 19c-7 16 20 18 19-1s-25-13-19 1m33-34-2 57m3-33 14-4"/>
          <path d="M180 4l-1 15 32 1m-40 12 48-1M182 43l-2 14 33-2"/>
          <path d="M245 12l36-3m-16 5q-1 20-22 37m22-25 16 21m9-44-2 56m3-35 15-4"/>
        </g>
      </defs>
      <g filter={`url(#${filter})`}>
        <path d="M0 60L283 23l-11 10 41 2-4 17L2 88l13-11Z" fill="var(--marker)" stroke="none"/>
        {/* 밝은 형광선과 흰 글씨 사이에 밤에만 먹색 외곽선을 둔다. */}
        <use href={`#${letters}`} stroke="var(--pen)" strokeWidth="var(--letter-outline)" />
        <use href={`#${letters}`} strokeWidth="8" />
        <path d="M321 23l26-11m-23 17 15-6" strokeWidth="2.6" stroke="var(--coral)"/>
        <path d="M45 85q41 9 110-1m-35 6q52 0 77-12" stroke="var(--pencil)"/>
      </g>
    </svg>
  );
}
