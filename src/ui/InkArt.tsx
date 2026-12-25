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
import s from './InkArt.module.css';

const drawings = {
  home: [home, homeSmall],
  cover: [cover, coverSmall],
  word: [word, wordSmall],
  news: [news, newsSmall],
  teacher: [teacher, teacherSmall],
} as const;
export type InkScene = keyof typeof drawings;

/** 잉크선은 밤에도 밝은 종이 위에 놓는다. 그림 칸의 높이는 부모가 정한다. */
export function InkArt({ scene, priority = false }: { scene: InkScene; priority?: boolean }) {
  const [large, small] = drawings[scene];
  return (
    <span className={s.art} data-ink={scene} aria-hidden="true">
      <img src={large} srcSet={`${small} 360w, ${large} 560w`}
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
