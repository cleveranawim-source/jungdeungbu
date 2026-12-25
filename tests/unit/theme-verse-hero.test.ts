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

test.each([
  ['함께 지어져 가는 우리', false, true],
  ['함께지어져  가는\n우리', false, true],
  ['함께 지어져 가는 우리', true, false],
  ['함께 지어져 가는 우리 반', false, false],
] as const)('표어 "%s"와 요약 여부(%s)에 따라 손글씨를 쓰되 실제 제목은 남긴다', (title, compact, lettered) => {
  const motto = { title, subtitle: '', verse: '', ref: '' };
  const html = renderToStaticMarkup(createElement(ThemeVerseHero, { motto, compact, loading: false }));
  expect(html).toContain(title);
  expect(html.includes('class="sr-only"')).toBe(lettered);
  expect(html.includes('<svg')).toBe(lettered);
});
