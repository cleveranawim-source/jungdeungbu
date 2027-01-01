import { useId } from 'react';

/** 관리자가 다른 표어를 입력하면 이 필체 대신 실제 문구를 쓴다. */
export function Lettering() {
  const filter = useId();
  const letters = useId();
  return (
    <svg viewBox="0 0 360 188" fill="none" aria-hidden="true" strokeLinecap="round" strokeLinejoin="round">
      <defs>
        <filter id={filter} x="-10%" y="-12%" width="120%" height="126%">
          <feTurbulence type="fractalNoise" baseFrequency=".089" numOctaves="3" seed="29" result="f" />
          <feDisplacementMap in="SourceGraphic" in2="f" scale="2.65" />
        </filter>
        <g id={letters}>
          <g transform="translate(20 30) rotate(-4.3) skewX(-5)">
            <path d="M9 4l13 1M1 13q12 0 30-3M15 20c-16 5-10 18 3 15 13-4 10-18-3-15ZM40 1l-1 35M41 17l12-3M10 45l1 16 30-2 1-16-32 2" />
            <path transform="translate(63 2) rotate(2)" d="M1 12l13-2q-2 21-10 33M20 10l12-2q-1 20-7 31M44 4l-1 50M35 24l8-1M56 0q-3 37-1 60" />
            <path transform="translate(143 2) rotate(-1)" d="M1 13q14 1 31-3M19 14Q16 35-1 49M15 29l17 14M44 1q-2 33-1 57" />
            <path transform="translate(199 1) rotate(1)" d="M16 11C3 12-4 39 8 43 25 49 33 8 16 11ZM28 26l17-2M45 1q-2 27-1 59" />
            <path transform="translate(256 -1) rotate(2)" d="M2 14l28-3M17 13Q14 34 0 47M14 29l15 15M34 17l13-2M33 34l13-1M47 1q-3 34-1 62" />
          </g>
          <g transform="translate(68 108) rotate(-4.5) skewX(-6)">
            <path d="M1 12q16-1 26-4Q24 30 3 49M40 1q-2 34-1 59M41 25l14-4" />
            <path transform="translate(63 3) rotate(-2)" d="M9 0L7 18l37-2M0 30l53-3M11 41l-1 15q19 1 35-2" />
            <path transform="translate(147 0) rotate(2)" d="M26 3C7 4 2 29 26 26 47 24 47 1 26 3ZM0 37l55-4M28 36l-1 25" />
            <path transform="translate(215 2) rotate(-2)" d="M3 10l26-2-2 16-24 2-1 19 31-3M45 0q-2 28-1 61" />
          </g>
        </g>
      </defs>
      <g filter={`url(#${filter})`}>
        <path fill="var(--marker)" d="M7 77L298 49l-8 7 32-2-6 17L3 98l11-12zM51 152l296-24-8 12 12 1-3 10-290 25 7-10-18 2Z" />
        {/* 밝은 형광선과 흰 글씨 사이에 밤에만 먹색 외곽선을 둔다. */}
        <use href={`#${letters}`} stroke="var(--pen)" strokeWidth="var(--letter-outline)" />
        <use href={`#${letters}`} stroke="currentColor" strokeWidth="7.7" />
        <path d="M95 180q129-6 205-20m-66 12 73-11" stroke="var(--pencil)" strokeWidth="2.35" />
        <path d="M336 29l16-10m-14 17 10-3" stroke="currentColor" strokeWidth="3.4" />
      </g>
    </svg>
  );
}
