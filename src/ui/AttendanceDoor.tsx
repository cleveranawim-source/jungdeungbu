import { useEffect, useState } from 'react';
import step from '../assets/step.webp';
import { formatMonthDay } from '../lib/dates';
import { ArchMark } from './ArchMark';
import { attendanceDoors, DOOR_SIZE } from './attendanceDoors';
import { InkArt } from './InkArt';
import { useReducedMotion } from './useReducedMotion';
import s from './AttendanceDoor.module.css';

// 360 × 320 그림에서 날짜를 누르는 중심, 종이색, 윤곽, 모서리의 짧은 펜선.
// 문지방 → 좌우 세 단 → 아치 양쪽 끝에서 가운데 쐐기돌 순서다.
const stones = [
  [180, 286, 'white', 'M101 300L106 275 112 270 245 268 254 272 258 297 252 303 107 305Z',
    'M108 298l86-1 56-2M120 277l26-2M222 291l8-11m-2 11 9-12m-2 12 6-9'],
  [59, 281, 'sky', 'M18 297L24 264 30 259 88 257 98 263 96 301 29 304Z',
    'M23 293l7-28 10-1M73 297l15-1 4-13M28 286l5-8m-5 13 5-9'],
  [300, 282, 'mint', 'M264 298L261 265 269 259 326 262 334 267 342 298 330 303 272 302Z',
    'M269 284l2 11 61 2M318 268l9 1M326 290l6-7m-2 9 4-5'],
  [62, 235, 'lemon', 'M25 253L26 222 31 215 94 210 101 216 97 256 88 254 30 256Z',
    'M30 242l5-22 38-3M84 250l4-6m0 6 6-9'],
  [297, 236, 'white', 'M263 255L258 219 265 213 330 215 336 221 333 258 272 255Z',
    'M266 226l3 23 56 3M320 223l4-5m0 12 5-8m-2 12 5-7'],
  [60, 189, 'mint', 'M26 210L20 172 27 164 94 166 100 173 98 206 38 212Z',
    'M31 170l45 1M29 185l6-8m-5 13 5-7M80 202l12-1'],
  [298, 190, 'sky', 'M257 208L262 168 324 163 334 166 339 206 332 212 264 210Z',
    'M265 204l53 2M312 170h12l5 12M266 186l6-8m-4 12 5-7'],
  [61, 138, 'white', 'M24 158Q25 123 41 101L50 102 103 130 96 162 32 161Z',
    'M31 150q2-23 12-41M71 119l23 12M80 156l6-7m-1 7 6-7m-1 8 4-5'],
  [297, 138, 'lemon', 'M257 132L314 102 321 107Q332 130 334 159L267 164 262 160Z',
    'M264 137l2 18 52 2M314 113l6 13m-13-4 5-8m-1 12 5-7'],
  [84, 90, 'sky', 'M43 96Q57 65 82 46L91 48 128 100 107 125 99 126Z',
    'M70 104l25 13M65 71l16-16M96 111l9-9m-5 11 11-12m-7 13 5-5'],
  [276, 90, 'mint', 'M232 99L271 47 280 49Q302 68 315 95L310 101 256 127 249 123Z',
    'M242 99l12 18 19-9M278 55l19 20M302 98l6-6m-4 8 5-6'],
  [128, 54, 'mint', 'M89 44Q113 23 142 19L149 26 160 84 132 98Z',
    'M98 45l4 6M117 71l12 17M109 39l24-10M140 83l10-12m-6 12 8-10'],
  [232, 54, 'white', 'M200 83L214 20 222 19Q251 27 270 44L229 97 207 89Z',
    'M218 30l-2 8M209 69l-2 10 18 10M229 27l24 11M234 79l7-9m-3 10 7-10'],
  [180, 45, 'white', 'M144 12L154 7 209 9 215 13 197 87 165 87Z',
    'M151 16l56-2M163 66l6 15 22-1M179 74l12-13m-6 14 10-12m-3 11 3-4'],
] as const;

function Threshold({ count, top }: { count: number; top: number }) {
  return (
    <svg viewBox={`0 ${top} 360 ${320 - top}`} aria-hidden="true" stroke="currentColor" strokeWidth="1.2" fill="none">
      <path d="M10 306q143 7 339-3M71 314l137-1m27-1 74-2" />
      <path d="M26 297l2-110m304 7 2 102M98 278l2-94m160 3 2 91" opacity=".46" />
      <path d="M101 276V169a79 79 0 0 1 158 0v107Z" fill="var(--sky)" stroke="var(--pen)" />
      <path d="M119 134l46-38 9 1-40 37zm25 4 32-27 5 1-30 24z" fill="var(--white)" stroke="none" opacity=".55" />
      <image href={step} x="102" y="127" width="156" height="144" preserveAspectRatio="xMidYMax meet" />
      {count < DOOR_SIZE && <path d={stones[count][3]} strokeDasharray="5 5" strokeWidth="1.6" />}
    </svg>
  );
}

function fullDate(date: string) {
  return `${date.slice(0, 4)}년 ${formatMonthDay(date)}`;
}

function shortDate(date: string) {
  return date.slice(5).replace('-', '.');
}

function period(dates: string[]) {
  const start = formatMonthDay(dates[0]);
  return dates.length === 1 ? start : `${start} – ${formatMonthDay(dates[dates.length - 1])}`;
}

function FinishedDoors({ doors }: { doors: string[][] }) {
  return (
    <div className={s.finished}>
      {doors.map(dates => (
        <div key={dates[0]}>
          <ArchMark />
          <span aria-hidden="true">{shortDate(dates[0])} – {shortDate(dates[dates.length - 1])}</span>
          <ol className="sr-only" aria-label="완성한 돌문의 주일">
            {dates.map(date => <li key={date}><time dateTime={date}>{fullDate(date)}</time></li>)}
          </ol>
        </div>
      ))}
    </div>
  );
}

export function AttendanceDoor({ weeks, lastPresent }: { weeks: number; lastPresent: string | null }) {
  const doors = attendanceDoors(weeks, lastPresent);
  const dates = doors.at(-1) ?? [];
  // 첫 아치 돌까지는 위쪽 여백을 접는다. 다시 보는 동안에는 그림이 움직이지 않게 둔다.
  const top = dates.length <= 8 ? 64 : 0;
  const reduce = useReducedMotion();
  const [selected, setSelected] = useState<string | null>(null);
  const [replay, setReplay] = useState<number | 'intro' | null>('intro');
  const playing = !reduce && typeof replay === 'number';
  const active = playing ? dates[replay] : dates.find(date => date === selected);

  useEffect(() => {
    if (typeof replay !== 'number') return;
    if (reduce) {
      setReplay(null);
      return;
    }
    const timer = setTimeout(() => setReplay(replay + 1 < dates.length ? replay + 1 : null), 650);
    return () => clearTimeout(timer);
  }, [replay, dates.length, reduce]);

  return (
    <section className={s.door} aria-label="함께 지어 가는 돌문">
      <div className={s.caption}>
        <h2>{dates.length ? <>함께 쌓은 <strong>{weeks}주</strong></> : '언제나 네 자리'}</h2>
        {dates.length > 0 && !reduce && (
          <button type="button" onClick={() => {
            setSelected(null);
            setReplay(playing ? null : 0);
          }}>
            <span aria-hidden="true">↻</span> {playing ? '그만 보기' : doors.length > 1 ? '이번 문 다시 보기' : '다시 보기'}
          </button>
        )}
      </div>
      {dates.length === 0 ? (
        <>
          <p className={s.message}>이 문은 언제나 열려 있어요.<br />여기, 네 자리도 있어요.</p>
          <div className={s.quiet}><InkArt scene="home" /></div>
        </>
      ) : (
        <>
          <p className={s.message}>우리는 저마다 모양이 다른 돌이에요.<br />하나님이 우리를 이어 집을 지어 가세요.</p>
          {doors.length > 1 && <FinishedDoors doors={doors.slice(0, -1)} />}
          <div className={s.scene} style={{ aspectRatio: `360 / ${320 - top}` }}>
            <Threshold top={top} count={playing ? replay + 1 : dates.length} />
            <ol role="list" aria-label="이 돌문의 주일" onFocus={() => {
              if (playing) setReplay(null);
            }}>
              {dates.map((date, i) => {
                const [x, y, color, outline, hatch] = stones[i];
                return (
                  <li key={date} hidden={playing && i > replay}
                    style={{ left: `${x / 360 * 100}%`, top: `${(y - top) / (320 - top) * 100}%`,
                      animationDelay: replay === 'intro' ? `calc(var(--tile-step) * ${i})` : '0ms' }}>
                    <button type="button" aria-label={fullDate(date)} aria-pressed={date === active}
                      onClick={() => {
                        setReplay(null);
                        setSelected(selected === date ? null : date);
                      }}>
                      <svg aria-hidden="true" viewBox={`${x - 22} ${y - 22} 44 44`} strokeLinejoin="round">
                        <path d={outline} transform="translate(1.5 3)" fill="var(--pen)" opacity=".77" />
                        <path className={s.focusRing} d={outline} fill="none" strokeWidth="8" />
                        <path className={s.stone} d={outline} fill={`var(--${color})`} stroke="var(--pen)" strokeWidth="1.85" />
                        {i === DOOR_SIZE - 1 && <path d="M157 28l45-7" stroke="var(--marker)" strokeWidth="6" />}
                        <path d={hatch} stroke="var(--pen)" strokeWidth=".95" fill="none" />
                      </svg>
                      <time dateTime={date}>{shortDate(date)}</time>
                    </button>
                  </li>
                );
              })}
            </ol>
          </div>
          <p className={s.period} aria-live={playing ? 'off' : 'polite'}>
            {active ? <time dateTime={active}>{fullDate(active)}</time> : <>{doors.length > 1 ? '이번 문 · ' : '연속 출석　'}{period(dates)}</>}
          </p>
          {!active && !playing && <p className={s.hint}>돌을 누르면 함께한 날짜가 보여요</p>}
        </>
      )}
    </section>
  );
}
