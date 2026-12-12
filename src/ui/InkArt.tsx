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
  home: [home, homeSmall, 568],
  cover: [cover, coverSmall, 582],
  word: [word, wordSmall, 614],
  news: [news, newsSmall, 600],
  teacher: [teacher, teacherSmall, 582],
} as const;
export type InkScene = keyof typeof drawings;

/** 잉크선은 밤에도 밝은 종이 위에 놓는다. 그림 칸의 높이는 부모가 정한다. */
export function InkArt({ scene, priority = false }: { scene: InkScene; priority?: boolean }) {
  const [large, small, width] = drawings[scene];
  return (
    <span className={s.art} data-ink={scene} aria-hidden="true">
      <img src={large} srcSet={`${small} 360w, ${large} ${width}w`}
        sizes={priority ? '(min-width: 900px) 460px, min(84vw, 360px)' : 'auto, (max-width: 420px) 86vw, 560px'}
        fetchPriority={priority ? 'high' : 'auto'} loading={priority ? 'eager' : 'lazy'} draggable={false} alt="" />
      {scene === 'home' && (
        <svg viewBox="0 0 340 236" fill="none" stroke="currentColor">
          <path d="M238 84L308 80M274 86L301 85" />
          <path transform="translate(277 60) rotate(6) scale(.67)" strokeWidth="1.55"
            d="M-1-19L1 20M-13-7L13-8M1-19L3 20M-13-5L13-6" />
        </svg>
      )}
    </span>
  );
}
