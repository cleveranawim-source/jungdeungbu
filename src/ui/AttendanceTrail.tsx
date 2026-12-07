import { useState } from 'react';
import { useReducedMotion } from './useReducedMotion';
import { Atlas, Chapel, Pine } from './Atlas';
import s from './AttendanceTrail.module.css';

const plots = [
  [55, 176],
  [100, 153],
  [145, 176],
  [190, 153],
  [235, 130],
  [190, 107],
  [145, 84],
  [190, 61],
];
const paths = [
  'M-22 12 23-12',
  'M-23 12 0 0l23 12',
  'M-23-12 0 0l23-12',
  'M-23 12 23-12',
  'M-23 12Q12 0-23-12',
  'M23 12-23-12',
  'M23 12 0 0l23-12',
  'M-23 12 0 0l15-8',
];

export function AttendanceTrail({ weeks, landscape = false }: { weeks: number; landscape?: boolean }) {
  const reduce = useReducedMotion();
  const [play, setPlay] = useState(0);
  const recent = plots.slice(0, weeks);
  // 한두 조각도 한가운데 보이게 놓인 땅의 범위로 화각을 정한다.
  const left = Math.min(...recent.map(([x]) => x), 55) - 58;
  const right = Math.max(...recent.map(([x]) => x), 55) + 58;
  const top = Math.min(...recent.map(([, y]) => y), 176) - 55;
  const bottom = Math.max(...recent.map(([, y]) => y), 176) + 40;
  return (
    <section className={landscape ? `${s.trail} ${s.landscape}` : s.trail} aria-label="함께한 주일의 길">
      <div className={s.caption}>
        <h2>
          {weeks ? (
            <>
              함께한 <strong>{weeks}주</strong>
            </>
          ) : (
            '함께 걸을 길'
          )}
        </h2>
        {weeks > 0 && !reduce && <button onClick={() => setPlay((p) => p + 1)}>다시 보기 <span aria-hidden="true">↻</span></button>}
      </div>
      {weeks ? (
        <svg
          key={play}
          aria-hidden="true"
          viewBox={`${left} ${top} ${right - left} ${bottom - top}`}
          className={s.terrain}
        >
          {recent
            .map(([x, y], i) => (
              <g transform={`translate(${x} ${y})`} key={i}>
                <g className={s.plot} style={{ animationDelay: `calc(var(--tile-step) * ${i})` }}>
                  <path d="m-46 0 46-24 46 24v7L0 31-46 7z" fill="var(--map-far)" />
                  <path d="M0 24 46 0v7L0 31z" fill="var(--map-tree)" />
                  <path
                    d="m-46 0 46-24 46 24-46 24z"
                    fill={i % 3 === 1 ? 'var(--map-bank)' : 'var(--map-field)'}
                  />
                  <path d={paths[i]} fill="none" stroke="var(--map-trail)" strokeWidth="8" />
                  {i === recent.length - 1 ? (
                    <Chapel x={0} y={-3} scale={0.45} />
                  ) : i % 2 === 0 ? (
                    <Pine x={-16} y={-3} scale={0.52} />
                  ) : (
                    <path d="m-19-3 10-6 12 4-10 6z" fill="var(--map-water)" />
                  )}
                </g>
              </g>
            ))
            .reverse()}
        </svg>
      ) : (
        <div className={s.quiet}>
          <Atlas scene="hills" />
        </div>
      )}
    </section>
  );
}
