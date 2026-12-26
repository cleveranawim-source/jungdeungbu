import type { ReactNode } from 'react';
import s from './Card.module.css';

export type CardTone = 'default' | 'accent' | 'quiet' | 'tint' | 'community' | 'work' | 'feature';

export interface CardProps {
  /** 카드 제목(h2). 화면 제목(h1)은 Screen 이 맡는다. */
  title?: ReactNode;
  /** 다른 h2 구역 안에 들어가는 카드는 3 */
  level?: 2 | 3;
  /** default = 흰 면 / accent = 은은한 선택 면(조용한 강조) / quiet = 점선(빈 상태·개발용) */
  tone?: CardTone;
  as?: 'section' | 'article' | 'div' | 'li';
  className?: string;
  children?: ReactNode;
}

export function Card({
  title,
  level = 2,
  tone = 'default',
  as: Tag = 'section',
  className,
  children,
}: CardProps) {
  const Title = level === 3 ? 'h3' : 'h2';
  return (
    <Tag className={[s.card, tone !== 'default' && s[tone], className].filter(Boolean).join(' ')}>
      {title && <Title className={s.title}>{title}</Title>}
      <div className={s.body}>{children}</div>
    </Tag>
  );
}
