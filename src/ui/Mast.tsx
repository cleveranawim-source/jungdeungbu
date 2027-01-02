import { useEffect, useRef, useState, type ReactNode } from 'react';
import hang from '../assets/art/hang.webp';
import hangSmall from '../assets/art/hang-small.webp';
import print from '../assets/art/print.webp';
import printSmall from '../assets/art/print-small.webp';
import walk from '../assets/art/walk.webp';
import walkSmall from '../assets/art/walk-small.webp';
import wall from '../assets/art/wall.webp';
import wallSmall from '../assets/art/wall-small.webp';
import praise from '../assets/order/praise.webp';
import { firstTime, hasSeen, reducedMotion } from './motion';
import { ThemeButton } from './ThemeButton';
import s from './Mast.module.css';

/**
 * 머리 그림 넉 장(같은 세 친구). wall = 돌담을 함께 쌓는다(이번 주), hang = 돌을 건넨다(소식),
 * print = 첫 줄을 함께 놓는다(우리 반), walk = 돌을 메고 함께 간다(안내·말씀·관리).
 * 리조이스만 사람 없는 그림을 쓴다: praise = 기타와 찬양집(예배 화면의 찬양 순서 그림과 같은 한 장).
 * 이 그림은 바탕이 흰 종이라 머리 면과 곱해 섞고, 잘라 채우지 않고 통째로 놓는다(still).
 */
const ART: Record<'wall' | 'hang' | 'print' | 'walk' | 'praise', { small: string; large: string; widths: readonly [number, number]; still?: true }> = {
  wall: { small: wallSmall, large: wall, widths: [820, 1200] },
  hang: { small: hangSmall, large: hang, widths: [520, 900] },
  print: { small: printSmall, large: print, widths: [520, 900] },
  walk: { small: walkSmall, large: walk, widths: [520, 900] },
  praise: { small: praise, large: praise, widths: [783, 783], still: true },
};

export type MastArt = keyof typeof ART;

export interface MastProps {
  /** cover = 이번 주 첫 화면(그림이 머리를 가득 채운다) / short = 그 밖의 화면(그림은 오른쪽 아래) / plain = 일하는 화면(그림 없이 낮게) */
  variant?: 'cover' | 'short' | 'plain';
  art: MastArt;
  /** 맨 윗줄 왼쪽: 부서 이름이나 돌아가는 길 */
  lead: ReactNode;
  /** 화면 제목(h1). 화면마다 하나 */
  title: ReactNode;
  /** 제목 아래 한 줄(날짜 등) */
  date?: ReactNode;
  /** 제목 글자 수에 맞춰 크기를 줄일 때(표어): 가장 긴 줄의 글자 수 */
  letters?: number;
  /** 제목 오른쪽에 놓는 길 하나(일하는 화면의 「학생 화면에서 보기」). 좁으면 제목 아래로 내려간다 */
  action?: ReactNode;
}

/** 화면 맨 위의 그림 머리. 글자는 모두 HTML이고 그림은 꾸밈이다(화면 읽기에서 숨긴다). */
export function Mast({ variant = 'short', art, lead, title, date, letters, action }: MastProps) {
  const [loaded, setLoaded] = useState(false);
  // 이번 방문에서 처음 보는 머리만 글자가 자리 잡고 밑줄이 그어진다. 탭을 오갈 때마다 되풀이하지 않는다.
  // (머리는 화면을 오가도 같은 자리에서 다시 쓰이므로, 그림·모양이 바뀔 때마다 처음인지 다시 본다.)
  const key = `mast:${art}:${variant}`;
  const [liveKey, setLiveKey] = useState<string | null>(null);
  const marked = useRef<string | null>(null);
  const live = !reducedMotion() && (liveKey === key || !hasSeen(key));
  useEffect(() => {
    if (marked.current === key) return;
    marked.current = key;
    setLiveKey(firstTime(key) ? key : null);
  }, [key]);
  const picture = ART[art];
  return (
    <header
      className={[s.mast, s[variant], loaded && s.loaded, live && s.live, picture.still && s.still].filter(Boolean).join(' ')}
      data-mast
    >
      {variant !== 'plain' && (
        <img
          className={s.art}
          alt=""
          aria-hidden="true"
          decoding="async"
          src={picture.large}
          srcSet={picture.small === picture.large ? undefined : `${picture.small} ${picture.widths[0]}w, ${picture.large} ${picture.widths[1]}w`}
          sizes={variant === 'cover' ? '(min-width: 480px) 544px, 100vw' : '(min-width: 480px) 250px, 58vw'}
          ref={(img) => { if (img?.complete && img.naturalWidth) setLoaded(true); }}
          onLoad={() => setLoaded(true)}
        />
      )}
      <div className={s.topline}>
        <div className={s.lead}>{lead}</div>
        <ThemeButton className={s.mode} />
      </div>
      <div className={action ? `${s.headline} ${s.withAction}` : s.headline}>
        <h1 style={letters ? { ['--letters' as string]: letters } : undefined}>{title}</h1>
        {action && <div className={s.action}>{action}</div>}
        {date && <div className={s.date}>{date}</div>}
      </div>
    </header>
  );
}

/**
 * 표어를 두 줄로 나눠 쓰고 마지막 낱말에 손으로 그은 밑줄을 긋는다.
 * 「함께 지어져 가는 우리」 → 함께 지어져 / 가는 [우리]. 낱말이 하나뿐이면 한 줄.
 */
export function Lettered({ text }: { text: string }) {
  const { lines, last } = splitMotto(text);
  return (
    <>
      {lines.map((line, i) => (
        <span key={i} className={s.line}>
          {line}
          {i === lines.length - 1 && (
            <>
              {line && ' '}
              <em className={s.em}>
                {last}
                <svg className={s.underline} viewBox="0 0 92 11" aria-hidden="true" focusable="false">
                  <path className={s.ink} pathLength={1} fill="none" strokeLinecap="round" strokeWidth={2.6} d="M3 8Q42 0 89 4M37 8Q65 5 78 8" />
                </svg>
              </em>
            </>
          )}
          {i < lines.length - 1 && ' '}
        </span>
      ))}
    </>
  );
}

/** 표어를 글자 수가 비슷한 두 줄로 나눈다. 마지막 낱말은 따로 돌려준다(강조). */
export function splitMotto(text: string): { lines: string[]; last: string; longest: number } {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return { lines: [''], last: '', longest: 0 };
  const last = words[words.length - 1];
  const rest = words.slice(0, -1);
  if (rest.length === 0) return { lines: [''], last, longest: last.length };
  if (rest.length === 1) return { lines: [rest[0]], last, longest: rest[0].length + 1 + last.length };
  // 앞줄과 뒷줄(마지막 낱말 포함)의 길이 차이가 가장 작은 자리에서 나눈다
  const length = (list: string[]) => list.join(' ').length;
  let cut = 1;
  let best = Infinity;
  for (let i = 1; i <= rest.length; i++) {
    const diff = Math.abs(length(rest.slice(0, i)) - length([...rest.slice(i), last]));
    if (diff < best) { best = diff; cut = i; }
  }
  const first = rest.slice(0, cut).join(' ');
  const second = rest.slice(cut).join(' ');
  return { lines: [first, second], last, longest: Math.max(first.length, length([...rest.slice(cut), last])) };
}
