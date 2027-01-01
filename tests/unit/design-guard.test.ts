import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? files(p) : [p];
  });
}

/** 패턴이 나오는 곳을 "경로:줄" 목록으로 돌려준다. */
function hits(paths: string[], pattern: RegExp): string[] {
  return paths.flatMap((p) =>
    readFileSync(p, 'utf8')
      .split('\n')
      .flatMap((line, i) => (pattern.test(line) ? [`${p}:${i + 1}`] : [])),
  );
}

const src = files('src');

test('햇살 장식과 Jua 가 남지 않는다', () => {
  expect(hits(src, /Sunrise|var\(--sun|Jua|--dur-slow/)).toEqual([]);
});

test('모듈 CSS 에 hex·rgb 색이 없다(색은 theme.css 토큰으로만)', () => {
  expect(hits(src.filter((p) => p.endsWith('.module.css')), /#[0-9a-fA-F]{3,8}\b|\brgba?\(/i)).toEqual([]);
});

/** CSS 모듈에서 `.이름 { … }` 블록 하나를 꺼낸다. */
function rule(path: string, selector: string): string {
  const css = readFileSync(path, 'utf8');
  const m = css.match(new RegExp(`^\\${selector}\\s*\\{([^}]*)\\}`, 'm'));
  if (!m) throw new Error(`${path} 에 ${selector} 규칙이 없어요`);
  return m[1];
}

test('구역 제목과 큰 숫자는 제목 글꼴(SUITE), 본문은 프리텐다드', () => {
  const base = readFileSync('src/ui/base.css', 'utf8');
  expect(base).toMatch(/h1,\s*h2\s*\{[^}]*font-family:\s*var\(--font-display\)/);
  expect(base).toMatch(/body\s*\{[^}]*font-family:\s*var\(--font-body\)/);
  expect(rule('src/sheet/Sheet.module.css', '.totalBox > strong')).toContain('var(--font-display)');
});

test('머리 그림은 넉 장, 꾸밈으로만 쓰고 이전 그림·글꼴은 배포하지 않는다', () => {
  const mast = readFileSync('src/ui/Mast.tsx', 'utf8');
  expect(mast).toContain('aria-hidden="true"');
  expect(mast).toContain('alt=""');
  expect(mast).toContain('srcSet=');
  expect(mast).not.toMatch(/https?:/);
  for (const scene of ['wall', 'hang', 'print', 'walk']) {
    expect(statSync(`src/assets/art/${scene}-small.webp`).size).toBeLessThan(65000);
    expect(statSync(`src/assets/art/${scene}.webp`).size).toBeLessThan(155000);
  }
  // 예배 화면의 여는 말씀 그림과 순서 그림 아홉 장: 넘길 때마다 한 장씩 받으므로 가볍게
  for (const scene of ['open', 'praise', 'creed', 'pray', 'offer', 'word', 'listen', 'news', 'cheer', 'together']) {
    expect(statSync(`src/assets/order/${scene}.webp`).size, scene).toBeLessThan(90000);
  }
  // 제목 글꼴은 한 굵기만 묶어 싣는다
  expect(statSync('src/assets/fonts/SUITE-ExtraBold.woff2').size).toBeLessThan(200000);
  // 2026년의 그림(낙서부·돌문)과 넘겨 보는 주보는 화면에서 내렸다. 인쇄용 주보만 제 그림을 갖고 있다.
  for (const gone of ['src/ui/InkArt.tsx', 'src/ui/BulletinView.tsx', 'src/ui/AttendanceDoor.tsx', 'src/ui/useFacePager.ts', 'src/assets/cover.webp']) {
    expect(existsSync(gone), gone).toBe(false);
  }
  expect(existsSync('src/print/cover.webp')).toBe(true);
  expect(hits(src.filter(p => /\.(css|tsx?)$/.test(p) && !p.startsWith('src/print/')), /InkArt|Lettering|ArchMark|--tape-texture/)).toEqual([]);
  expect(readFileSync('package.json', 'utf8')).not.toContain('gowun-batang');
  expect(hits(src.filter(p => /\.(css|tsx?)$/.test(p)), /Gowun|고운바탕|--gold|--illustration|\bAtlas\b|--map-/)).toEqual([]);
});

test('화면 전환은 짧고 단순하다: 0.25초 이하, 그림이 화면을 덮지 않는다', () => {
  const theme = readFileSync('src/ui/theme.css', 'utf8');
  const base = Number(theme.match(/--dur-base:\s*(\d+)ms/)?.[1]);
  expect(base).toBeLessThanOrEqual(250);
  const shell = readFileSync('src/ui/Shell.module.css', 'utf8');
  expect(rule('src/ui/Shell.module.css', '.screen')).toContain('var(--dur-base)');
  expect(shell).not.toMatch(/view-transition|clip-path|scale\(/);
  expect(hits(src.filter(p => /\.tsx?$/.test(p)), /startViewTransition/)).toEqual([]);
});

test('움직임 줄이기를 켜면 모든 움직임이 멈춘다', () => {
  const base = readFileSync('src/ui/base.css', 'utf8');
  expect(base).toMatch(/prefers-reduced-motion: reduce[\s\S]*animation: none !important;[\s\S]*transition: none !important;/);
  const motion = readFileSync('src/ui/motion.ts', 'utf8');
  // 스크립트로 거는 움직임은 하나하나 설정을 확인한다
  for (const name of ['useReveal', 'settleItems', 'stamp', 'nod']) {
    const body = motion.slice(motion.indexOf(`export function ${name}`));
    expect(body.slice(0, body.indexOf('\n}\n')), name).toContain('reducedMotion()');
  }
});

test('모든 모듈 CSS가 선언된 토큰만 참조한다', () => {
  const declared = new Set([...readFileSync('src/ui/theme.css', 'utf8').matchAll(/(--[\w-]+)\s*:/g)].map(m => m[1]));
  // EditorBar가 측정해 선언하는 --toast-lift 같은 런타임 CSS 변수도 확인해요.
  for (const path of src.filter(p => /\.tsx?$/.test(p))) {
    for (const match of readFileSync(path, 'utf8').matchAll(/\.style\.setProperty\(['"](--[\w-]+)['"]/g)) declared.add(match[1]);
  }
  const paths = src.filter(p => p.endsWith('.module.css'));
  for (const path of paths) {
    const used = [...readFileSync(path, 'utf8').matchAll(/var\((--[\w-]+)/g)].map(m => m[1]);
    expect(used.filter(token => !declared.has(token)), path).toEqual([]);
  }
});


test('새 구역 머리는 배경에 맞는 글자색을 쓴다', () => {
  const card = readFileSync('src/ui/Card.module.css', 'utf8');
  expect(card).toMatch(/background:\s*var\(--community-bg\);\s*color:\s*var\(--community-ink\)/);
  expect(card).toMatch(/background:\s*var\(--section-soft\);\s*color:\s*var\(--section-soft-ink\)/);
});
test('화면에는 자물쇠 아이콘을 쓰지 않는다', () => {
  expect(hits(src.filter(p => p.endsWith('.tsx')), /name=["']lock["']/)).toEqual([]);
  expect(readFileSync('src/ui/icons.tsx', 'utf8')).not.toMatch(/\block\s*:/);
});
