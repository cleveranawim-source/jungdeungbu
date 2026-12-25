import { useId, type ReactNode } from 'react';
import type { ChurchInfo } from '../types';
import { Lettering } from './Lettering';
import s from './ThemeVerseHero.module.css';

export function ThemeVerseHero({
  motto, loading, compact = false, children,
}: {
  motto?: ChurchInfo['motto'];
  loading: boolean;
  compact?: boolean;
  children?: ReactNode;
}) {
  const id = useId();
  const title = motto?.title?.trim();
  const verse = motto?.verse?.trim();
  const lettered = !compact && title?.replace(/\s/g, '') === '함께지어져가는우리';
  return (
    <section className={compact ? s.compact : s.hero} aria-labelledby={loading ? undefined : id}>
      <div className={s.leaf}>
        {loading ? <div className={s.pending} aria-hidden="true" /> : (
          <header className={s.heading}>
            <h2 id={id}>
              <span className={lettered ? 'sr-only' : undefined}>{title || '명지대학교교회 중등부'}</span>
              {lettered && <Lettering />}
            </h2>
            {motto?.subtitle?.trim() && <p>{motto.subtitle}</p>}
          </header>
        )}
        {children}
      </div>
      {!loading && verse && (
        <figure className={s.verse}>
          <blockquote>{verse}</blockquote>
          {motto?.ref?.trim() && <figcaption>{motto.ref}</figcaption>}
        </figure>
      )}
    </section>
  );
}
