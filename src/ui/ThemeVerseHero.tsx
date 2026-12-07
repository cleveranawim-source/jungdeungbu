import { useId } from 'react';
import type { ChurchInfo } from '../types';
import { SundayPath } from './SundayPath';
import s from './ThemeVerseHero.module.css';

export function ThemeVerseHero({ motto, loading, compact = false }: { motto?: ChurchInfo['motto']; loading: boolean; compact?: boolean }) {
  const heading = useId();
  const hero = compact ? `${s.hero} ${s.compact}` : s.hero;
  if (loading) return (
    <div className={`${hero} ${s.pending}`} aria-hidden="true">
      <div className={s.heading} />
      <div className={s.verse} />
    </div>
  );
  const title = motto?.title?.trim();
  const verse = motto?.verse?.trim();
  const subtitle = motto?.subtitle?.trim();
  const ref = motto?.ref?.trim();
  return (
    <section className={hero} aria-labelledby={heading}>
      <header className={s.heading}>
        <span className={s.art} aria-hidden="true"><SundayPath /></span>
        <div className={s.words}>
          {title && <p className={s.label}>올해 표어</p>}
          <h2 id={heading}>{title || '명지대학교교회 중등부'}</h2>
          {subtitle && <p className={s.subtitle}>{subtitle}</p>}
        </div>
      </header>
      {verse && (
        <figure className={s.verse}>
          <blockquote>{verse}</blockquote>
          {ref && <figcaption>{ref}</figcaption>}
        </figure>
      )}
    </section>
  );
}
