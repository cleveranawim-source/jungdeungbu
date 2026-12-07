import { useId, type ReactNode } from 'react';
import type { ChurchInfo } from '../types';
import s from './ThemeVerseHero.module.css';

export function ThemeVerseHero({
  motto,
  loading,
  compact = false,
  children,
}: {
  motto?: ChurchInfo['motto'];
  loading: boolean;
  compact?: boolean;
  children?: ReactNode;
}) {
  const id = useId();
  const title = motto?.title?.trim();
  const verse = motto?.verse?.trim();
  return (
    <section
      className={[s.hero, compact && s.compact].filter(Boolean).join(' ')}
      aria-labelledby={loading ? undefined : id}
    >
      {loading ? (
        <div className={s.pending} aria-hidden="true" />
      ) : (
        <header className={s.heading}>
          {title && <p className={s.label}>올해 표어</p>}
          <h2 id={id}>{title || '명지대학교교회 중등부'}</h2>
          {motto?.subtitle?.trim() && <p>{motto.subtitle}</p>}
        </header>
      )}
      {children}
      {!loading && verse && (
        <figure className={s.verse}>
          <blockquote>{verse}</blockquote>
          {motto?.ref?.trim() && <figcaption>{motto.ref}</figcaption>}
        </figure>
      )}
    </section>
  );
}
