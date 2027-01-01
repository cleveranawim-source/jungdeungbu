import type { CSSProperties, ReactNode } from 'react';
import walk from '../assets/art/walk.webp';
import wall from '../assets/art/wall.webp';
import cheer from '../assets/order/cheer.webp';
import creed from '../assets/order/creed.webp';
import listen from '../assets/order/listen.webp';
import news from '../assets/order/news.webp';
import offer from '../assets/order/offer.webp';
import open from '../assets/order/open.webp';
import praise from '../assets/order/praise.webp';
import pray from '../assets/order/pray.webp';
import together from '../assets/order/together.webp';
import word from '../assets/order/word.webp';
import { BULLETIN_BRAND } from '../app/brand';
import { formatBirthday, formatMonthDay } from '../lib/dates';
import { markedWord, noticeFit, type OrderScene, type ShowSlide } from '../lib/show';
import type { DeckMade } from '../types';
import { Icon } from '../ui/icons';
import type { SlideImage } from './deckImages';
import s from './Stage.module.css';

/** 순서 장의 그림. 종이 바탕을 흰색으로 맞춰 둔 그림이라 무대 바탕과 곱해 섞는다(Stage.module.css의 .rowArt) */
/** 여는 말씀 장의 그림 */
export const OPENING_ART = open;

/** 여는 말씀의 글자 크기: 그림 옆의 좁은 칸에 들어가게 길이에 따라 줄인다. 아주 길면 그림 없이 화면을 다 쓴다 */
export function openingFit(text: string): 'short' | 'mid' | 'long' | 'longer' | 'full' {
  const n = text.length;
  return n <= 60 ? 'short' : n <= 90 ? 'mid' : n <= 130 ? 'long' : n <= 180 ? 'longer' : 'full';
}

export const ORDER_ART: Record<OrderScene, string> = { praise, creed, pray, offer, word, listen, news, cheer, together };

/**
 * 예배실에 띄우는 무대. 안의 모든 크기는 무대 크기에 비례한다(cq 단위) —
 * 큰 화면에서도, 보관함의 작은 미리보기에서도 같은 모양이다.
 */
export function Stage({ children, label, dim }: { children: ReactNode; label?: string; dim?: boolean }) {
  return (
    <div className={s.stage} role="img" aria-label={label} data-dim={dim || undefined}>
      {children}
    </div>
  );
}

const PAD = 0.012;

/** 곡·설교 자료의 한 장 */
export function DeckFace({ image, missed, made, box, title }: {
  image: SlideImage | null;
  /** 받다가 실패했다(조작 줄의 「다시 받기」로 다시 받는다) */
  missed?: boolean;
  made: DeckMade;
  box: number[] | null;
  title: string;
}) {
  if (!image) return <div className={s.wait}>{missed ? '이 화면을 받지 못했어요' : '화면을 받는 중이에요'}</div>;
  // 올린 모습 그대로: 가운데에 맞춰 보인다
  if (image.mode === 'plain') {
    return (
      <div className={s.plain}>
        <img src={image.url} alt="" draggable={false} />
      </div>
    );
  }
  // 악보에서 새로 만든 화면: 위에 곡 제목, 아래에 가락과 가사
  if (made === 'sheet') {
    return (
      <div className={s.song}>
        <p className={s.songTitle}><Icon name="music" size={24} /><span>{title}</span></p>
        <div className={s.songBody}><img className={s.ink} src={image.url} alt="" draggable={false} /></div>
      </div>
    );
  }
  // 받은 쪽에서 잉크만 남긴 화면: 잉크가 있는 곳만 크게 보인다(곡의 모든 쪽이 같은 크기)
  const [x0, y0, x1, y1] = box && box.length === 4
    ? [Math.max(0, box[0] - PAD), Math.max(0, box[1] - PAD), Math.min(1, box[2] + PAD), Math.min(1, box[3] + PAD)]
    : [0, 0, 1, 1];
  const bw = Math.max(0.05, x1 - x0);
  const bh = Math.max(0.05, y1 - y0);
  const ratio = (bw * image.w) / (bh * image.h);
  // 자리에 꽉 차게: 폭이나 높이 가운데 먼저 닿는 쪽에 맞춘다
  const fit: CSSProperties = { aspectRatio: ratio, width: `min(100cqw, calc(100cqh * ${ratio}))` };
  return (
    <div className={s.page}>
      <div className={s.crop} style={fit}>
        <img className={s.ink} src={image.url} alt="" draggable={false}
          style={{ width: `${100 / bw}%`, height: `${100 / bh}%`, left: `${(-x0 / bw) * 100}%`, top: `${(-y0 / bh) * 100}%` }} />
      </div>
    </div>
  );
}

/**
 * 표지: 예배 전에 가장 오래 떠 있는 장. 올해 주제가 가장 크게 서고, 날짜와 그날 말씀은 왼쪽 아래 딱지에 든다
 * (docs/intent/worship-cover-and-creed.md). 안내에 주제를 적지 않았으면 날짜가 크게 선다.
 */
function CoverFace({ slide }: { slide: Extract<ShowSlide, { kind: 'cover' }> }) {
  const day = formatMonthDay(slide.date);
  const { title, scripture } = slide.sermon;
  const word = slide.motto || title || scripture;
  const mark = markedWord(slide.motto);
  const verseFit = slide.verse.length > 130 ? 'longer' : slide.verse.length > 70 ? 'long' : undefined;
  const titleFit = slide.motto.length > 20 ? 'longer' : slide.motto.length > 13 || (slide.sub && slide.verse) ? 'long' : undefined;
  return (
    <div className={s.front}>
      <img className={s.frontArt} src={wall} alt="" draggable={false} />
      <p className={s.frontBrand}><i aria-hidden="true" />{BULLETIN_BRAND.label}</p>
      <div className={s.frontText} data-tag={word ? true : undefined}>
        {slide.motto ? (
          <>
            <p className={s.frontKicker}>{slide.date.slice(0, 4)} 우리의 주제</p>
            <p className={s.frontTitle} data-fit={titleFit}>
              {mark ? <>{mark.before}<mark>{mark.word}</mark>{mark.after}</> : slide.motto}
            </p>
            {slide.sub && <p className={s.frontSub}>{slide.sub}</p>}
            {(slide.verse || slide.ref) && (
              <p className={s.frontVerse} data-fit={verseFit}>{slide.verse}{slide.ref && <em>{slide.ref}</em>}</p>
            )}
          </>
        ) : (
          <p className={s.frontTitle}><span>{day}</span> 주일 예배</p>
        )}
      </div>
      {word && (
        <div className={s.tag}>
          <b>{slide.motto ? <><span>{day}</span><span>주일 예배</span></> : <><span>오늘의</span><span>말씀</span></>}</b>
          {(title || scripture) && (
            <div>
              {slide.motto
                ? <small>오늘의 말씀{title && scripture ? ` · ${scripture}` : ''}</small>
                : title && scripture && <small>{scripture}</small>}
              <strong data-long={(title || scripture).length > 14 || undefined}>{title || scripture}</strong>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

const lines = (text: string) => text.split('\n').map((line) => line.trim()).filter(Boolean);

/** 글로 된 장(표지·순서·소식·축하·마침)과 자료의 장을 가려 그린다 */
export function SlideFace({ slide, image, missed }: { slide: ShowSlide; image?: SlideImage | null; missed?: boolean }) {
  switch (slide.kind) {
    case 'deck':
      return <DeckFace image={image ?? null} missed={missed} made={slide.made} box={slide.box} title={slide.title} />;
    case 'cover':
      return <CoverFace slide={slide} />;
    case 'creed':
      return (
        <div className={s.creed}>
          <p className={s.kicker}>{slide.title}</p>
          <div className={s.creedLines}>{slide.lines.map((line) => <p key={line}>{line}</p>)}</div>
        </div>
      );
    case 'opening':
      return (
        <div className={s.word}>
          {/* 오른쪽의 그림: 열린 문(순서 그림과 같은 결, 사람은 넣지 않는다). 아주 긴 말씀은 글이 자리를 다 쓴다 */}
          {openingFit(slide.text) !== 'full' && <img className={s.rowArt} src={OPENING_ART} alt="" draggable={false} />}
          <p className={s.kicker}>여는 말씀</p>
          <p className={s.verse} data-fit={openingFit(slide.text)}>{slide.text}</p>
          {slide.ref && <p className={s.ref}>{slide.ref}</p>}
        </div>
      );
    case 'row':
      return (
        <div className={s.row}>
          {/* 오른쪽의 그림: 그 순서에 맞는 사물과 자리(기타·펼친 성경·봉헌 바구니…, 사람은 넣지 않는다). 장에 번호는 적지 않는다 */}
          <img className={s.rowArt} src={ORDER_ART[slide.scene]} alt="" draggable={false} />
          {/* 일어서는 순서는 화면 맨 위에서 먼저 알린다 */}
          {slide.standing && <b className={s.standing}>일어서서</b>}
          <p className={s.type}><mark>{slide.type || '예배 순서'}</mark></p>
          {slide.title && <p className={s.rowTitle}>{slide.title}</p>}
          {slide.detail && <p className={s.rowFoot}>{slide.detail}</p>}
        </div>
      );
    case 'notice':
      return (
        <div className={s.notice}>
          <p className={s.kicker}>알려드려요</p>
          <p className={s.noticeTitle}>{slide.title}</p>
          {slide.body && (
            <div className={s.noticeBody} data-fit={noticeFit(slide.body)}>
              {lines(slide.body).map((line, i) => <p key={i}>{line}</p>)}
            </div>
          )}
        </div>
      );
    case 'celebrate':
      return (
        <div className={s.celebrate}>
          {slide.birthdays.length > 0 && (
            <section>
              <p className={s.kicker}><Icon name="cake" size={22} />생일을 축하해요</p>
              <ul className={s.names} data-many={slide.birthdays.length > 8 || undefined}>
                {slide.birthdays.map((b) => <li key={`${b.name}-${b.date}`}><b>{b.name}</b><span>{formatBirthday(b.date)}</span></li>)}
              </ul>
            </section>
          )}
          {slide.newFriends.length > 0 && (
            <section>
              <p className={s.kicker}><Icon name="sprout" size={22} />새 친구를 환영해요</p>
              <ul className={s.names} data-many={slide.newFriends.length > 8 || undefined}>
                {slide.newFriends.map((name) => <li key={name}><b>{name}</b></li>)}
              </ul>
            </section>
          )}
        </div>
      );
    case 'end':
      return (
        <div className={s.cover}>
          <img className={s.art} src={walk} alt="" draggable={false} />
          <div className={s.coverText}>
            <p className={s.brand}>{BULLETIN_BRAND.label}</p>
            <p className={s.coverTitle}>다음 주일에 만나요</p>
            {slide.motto && <p className={s.motto}><mark>{slide.motto}</mark></p>}
          </div>
        </div>
      );
  }
}

/** 화면 읽기와 건너뛰기 목록에 쓰는 한 줄 이름 */
export function slideLabel(slide: ShowSlide): string {
  switch (slide.kind) {
    case 'cover': return '표지';
    case 'opening': return '여는 말씀';
    case 'row': return `${slide.step}. ${slide.type}${slide.title ? ` ${slide.title}` : ''}`;
    case 'creed': return `${slide.title} ${slide.n + 1}/${slide.pages}`;
    case 'deck': return `${slide.title} ${slide.n + 1}/${slide.pages}`;
    case 'notice': return `소식: ${slide.title}`;
    case 'celebrate': return '축하';
    case 'end': return '마침';
  }
}
