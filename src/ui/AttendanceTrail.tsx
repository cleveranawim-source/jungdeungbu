import { useState } from 'react';
import step from '../assets/step.webp';
import { shiftDateId } from '../lib/dates';
import { Tread } from './Footprints';
import { InkArt } from './InkArt';
import { useReducedMotion } from './useReducedMotion';
import s from './AttendanceTrail.module.css';

const paths = [
  'M67 47Q90 32 127 43',
  'M184 45Q198 58 214 48',
  'M273 42Q300 29 331 48',
  'M381 46C418 48 401 83 405 114S390 148 361 150C276 156 219 143 161 151S-12 132-6 177Q-10 213 22 217',
  'M68 217Q97 228 128 214',
  'M174 213Q199 204 216 219',
  'M278 219Q303 228 333 213',
];
const angles = [-9, 8, -6, 6, 13, -5, -9, 5];
const colors = ['sky', 'mint', 'stamp', 'lemon', 'mint', 'lemon', 'sky', 'marker'];

function Sticker({ i, last }: { i: number; last: boolean }) {
  if (!last && (i === 2 || i === 5)) return <img src={step} alt="" />;
  const angle = [-11, 13, -3, 16, -18, 5, -12, 8][i];
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <path d="M13 66L87 51L82 62L12 75L16 70Z" fill={i % 3 === 0 || i === 4 ? 'var(--marker)' : 'var(--white)'} />
      <g transform={`translate(50 50) rotate(${angle}) scale(${i % 2 ? 1 : -1} 1)`}>
        <Tread last={last} />
      </g>
    </svg>
  );
}

function Stitch({ count }: { count: number }) {
  return (
    <svg aria-hidden="true" className={s.stitch} viewBox={count > 4 ? '0 0 400 300' : '0 0 400 140'}
      preserveAspectRatio="none" fill="none" strokeLinecap="round">
      {paths.slice(0, count - 1).map((d, i) => (
        <g key={d} data-stitch style={{ animationDelay: `calc(var(--tile-step) * ${i + 1.5})` }}>
          <path d={d} stroke="var(--white)" strokeWidth="6.6" />
          <path d={d} stroke="var(--pen)" strokeWidth="3.3" strokeDasharray="4 7" />
          {i === 3 && <path d="M221 144l-11 5 10 7M106 146l-11 5 10 7" stroke="var(--pen)" strokeWidth="3.6" />}
        </g>
      ))}
    </svg>
  );
}

export function AttendanceTrail({ weeks, lastPresent }: { weeks: number; lastPresent: string | null }) {
  const reduce = useReducedMotion();
  const [play, setPlay] = useState(0);
  const count = Math.min(weeks, angles.length);
  return (
    <section className={s.trail} aria-label="함께한 주일의 길">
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
      {count && lastPresent ? (
        <div className={s.album} key={play}>
          <ol>
            {angles.slice(0, count).map((angle, i) => {
              const date = shiftDateId(lastPresent, -7 * (count - i - 1));
              return (
                <li key={date} data-step style={{
                  backgroundColor: `var(--${colors[i]})`, rotate: angle + 'deg',
                  animationDelay: `calc(var(--tile-step) * ${i})`,
                }}>
                  <Sticker i={i} last={i === count - 1} />
                  <time dateTime={date}>{date.slice(5).replace('-', '.')}</time>
                </li>
              );
            })}
          </ol>
          {count > 1 && <Stitch count={count} />}
        </div>
      ) : <div className={s.quiet}><InkArt scene="home" /></div>}
    </section>
  );
}
