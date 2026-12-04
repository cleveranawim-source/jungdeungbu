import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { ThemeVerseHero } from '../../src/ui/ThemeVerseHero';

test('표어를 읽는 동안에는 빈 색 면만 두고 읽은 뒤에만 기본 제목을 표시한다', () => {
  const loading = renderToStaticMarkup(createElement(ThemeVerseHero, { loading: true }));
  expect(loading).toContain('aria-hidden="true"');
  expect(loading.replace(/<[^>]+>/g, '')).toBe('');
  const empty = renderToStaticMarkup(createElement(ThemeVerseHero, { loading: false }));
  expect(empty).toContain('명지대학교교회 중등부');
  expect(empty).not.toContain('<figure');
});
