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
  ['--section-ink', '--section-bg'],
    ['--community-ink', '--community-bg'], ['--section-soft-ink', '--section-soft'],
];
const UI: [fg: string, bg: string][] = [['--accent', '--section-soft'], ['--accent', '--card'], ['--section-soft-ink', '--card'], ['--line-strong', '--card'], ['--line-strong', '--card-raised'], ['--accent-text', '--card'], ['--cover-line', '--cover-bg'], ['--cover-focus', '--cover-bg'], ['--focus', '--card'], ['--focus', '--bg'], ['--line-strong', '--bg']];

// 글자와 조작이 올라가는 밝은 면 전체를 낮과 밤에 함께 검증한다.
for (const surface of ['--bg','--paper','--card','--card-raised','--section-soft','--community-bg','--accent-soft','--soft','--ok-soft','--danger-soft']) {
  for (const ink of ['--ink', '--muted', '--accent-text']) BODY.push([ink, surface]);
  for (const mark of ['--focus', '--line-strong']) UI.push([mark, surface]);
}
BODY.push(['--ok','--bg'],['--danger','--bg'],['--cover-muted','--cover-bg']);

// 새 부품에 글자·바탕을 함께 선언하면 그 쌍도 자동으로 대비 검증에 들어간다.
function pairedDeclarations(dir: string): [string, string][] {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return pairedDeclarations(path);
    // 인쇄용 종이는 제 색을 따로 갖는다(아래 시험이 따로 본다)
    if (!path.endsWith('.module.css') || path.startsWith(join('src', 'print'))) return [];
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
// 그림 머리 위의 글자와 노란 알약(기도 단추·새 친구), 형광펜 위의 글자
BODY.push(['--cover-accent', '--cover-bg'], ['--bubble-ink', '--bubble'], ['--accent-text', '--mark'], ['--ink', '--mark'],
  ['--accent-text', '--soft'], ['--ink', '--soft'], ['--muted', '--soft'], ['--bg', '--ink'], ['--bg', '--accent-text']);
UI.push(['--edge', '--bg'], ['--edge', '--card']);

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

test('예배 화면의 유리(조작 줄·알림): 가장 밝은 슬라이드 위에서도 흰 글자 대비 4.5 이상', () => {
  const t = readTokens(css, 'light');
  const glass = t['--stage-glass'];
  expect(glass).toMatch(/^#[0-9a-fA-F]{8}$/);
  // 뒤가 비치므로 가장 불리한 바탕(흰 슬라이드) 위에 겹친 색으로 잰다
  const alpha = parseInt(glass.slice(7, 9), 16) / 255;
  const over = '#' + [1, 3, 5].map((i) => Math.round(parseInt(glass.slice(i, i + 2), 16) * alpha + 255 * (1 - alpha)).toString(16).padStart(2, '0')).join('');
  expect(contrast(hex(t, '--stage-outline'), over)).toBeGreaterThanOrEqual(4.5);
  // 예배 화면은 밤에도 같은 색이다
  expect(readTokens(css, 'dark')['--stage-glass']).toBe(glass);
});

test('햇살 시절 토큰이 지워졌다', () => {
  for (const t of ['--sun', '--sun-halo', '--dur-slow']) expect(css).not.toContain(`${t}:`);
});

test('하늘: 파란 잉크와 노란 햇빛, 그림 머리는 밤에도 밝다', () => {
  const light = readTokens(css, 'light');
  const dark = readTokens(css, 'dark');
  expect(light['--bg']).toBe('#FBFDFF');
  expect(light['--ink']).toBe('#10214F');
  expect(light['--accent']).toBe('#1B45CF');
  expect(light['--cover-bg']).toBe('#E3EEFF');
  expect(light['--bubble']).toBe('#FFE45C');
  expect(dark['--bg']).toBe('#0E1836');
  // 밤에는 채운 단추가 노랑, 글자 강조는 밝은 파랑
  expect(dark['--accent']).toBe('#FFE45C');
  expect(dark['--accent-text']).toBe('#9DB8FF');
  // 그림이 밝아서 머리 면과 그 위의 글자는 밤에도 그대로
  for (const token of ['--cover-bg', '--cover-ink', '--cover-accent', '--bubble', '--bubble-ink']) {
    expect(dark[token], token).toBe(light[token]);
  }
});

test('인쇄용 주보의 종이 색은 화면 색과 따로, 승인된 그대로 둔다', () => {
  const paper = declarations(css.match(/\[data-paper\]\s*\{([\s\S]*?)\}/)?.[1] ?? '');
  expect(paper['--pen']).toBe('#172529');
  expect(paper['--sky']).toBe('#76DDFF');
  expect(paper['--marker']).toBe('#F1FF53');
  expect(paper['--font-display']).toBe('var(--font-body)');
  expect(contrast(paper['--pen'], '#FFFFFF')).toBeGreaterThanOrEqual(4.5);
  expect(readFileSync('src/print/Paper.tsx', 'utf8')).toContain('data-paper');
  expect(readFileSync('src/print/InfoPaper.tsx', 'utf8')).toContain('data-paper');
  const light = readTokens(css, 'light');
  expect(light['--print-pure']).toBe('#FFFFFF');
});

test('제목은 SUITE 800, 본문은 번들 프리텐다드', () => {
  const light = readTokens(css, 'light');
  expect(light['--font-display']).toBe('"SUITE", var(--font-body)');
  expect(light['--font-body']).toMatch(/^"Pretendard Variable", "Pretendard"/);
  expect(light['--weight-heading']).toBe('800');
  expect(css).toMatch(/@font-face\s*\{[^}]*font-family:\s*"SUITE"[^}]*font-display:\s*swap/);
  expect(css).not.toContain('Jua');
});
