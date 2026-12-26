import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';

const css = readFileSync('src/ui/theme.css', 'utf8');

/** `:root { … }` 블록 하나에서 `--이름: 값;` 을 읽는다(주석 제거). */
function declarations(block: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of block.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
    out[m[1]] = m[2].trim();
  }
  return out;
}

/** 밝은 모드는 첫 `:root`, 어두운 모드는 그 위에 `:root[data-theme='dark']`를 덮어쓴 결과. */
export function readTokens(source: string, mode: 'light' | 'dark'): Record<string, string> {
  const light = declarations(source.match(/^:root\s*\{([\s\S]*?)^\}/m)?.[1] ?? '');
  if (mode === 'light') return light;
  const dark = source.match(/:root\[data-theme=['"]dark['"]\]\s*\{([\s\S]*?)\}/)?.[1] ?? '';
  return { ...light, ...declarations(dark) };
}

function hex(tokens: Record<string, string>, name: string): string {
  let v = tokens[name];
  for (let i = 0; i < 5 && v?.startsWith('var('); i++) v = tokens[v.slice(4, -1).trim()];
  if (!v || !/^#[0-9a-fA-F]{6}$/.test(v)) throw new Error(`${name} 이(가) 6자리 hex 가 아니에요: ${tokens[name]}`);
  return v;
}

function luminance(h: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(h.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

const BODY: [fg: string, bg: string][] = [
  ['--ink', '--bg'], ['--ink', '--card'], ['--muted', '--bg'], ['--muted', '--card'],
  ['--accent-ink', '--accent'], ['--accent-ink', '--accent-press'], ['--accent-text', '--bg'],
  ['--accent-text', '--card'], ['--accent-text', '--accent-soft'], ['--ink', '--accent-soft'], ['--muted', '--accent-soft'],
  ['--ink', '--section-soft'], ['--accent-text', '--section-soft'], ['--accent-text', '--community-bg'],
  ['--notice-ink', '--notice-bg'], ['--danger', '--card'], ['--ok', '--card'],
  ['--danger', '--danger-soft'], ['--ink', '--danger-soft'], ['--ok', '--ok-soft'],
  ['--ink', '--card-raised'], ['--muted', '--card-raised'],
  ['--muted', '--section-soft'], ['--muted', '--community-bg'], ['--danger-ink', '--danger'],
  ['--cover-ink', '--cover-bg'], ['--cover-muted', '--cover-bg'],
  ['--section-ink', '--section-bg'], ['--selected-ink', '--selected-bg'],
  ['--selected-mark-ink', '--selected-mark'],
  ['--community-ink', '--community-bg'], ['--section-soft-ink', '--section-soft'],
];
const UI: [fg: string, bg: string][] = [['--accent', '--section-soft'], ['--accent', '--cover-bg'], ['--accent', '--card'], ['--section-soft-ink', '--card'], ['--line-strong', '--card'], ['--line-strong', '--card-raised'], ['--accent-text', '--card'], ['--cover-line', '--cover-bg'], ['--cover-focus', '--cover-bg'], ['--focus', '--card'], ['--focus', '--bg'], ['--line-strong', '--bg'], ['--selected-mark', '--selected-bg']];

// 글자와 조작이 올라가는 밝은 면 전체를 낮과 밤에 함께 검증한다.
for (const surface of ['--bg','--paper','--card','--card-raised','--section-soft','--community-bg','--accent-soft','--cover-bg','--ok-soft','--danger-soft']) {
  for (const ink of ['--ink', '--muted', '--accent-text']) BODY.push([ink, surface]);
  for (const mark of ['--focus', '--line-strong']) UI.push([mark, surface]);
}
BODY.push(['--ok','--bg'],['--danger','--bg'],['--cover-muted','--cover-bg']);
UI.push(['--cover-line','--community-bg'],['--cover-line','--section-soft'],['--cover-line','--card']);

// 새 부품에 글자·바탕을 함께 선언하면 그 쌍도 자동으로 대비 검증에 들어간다.
function pairedDeclarations(dir: string): [string, string][] {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return pairedDeclarations(path);
    if (!path.endsWith('.module.css')) return [];
    const rules = readFileSync(path, 'utf8').matchAll(/\{([^{}]*)\}/g);
    const pairs: [string, string][] = [];
    for (const [, body] of rules) {
      const fg = body.match(/(?:^|;)\s*color:\s*var\((--[\w-]+)\)/)?.[1];
      const bg = body.match(/(?:^|;)\s*background(?:-color)?:\s*var\((--[\w-]+)\)/)?.[1];
      if (fg && bg) pairs.push([fg, bg]);
    }
    return pairs;
  });
}
BODY.push(...pairedDeclarations('src'));
BODY.push(['--ink', '--underline']);
const artSurfaces = ['--sky', '--mint', '--lemon', '--marker', '--white', '--stamp', '--curl', '--edge'];
for (const paper of artSurfaces) BODY.push(['--pen', paper]);

function failures(mode: 'light' | 'dark', pairs: [string, string][], min: number): string[] {
  const t = readTokens(css, mode);
  return pairs
    .map(([fg, bg]) => [fg, bg, contrast(hex(t, fg), hex(t, bg))] as const)
    .filter(([, , r]) => r < min)
    .map(([fg, bg, r]) => `${fg} / ${bg} = ${r.toFixed(2)}`);
}

test.each(['light', 'dark'] as const)('%s 모드 글자 대비 4.5 이상', (mode) => {
  expect(failures(mode, BODY, 4.5)).toEqual([]);
});

test.each(['light', 'dark'] as const)('%s 모드 선·장식 대비 3 이상', (mode) => {
  expect(failures(mode, UI, 3)).toEqual([]);
});

test.each(['light', 'dark'] as const)('%s 모드의 고정 그림 종이 위 초점 대비 3 이상', (mode) => {
  expect(failures(mode, artSurfaces.map(paper => ['--focus-art', paper]), 3)).toEqual([]);
});

test('햇살 시절 토큰이 지워졌다', () => {
  for (const t of ['--sun', '--sun-halo', '--dur-slow']) expect(css).not.toContain(`${t}:`);
});

test('하늘 형광펜과 먹색 모눈에도 원화의 종이 색은 유지한다', () => {
  const light = readTokens(css, 'light');
  const dark = readTokens(css, 'dark');
  expect(light['--bg']).toBe('#F0FAFF');
  expect(light['--accent']).toBe('#0B4048');
  expect(light['--sky']).toBe('#76DDFF');
  expect(light['--marker']).toBe('#F1FF53');
  expect(dark['--bg']).toBe('#202120');
  expect(dark['--paper']).toBe('#2B2B29');
  expect(dark['--sky']).toBe(light['--sky']);
  expect(dark['--pen']).toBe(light['--pen']);
  expect(dark['--selected-bg']).not.toBe(dark['--accent']);
});

test('밤의 손글씨는 밝은 형광선 위에 먹색 외곽선을 두어 대비를 유지한다', () => {
  const art = readFileSync('src/ui/Lettering.tsx', 'utf8');
  expect(art).toContain('fill="var(--marker)"');
  expect(art).toContain('stroke="var(--pen)" strokeWidth="var(--letter-outline)"');
  const dark = readTokens(css, 'dark');
  expect(dark['--marker']).toBe('#F1FF53');
  expect(Number(dark['--letter-outline'])).toBeGreaterThan(8);
  expect(failures('dark', [['--ink', '--pen'], ['--pen', '--marker']], 4.5)).toEqual([]);
});

test('제목과 본문은 번들 프리텐다드, 제목 굵기는 850·900', () => {
  const light = readTokens(css, 'light');
  expect(light['--font-display']).toBe('var(--font-body)');
  expect(light['--font-body']).toMatch(/^"Pretendard Variable", "Pretendard"/);
  expect(light['--weight-heading']).toBe('850');
  expect(light['--weight-display']).toBe('900');
  expect(css).not.toContain('Jua');
});

test('밤 주보 열기와 안내 머리는 하늘색 그림과 구분되고 글자가 읽힌다', () => {
  const night = readTokens(css, 'dark');
  expect(contrast(hex(night, '--sky'), hex(night, '--pen'))).toBeGreaterThanOrEqual(3);
  expect(contrast(hex(night, '--white'), hex(night, '--pen'))).toBeGreaterThanOrEqual(4.5);
});
