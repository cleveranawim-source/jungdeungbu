import home from '../assets/home.webp';
import homeSmall from '../assets/home-small.webp';
import cover from '../assets/cover.webp';
import coverSmall from '../assets/cover-small.webp';
import word from '../assets/word.webp';
import wordSmall from '../assets/word-small.webp';
import news from '../assets/news.webp';
import newsSmall from '../assets/news-small.webp';
import teacher from '../assets/teacher.webp';
import teacherSmall from '../assets/teacher-small.webp';
import prayer from '../assets/prayer.webp';
import prayerSmall from '../assets/prayer-small.webp';
import guide from '../assets/guide.webp';
import guideSmall from '../assets/guide-small.webp';
import welcome from '../assets/welcome.webp';
import welcomeSmall from '../assets/welcome-small.webp';
import s from './InkArt.module.css';

// 큰 판, 작은 판, 폭 560px인 큰 판의 원본 높이
const drawings = {
  home: [home, homeSmall, 401],
  cover: [cover, coverSmall, 405],
  word: [word, wordSmall, 380],
  news: [news, newsSmall, 377],
  teacher: [teacher, teacherSmall, 357],
  prayer: [prayer, prayerSmall, 400],
  guide: [guide, guideSmall, 366],
  welcome: [welcome, welcomeSmall, 393],
} as const;
export type InkScene = keyof typeof drawings;

/** 잉크선은 밤에도 밝은 종이 위에 놓는다. 그림 칸의 높이는 부모가 정한다. */
export function InkArt({ scene, priority = false }: { scene: InkScene; priority?: boolean }) {
  const [large, small, height] = drawings[scene];
  return (
    <span className={s.art} data-ink={scene} aria-hidden="true">
      <img width={560} height={height} src={large} srcSet={`${small} 360w, ${large} 560w`}
        sizes={priority ? '(min-width: 900px) 460px, min(84vw, 360px)' : 'auto, (max-width: 420px) 86vw, 560px'}
        fetchPriority={priority ? 'high' : 'auto'} loading={priority ? 'eager' : 'lazy'} draggable={false} alt="" />
      {scene === 'home' && (
        <svg viewBox="0 0 560 400" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
          <path d="M392 258l-1 23m-7-15 15-1m-23 18 42-2" />
        </svg>
      )}
    </span>
  );
}
