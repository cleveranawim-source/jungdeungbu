// 예배 화면(docs/intent/worship-screen.md): 악보 그림을 올리면 가락 두 줄과 가사가 한 화면인 찬양 화면이 만들어지고,
// 주일의 예배 순서에 넣어 예배실에서 처음부터 끝까지 넘긴다. 악보는 로그인한 담당자에게만 열린다.
// 악보는 지어낸 그림이다(오선·마디줄·음표·가사 자리의 네모).
import { deflateSync } from 'node:zlib';
import { expect, test, type Page } from '@playwright/test';
import { collection, doc, getDocs, setDoc } from 'firebase/firestore';
import { nearestSunday, toDateId } from '../../src/lib/dates';
import { EMPTY_CHURCH_INFO } from '../../src/types';
import { closeVisitors, loginAsEmu, openVisitor } from './helpers';
import { clear, readRaw, seed, seedAdmin } from './seed';

const ADMIN = 'worship-admin@example.com';
const SUNDAY = toDateId(nearestSunday(new Date()));

/** 회색조 그림을 PNG 로(시험 안에서만 쓰는 작은 부호기) */
function png(w: number, h: number, gray: Uint8Array): Buffer {
  const table = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (buf: Buffer) => { let c = 0xffffffff; for (const b of buf) c = table[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const sum = Buffer.alloc(4); sum.writeUInt32BE(crc(body));
    return Buffer.concat([len, body, sum]);
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 0;
  const raw = Buffer.alloc((w + 1) * h);
  for (let y = 0; y < h; y++) Buffer.from(gray.buffer, y * w, w).copy(raw, y * (w + 1) + 1);
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

/** 네 줄짜리 악보 한 장: 줄마다 마디 넷 → 반으로 나뉘어 조각 여덟, 화면 네 장 */
function sheetPng(): Buffer {
  const W = 900; const H = 780; const GAP = 12; const L = 50; const R = 850;
  const px = new Uint8Array(W * H).fill(255);
  const rect = (x: number, y: number, w: number, h: number) => {
    for (let yy = y; yy < Math.min(H, y + h); yy++) px.fill(0, yy * W + x, yy * W + Math.min(W, x + w));
  };
  rect(300, 20, 300, 36);
  for (let i = 0; i < 4; i++) {
    const top = 110 + i * 170;
    for (let k = 0; k < 5; k++) rect(L, top + k * GAP, R - L + 1, 1);
    for (const f of [0.25, 0.5, 0.75, 1]) rect(Math.round(L + (R - L) * f), top, 2, 4 * GAP + 1);
    rect(L + 20, top - 30, 18, 14);
    for (const x of [140, 330, 560, 760]) { rect(x - 14, top + 4 * GAP - 5, 14, 10); rect(x, top, 2, 4 * GAP + 1); }
    for (let x = L + 10; x < R - 20; x += 26) rect(x, top + 4 * GAP + 34, 18, 20);
  }
  return png(W, H, px);
}

/**
 * 지어낸 PDF(쪽마다 그리기 명령을 손으로 적는다). 글꼴은 넣지 않는다(기본 Helvetica).
 * 파워포인트에서 「PDF로 저장」한 파일 대신 쓴다.
 */
function pdf(pages: string[]): Buffer {
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Kids [${pages.map((_, i) => `${4 + i * 2} 0 R`).join(' ')}] /Count ${pages.length} >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    ...pages.flatMap((content, i) => [
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 960 540] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + i * 2} 0 R >>`,
      `<< /Length ${Buffer.byteLength(content)} >>\nstream\n${content}\nendstream`,
    ]),
  ];
  let out = '%PDF-1.4\n';
  const at: number[] = [];
  objs.forEach((o, i) => { at.push(Buffer.byteLength(out)); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = Buffer.byteLength(out);
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${at.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}
const words = (text: string, color = '0 0 0') => `${color} rg BT /F1 64 Tf 80 300 Td (${text}) Tj ET`;
const bar = '0 0 0 rg 80 120 760 24 re f';

test.afterEach(closeVisitors);

test.beforeEach(async () => {
  await clear();
  await seedAdmin(ADMIN);
  await seed(async (db) => {
    await setDoc(doc(db, 'bulletins', SUNDAY), {
      date: SUNDAY, published: true, sermonTitle: '함께 짓는 집', scripture: '에베소서 2장 19-22절', hymns: [],
      order: [
        { type: '경배와 찬양', title: '', detail: '찬양팀' },
        { type: '설교', title: '', detail: '고하람 목사님' },
        { type: '찬송', title: '', detail: '다함께', standing: true },
      ],
    });
  });
});

test('악보 그림을 올려 곡을 만들고, 예배 순서에 넣어 예배 화면에서 넘긴다', async ({ page, browser }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1280, height: 720 });
  await loginAsEmu(page, ADMIN, '한이솔');

  // 1. 곡 보관함: 파일만 올리면 끝
  await page.goto('#/t/admin/songs');
  await expect(page.getByRole('heading', { name: '곡 보관함' })).toBeVisible();
  await page.locator('[data-file-pick]').setInputFiles({ name: '지어낸_찬양.png', mimeType: 'image/png', buffer: sheetPng() });
  await expect(page.getByText('악보에서 새로 만든 화면').first()).toBeVisible({ timeout: 30_000 });
  const song = page.getByRole('button', { name: /지어낸 찬양/ });
  await expect(song).toContainText('4장');
  await song.click();
  await expect(page.getByRole('list', { name: '지어낸 찬양 화면 4장' }).getByRole('img', { name: '4번째 장' })).toBeVisible();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/songs.png`, fullPage: true });

  // 저장된 것: 관리자만 읽는 decks 문서와 그 아래의 그림 네 장(주보·학생 문서에는 아무것도 없다)
  let deckId = '';
  await seed(async (db) => {
    const decks = await getDocs(collection(db, 'decks'));
    expect(decks.size).toBe(1);
    deckId = decks.docs[0].id;
    expect(decks.docs[0].data()).toMatchObject({ kind: 'song', title: '지어낸 찬양', pages: 4, made: 'sheet', ready: true });
    expect((await getDocs(collection(db, 'decks', deckId, 'slides'))).size).toBe(4);
  });

  // 2. 예배 화면 준비: 순서에 곡을 넣는다(넣는 대로 저장)
  await page.goto('#/t/admin/worship');
  await expect(page.getByText('게시된 주보의 예배 순서예요.')).toBeVisible();
  const praise = page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: '경배와 찬양' }) });
  await praise.getByRole('button', { name: '곡 넣기' }).click();
  await praise.getByRole('button', { name: /지어낸 찬양/ }).click();
  await expect(praise.getByRole('list', { name: '경배와 찬양에 넣은 곡' })).toContainText('지어낸 찬양');
  await expect.poll(async () => (await readRaw(`worshipPlans/${SUNDAY}`))?.rows).toEqual([{ key: '경배와 찬양#0', deckIds: [deckId] }]);
  // 표지 + 순서 셋 + 곡 넷 + 마침
  await expect(page.getByText('9장', { exact: true })).toBeVisible();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/worship-admin.png`, fullPage: true });

  // 3. 예배 화면: 처음부터 끝까지 넘긴다
  await page.getByRole('link', { name: '예배 화면 열기' }).click();
  await expect(page).toHaveURL(new RegExp(`#/t/show/${SUNDAY}$`));
  const stage = page.getByRole('img').first();
  await expect(page.getByText('1 / 9')).toBeVisible();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/show-cover.png` });
  await page.keyboard.press('ArrowRight');
  await expect(stage).toHaveAccessibleName(/경배와 찬양/);
  await page.keyboard.press('Space');
  await expect(stage).toHaveAccessibleName(/지어낸 찬양.*1/);
  // 곡의 그림이 실제로 그려졌다(검은 잉크만 남은 그림 + 우리 배경)
  const ink = stage.locator('img');
  await expect(ink).toBeVisible();
  await expect.poll(() => ink.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/show-song.png` });
  await expect(stage).toContainText('지어낸 찬양');
  await page.keyboard.press('PageDown');
  await expect(stage).toHaveAccessibleName(/지어낸 찬양.*2/);
  await page.keyboard.press('ArrowLeft');
  await expect(stage).toHaveAccessibleName(/지어낸 찬양.*1/);
  // 조작 줄: 손을 움직이거나 화면을 눌러 넘길 때는 올라오지 않는다(가사를 가리지 않게)
  const bar = page.getByRole('toolbar', { name: '예배 화면 조작' });
  await page.mouse.move(640, 300);
  await page.waitForTimeout(300);
  await expect(bar).toHaveCSS('opacity', '0');
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/show-still.png` });
  await page.mouse.click(900, 300);
  await expect(stage).toHaveAccessibleName(/지어낸 찬양.*2/);
  await page.waitForTimeout(300);
  await expect(bar).toHaveCSS('opacity', '0');
  await page.keyboard.press('ArrowLeft');
  // 화면 아래 가장자리로 내리면 올라온다. 단추의 이름은 마우스를 올리면 보인다
  await page.mouse.move(640, 700, { steps: 5 });
  await expect(bar).toHaveCSS('opacity', '1');
  await page.getByRole('button', { name: '전체 화면' }).hover();
  await expect(page.getByRole('tooltip', { name: '전체 화면' })).toBeVisible();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/show-bar.png` });
  // 조작 줄의 단추를 마우스로 누른 뒤에도 조작 줄은 사라지고, 스페이스는 그 단추가 아니라 다음 장으로 넘긴다
  await page.getByRole('button', { name: '화면 가리기' }).click();
  await expect(stage).toHaveAccessibleName('화면을 가렸어요');
  await page.getByRole('button', { name: '다시 보이기' }).click();
  await expect(stage).toHaveAccessibleName(/지어낸 찬양.*1/);
  await expect(bar).toHaveCSS('opacity', '0');
  await page.keyboard.press('Space');
  await expect(stage).toHaveAccessibleName(/지어낸 찬양.*2/);
  await page.keyboard.press('ArrowLeft');
  await page.waitForTimeout(300);
  await expect(bar).toHaveCSS('opacity', '0');
  await page.mouse.move(640, 690, { steps: 5 });
  // 순서 목록으로 건너뛰기
  await page.getByRole('button', { name: '순서' }).click();
  if (process.env.SHOTS) { await page.waitForTimeout(300); await page.screenshot({ path: `${process.env.SHOTS}/show-panel.png` }); }
  await page.getByRole('navigation', { name: '예배 순서' }).getByRole('button', { name: /설교/ }).click();
  await expect(stage).toHaveAccessibleName(/설교/);
  await expect(page.getByText('7 / 9')).toBeVisible();
  await page.keyboard.press('End');
  await expect(stage).toContainText('다음 주일에 만나요');
  // 화면 가리기
  await page.keyboard.press('b');
  await expect(stage).toHaveAccessibleName('화면을 가렸어요');
  await page.keyboard.press('b');

  // 4. 로그인하지 않은 사람: 같은 주소로 와도 예배 화면이 아니라 로그인 화면이다. 학생 주보에도 악보는 없다.
  const visitor = await openVisitor(browser, `#/t/show/${SUNDAY}`);
  await expect(visitor.page.getByRole('button', { name: '에뮬레이터 로그인' })).toBeVisible();
  await expect(visitor.page.getByText('지어낸 찬양')).toHaveCount(0);
  await visitor.page.goto('#/');
  await expect(visitor.page.getByRole('table', { name: '예배 순서' })).toBeVisible();
  await expect(visitor.page.getByText('지어낸 찬양')).toHaveCount(0);

  // 5. 끝내기: 나가기는 한 번 더 묻고(예배 중에 잘못 눌러도 화면이 바뀌지 않는다), 로그아웃하면 이 컴퓨터에 로그인이 남지 않는다
  await page.mouse.move(640, 700, { steps: 5 });
  await page.getByRole('button', { name: '나가기' }).click();
  const leave = page.getByRole('dialog', { name: '예배 화면 끝내기' });
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/show-leave.png` });
  await leave.getByRole('button', { name: '계속 보기' }).click();
  await expect(leave).toHaveCount(0);
  await expect(stage).toContainText('다음 주일에 만나요');
  await page.mouse.move(640, 690, { steps: 5 });
  await page.getByRole('button', { name: '나가기' }).click();
  await leave.getByRole('button', { name: '로그아웃하고 끝내기' }).click();
  await expect(page.getByRole('button', { name: '에뮬레이터 로그인' })).toBeVisible();
});

test('곡 제목을 고치고, 지우면 예배 준비에서 「지워진 곡」으로 알려 뺄 수 있다', async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1280, height: 720 });
  await loginAsEmu(page, ADMIN, '한이솔');
  await page.goto('#/t/admin/worship');
  const praise = page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: '경배와 찬양' }) });
  // 보관함에 없는 곡은 그 자리에서 올려 바로 넣는다
  await praise.getByRole('button', { name: '곡 넣기' }).click();
  await praise.locator('[data-file-pick]').setInputFiles({ name: '새 노래.png', mimeType: 'image/png', buffer: sheetPng() });
  await expect(praise.getByRole('list', { name: '경배와 찬양에 넣은 곡' })).toContainText('새 노래', { timeout: 30_000 });

  await page.goto('#/t/admin/songs');
  await page.getByRole('button', { name: /새 노래/ }).click();
  await page.getByLabel('곡 제목').fill('새 노래로 찬양');
  await page.getByRole('button', { name: '제목 고치기' }).click();
  await expect(page.getByRole('button', { name: /새 노래로 찬양/ })).toBeVisible();
  await page.getByRole('button', { name: '이 곡 지우기' }).click();
  await page.getByRole('button', { name: '지우기', exact: true }).click();
  await expect(page.getByText('아직 올린 곡이 없어요')).toBeVisible();
  await seed(async (db) => { expect((await getDocs(collection(db, 'decks'))).size).toBe(0); });

  await page.goto('#/t/admin/worship');
  const chip = praise.getByRole('list', { name: '경배와 찬양에 넣은 곡' });
  await expect(chip).toContainText('지워진 곡');
  await chip.getByRole('button', { name: '지워진 곡 빼기' }).click();
  await expect(chip).toHaveCount(0);
});

test('설교 자료(PDF)를 올려 설교 순서에 잇고, 바꾸고, 연결이 끊겨도 넘긴다', async ({ page, context }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1280, height: 720 });
  await loginAsEmu(page, ADMIN, '한이솔');
  await page.goto('#/t/admin/worship');
  const sermon = page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: '설교' }) });
  // 주보와 같은 줄: 비어 있던 설교 줄에 설교 제목이 나온다
  await expect(sermon).toContainText('함께 짓는 집');

  // 1. 올리면 설교 순서에 이어진다
  await sermon.locator('[data-file-pick]').setInputFiles({ name: '1월 첫 주 설교.pdf', mimeType: 'application/pdf', buffer: pdf([words('Sermon one'), words('Sermon two')]) });
  await expect(sermon.getByText('1월 첫 주 설교')).toBeVisible({ timeout: 40_000 });
  await expect(sermon).toContainText('2장');
  let first = '';
  await expect.poll(async () => { first = String((await readRaw(`worshipPlans/${SUNDAY}`))?.sermonDeckId ?? ''); return first; }).not.toBe('');
  expect(await readRaw(`decks/${first}`)).toMatchObject({ kind: 'sermon', date: SUNDAY, pages: 2, look: 'plain', made: 'pages', ready: true });
  // 표지 + 순서 셋 + 설교 자료 둘 + 마침
  await expect(page.getByText('7장', { exact: true })).toBeVisible();

  // 2. 다른 파일로 바꾸면 앞의 자료는 지워진다(설교 자료는 쌓아 두지 않는다)
  await sermon.locator('[data-file-pick]').setInputFiles({ name: '고친 설교.pdf', mimeType: 'application/pdf', buffer: pdf([words('A'), words('B'), words('C')]) });
  await expect(sermon.getByText('고친 설교')).toBeVisible({ timeout: 40_000 });
  await expect(sermon).toContainText('3장');
  await seed(async (db) => {
    const decks = await getDocs(collection(db, 'decks'));
    expect(decks.docs.map((d) => d.data().title)).toEqual(['고친 설교']);
    expect((await getDocs(collection(db, 'decks', first, 'slides'))).size).toBe(0);
  });

  // 3. 예배 화면: 설교 줄에 제목이 나오고, 이어서 설교 자료가 나온다
  await page.getByRole('link', { name: '예배 화면 열기' }).click();
  const stage = page.getByRole('img').first();
  await expect(page.getByText('1 / 8')).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(stage).toHaveAccessibleName(/설교 함께 짓는 집/);
  await page.keyboard.press('ArrowRight');
  await expect(stage).toHaveAccessibleName(/고친 설교 1\/3/);
  const shown = stage.locator('img');
  await expect.poll(() => shown.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);

  // 4. 받아 둔 뒤에는 연결이 끊겨도 넘긴다. 앱의 오프라인 띠는 예배실 화면을 가리지 않고,
  //    조작 줄이 숨어 있어도 구석의 작은 알림이 알린다
  await context.setOffline(true);
  await expect(page.getByRole('toolbar', { name: '예배 화면 조작' })).toHaveCSS('opacity', '0');
  await expect(page.getByText('연결이 끊겼어요')).toBeVisible();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/show-offline.png` });
  await expect(page.getByText('지금은 오프라인이에요')).toBeHidden();
  await page.keyboard.press('ArrowRight');
  await expect(stage).toHaveAccessibleName(/고친 설교 2\/3/);
  await expect.poll(() => stage.locator('img').evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
  await context.setOffline(false);

  // 5. 빼면 자료도 지워진다
  await page.goto('#/t/admin/worship');
  await sermon.getByRole('button', { name: '설교 자료 빼기' }).click();
  await sermon.getByRole('button', { name: '빼고 지우기' }).click();
  await expect(sermon.getByText('고친 설교')).toHaveCount(0);
  await expect(page.getByText('설교 자료를 뺐어요').first()).toBeVisible();
  await seed(async (db) => { expect((await getDocs(collection(db, 'decks'))).size).toBe(0); });
  expect((await readRaw(`worshipPlans/${SUNDAY}`))?.sermonDeckId).toBeNull();
});

test('받은 PPT(PDF)로 올린 곡: 검은 글은 우리 배경 위의 잉크로, 흰 글이 있는 쪽은 사라지지 않게 올린 모습 그대로', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1280, height: 720 });
  await loginAsEmu(page, ADMIN, '한이솔');
  await page.goto('#/t/admin/songs');
  const jobs = page.getByRole('list', { name: '올리는 파일' });

  await page.locator('[data-file-pick]').setInputFiles({ name: '검은 글.pdf', mimeType: 'application/pdf', buffer: pdf([`${words('Black lyrics')} ${bar}`]) });
  await expect(jobs.getByText('1장 · 우리 배경으로 바꾼 화면')).toBeVisible({ timeout: 40_000 });

  // 흰 가사는 배경을 떼면 흰 바탕에서 사라진다: 그런 쪽은 잉크로 바꾸지 않는다
  await page.locator('[data-file-pick]').setInputFiles({ name: '흰 글.pdf', mimeType: 'application/pdf', buffer: pdf([`${words('White lyrics', '1 1 1')} ${bar}`]) });
  await expect(jobs.getByText('1장 · 올린 모습 그대로')).toBeVisible({ timeout: 40_000 });

  await seed(async (db) => {
    const decks = await getDocs(collection(db, 'decks'));
    expect(Object.fromEntries(decks.docs.map((d) => [d.data().title, d.data().look]))).toEqual({ '검은 글': 'ink', '흰 글': 'plain' });
  });
});

// docs/intent/worship-cover-and-creed.md
test('표지에는 올해 주제와 그날 말씀이, 신앙고백 순서에는 사도신경 전문이 나온다', async ({ page }) => {
  await seed(async (db) => {
    await setDoc(doc(db, 'settings', 'info'), {
      ...EMPTY_CHURCH_INFO,
      motto: { title: '함께 지어져 가는 우리', subtitle: '', verse: '그리스도 예수 안에서 함께 지어져 가느니라', ref: '에베소서 2:22' },
    });
    await setDoc(doc(db, 'bulletins', SUNDAY), {
      date: SUNDAY, published: true, sermonTitle: '함께 짓는 집', scripture: '에베소서 2장 19-22절', hymns: [],
      order: [
        { type: '신앙고백', title: '사도신경', detail: '다함께', standing: true },
        { type: '설교', title: '', detail: '고하람 목사님' },
      ],
    });
  });
  await page.setViewportSize({ width: 1280, height: 720 });
  await loginAsEmu(page, ADMIN, '한이솔');
  await page.goto(`#/t/show/${SUNDAY}`);
  const stage = page.getByRole('img').first();

  // 표지: 올해 주제가 가장 크게, 가장 긴 낱말에 형광펜, 아래에 주제 말씀. 딱지에 날짜와 그날 설교 제목·본문
  await expect(page.getByText('1 / 9')).toBeVisible(); // 표지 + 신앙고백 + 사도신경 다섯 + 설교 + 마침
  await expect(stage).toContainText(`${SUNDAY.slice(0, 4)} 우리의 주제`);
  await expect(stage).toContainText('함께 지어져 가는 우리');
  await expect(stage.locator('mark')).toHaveText('지어져');
  await expect(stage).toContainText('그리스도 예수 안에서 함께 지어져 가느니라');
  await expect(stage).toContainText('에베소서 2:22');
  await expect(stage).toContainText('주일 예배');
  await expect(stage).toContainText('오늘의 말씀 · 에베소서 2장 19-22절');
  await expect(stage).toContainText('함께 짓는 집');
  // 화면 밖으로 나가는 글이 없다
  const box = await stage.boundingBox();
  for (const text of ['명지대학교교회 중등부', '함께 짓는 집', '에베소서 2:22']) {
    const at = await stage.getByText(text, { exact: true }).boundingBox();
    expect(at!.x).toBeGreaterThanOrEqual(box!.x);
    expect(at!.y + at!.height).toBeLessThanOrEqual(box!.y + box!.height);
  }

  // 신앙고백: 제목 장 다음에 전문이 다섯 장. 처음부터 끝까지 읽힌다
  await page.keyboard.press('ArrowRight');
  await expect(stage).toHaveAccessibleName(/신앙고백 사도신경/);
  // 장에는 번호를 적지 않는다. 일어서는 순서는 화면 맨 위에서 알린다(순서 이름보다 위)
  await expect(stage).not.toContainText('/');
  await expect(stage).not.toContainText('1');
  const standing = await stage.getByText('일어서서').boundingBox();
  const name = await stage.getByText('신앙고백', { exact: true }).boundingBox();
  expect(standing!.y + standing!.height).toBeLessThan(name!.y);
  expect(standing!.y - box!.y).toBeLessThan(box!.height * 0.15);
  // 그 순서에 맞는 그림이 이름 오른쪽에 있다(신앙고백은 십자가)
  const art = stage.locator('img');
  await expect(art).toHaveAttribute('src', /creed/);
  await expect.poll(() => art.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
  const artBox = await art.boundingBox();
  expect(artBox!.x).toBeGreaterThan(name!.x + name!.width);
  expect(artBox!.x + artBox!.width).toBeLessThanOrEqual(box!.x + box!.width);
  const read: string[] = [];
  for (let n = 1; n <= 5; n++) {
    await page.keyboard.press('ArrowRight');
    await expect(stage).toHaveAccessibleName(`사도신경 ${n}/5`);
    await expect(stage).not.toContainText('/ 5');
    const lines = stage.locator('div > div > p');
    for (const line of await lines.all()) {
      // 한 줄이 화면 폭을 넘지 않는다(줄은 꺾지 않는다 — 꺾이면 함께 읽는 호흡이 깨진다). 글의 폭을 잰다
      const right = await line.evaluate((p) => { const r = document.createRange(); r.selectNodeContents(p); return r.getBoundingClientRect().right; });
      expect(right).toBeLessThanOrEqual(box!.x + box!.width * 0.95);
    }
    read.push(...await lines.allTextContents());
  }
  expect(read[0]).toBe('나는 전능하신 아버지 하나님,');
  expect(read.at(-1)).toBe('몸의 부활과 영생을 믿습니다. 아멘.');
  expect(read.join(' ')).toContain('죄를 용서받는 것과 몸의 부활과 영생을 믿습니다.');
  expect(read).toHaveLength(18);
  await page.keyboard.press('ArrowRight');
  await expect(stage).toHaveAccessibleName(/설교/);
  await expect(stage).not.toContainText('일어서서'); // 앉아서 듣는 순서
  await expect(stage.locator('img')).toHaveAttribute('src', /listen/); // 설교는 강대상과 빈 의자

  // 순서 목록에서 신앙고백을 누르면 제목 장으로 간다
  await page.mouse.move(640, 700, { steps: 5 });
  await page.getByRole('button', { name: '순서' }).click();
  await page.getByRole('navigation', { name: '예배 순서' }).getByRole('button', { name: /신앙고백/ }).click();
  await expect(page.getByText('2 / 9')).toBeVisible();
});

test('올해 주제를 적지 않았으면 표지는 날짜와 「주일 예배」', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await loginAsEmu(page, ADMIN, '한이솔');
  await page.goto(`#/t/show/${SUNDAY}`);
  const stage = page.getByRole('img').first();
  await expect(page.getByText(/^1 \/ \d+$/)).toBeVisible();
  await expect(stage).toContainText('주일 예배');
  await expect(stage).not.toContainText('우리의 주제');
  await expect(stage).toContainText('함께 짓는 집');
});

test.describe('손가락으로 쓰는 화면', () => {
  test.use({ hasTouch: true });

  test('아래 가장자리를 누르면 넘어가지 않고 조작 줄이 올라온다', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await loginAsEmu(page, ADMIN, '한이솔');
    await page.goto(`#/t/show/${SUNDAY}`);
    const bar = page.getByRole('toolbar', { name: '예배 화면 조작' });
    await expect(page.getByText(/^1 \/ \d+$/)).toBeVisible();
    // 열었을 때 잠깐 보였다가 사라진다
    await expect(bar).toHaveCSS('opacity', '1');
    await expect(bar).toHaveCSS('opacity', '0');
    // 가운데를 누르면 넘어가고, 조작 줄은 올라오지 않는다
    await page.touchscreen.tap(900, 300);
    await expect(page.getByText(/^2 \/ \d+$/)).toBeVisible();
    await page.waitForTimeout(300);
    await expect(bar).toHaveCSS('opacity', '0');
    // 아래 가장자리를 누르면 넘어가지 않고 조작 줄이 올라온다(마우스가 없어 내릴 수 없으므로)
    await page.touchscreen.tap(900, 690);
    await expect(bar).toHaveCSS('opacity', '1');
    await expect(page.getByText(/^2 \/ \d+$/)).toBeVisible();
    // 좁은 화면에서도 조작 줄이 화면 밖으로 나가지 않는다
    await page.setViewportSize({ width: 360, height: 720 });
    await page.touchscreen.tap(180, 700);
    await expect(bar).toHaveCSS('opacity', '1');
    const box = await bar.boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(360);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/show-narrow.png` });
  });
});

// 발표자 화면(docs/intent/presenter-screen.md): 예배 화면 창은 프로젝터의 청중 화면이 되고, 노트북에는 발표자 화면 창이 뜬다.
// 시험 브라우저에는 화면이 하나뿐이라, 창을 어느 화면에 놓는지는 브라우저의 화면 목록을 지어내서 본다.
test.describe('발표자 화면', () => {
  /** 주보의 순서 셋: 표지 · 경배와 찬양 · 설교 · 찬송 · 마침, 다섯 장 */
  const openShow = async (page: Page) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await loginAsEmu(page, ADMIN, '한이솔');
    await page.goto(`#/t/show/${SUNDAY}`);
    await expect(page.getByText('1 / 5')).toBeVisible();
  };
  const openDesk = async (page: Page) => {
    await page.mouse.move(640, 300);
    await page.mouse.move(640, 700, { steps: 5 });
    const [desk] = await Promise.all([page.waitForEvent('popup'), page.getByRole('button', { name: '발표자 화면 열기' }).click()]);
    await desk.setViewportSize({ width: 1366, height: 700 });
    await expect(desk.getByRole('heading', { name: '발표자 화면' })).toBeVisible();
    return desk;
  };
  /** 창 자리를 잡아 주지 못하는 브라우저(크롬·엣지가 아닌 것)처럼 */
  const noPlacing = (page: Page) => page.addInitScript(() => {
    Object.defineProperty(window, 'getScreenDetails', { value: undefined, configurable: true });
  });

  test('열면 청중 화면에는 슬라이드만 남고, 어느 창에서 넘겨도 함께 넘어간다', async ({ page }) => {
    test.setTimeout(60_000);
    await noPlacing(page);
    await openShow(page);
    const stage = page.getByRole('img').first();
    const bar = page.getByRole('toolbar', { name: '예배 화면 조작' });
    await page.keyboard.press('ArrowRight');
    await expect(stage).toHaveAccessibleName(/경배와 찬양/);

    const desk = await openDesk(page);
    await expect(desk).toHaveURL(new RegExp(`#/t/presenter/${SUNDAY}$`));
    // 청중 화면: 조작 줄도 손잡이도 알림도 없고, 마우스 화살표도 보이지 않는다
    await expect(page.locator('main')).toHaveAttribute('data-audience', 'true');
    await expect(bar).toHaveCount(0);
    await expect(page.locator('main')).toHaveCSS('cursor', 'none');
    await page.mouse.move(640, 300);
    await page.mouse.move(640, 700, { steps: 5 });
    await expect(bar).toHaveCount(0);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/audience.png` });

    // 발표자 화면: 보던 장을 이어받아 지금 장(크게), 다음 장(작게), 예배 순서, 시계
    const now = desk.getByRole('region', { name: '지금 장' });
    await expect(now.getByRole('img')).toHaveAccessibleName(/경배와 찬양/);
    await expect(desk.getByRole('button', { name: /^다음 장으로: .*설교/ })).toBeVisible();
    await expect(desk.getByRole('status', { name: '5장 가운데 2번째 장' })).toBeVisible();
    await expect(desk.getByLabel(/^지금 시각 (오전|오후) \d{1,2}:\d{2}$/)).toBeVisible();
    const order = desk.getByRole('navigation', { name: '예배 순서' });
    await expect(order.getByRole('button', { name: /경배와 찬양/ })).toHaveAttribute('aria-current', 'true');
    // 청중 화면이 전체 화면이 아니면 알려 준다(시험 브라우저는 전체 화면이 아니다)
    await expect(desk.getByText(/청중 화면이 전체 화면이 아니에요/)).toBeVisible();
    await expect(desk.getByRole('button', { name: '전체 화면으로 펼치기' })).toBeVisible();
    if (process.env.SHOTS) {
      await desk.screenshot({ path: `${process.env.SHOTS}/desk.png` });
      // 큰 화면과 낮은 창에서의 모양(눈으로 본다)
      for (const [w, h] of [[1920, 1080], [1280, 600]]) {
        await desk.setViewportSize({ width: w, height: h });
        await desk.screenshot({ path: `${process.env.SHOTS}/desk-${w}.png` });
      }
      await desk.setViewportSize({ width: 1366, height: 700 });
    }

    // 발표자 화면에서 넘기면 청중 화면이 따라 넘어간다
    await desk.getByRole('button', { name: '다음 장', exact: true }).click();
    await expect(stage).toHaveAccessibleName(/설교/);
    await expect(now.getByRole('img')).toHaveAccessibleName(/설교/);
    // 청중 화면 쪽에 초점이 있어 리모컨의 키가 그 창으로 가도 함께 넘어간다
    await page.keyboard.press('PageDown');
    await expect(now.getByRole('img')).toHaveAccessibleName(/찬송/);
    await expect(stage).toHaveAccessibleName(/찬송/);
    await desk.keyboard.press('ArrowLeft');
    await expect(stage).toHaveAccessibleName(/설교/);

    // 화면 가리기: 청중 화면이 가려지고 발표자 화면이 그것을 알려 준다. 단추를 마우스로 누른 뒤의 스페이스는 다음 장이다
    await desk.getByRole('button', { name: '화면 가리기' }).click();
    await expect(stage).toHaveAccessibleName('화면을 가렸어요');
    await expect(desk.getByText('청중 화면을 가렸어요')).toBeVisible();
    if (process.env.SHOTS) await desk.screenshot({ path: `${process.env.SHOTS}/desk-dim.png` });
    await desk.getByRole('button', { name: '다시 보이기' }).click();
    await expect(stage).toHaveAccessibleName(/설교/);
    await desk.keyboard.press('Space');
    await expect(stage).toHaveAccessibleName(/찬송/);

    // 순서 목록으로 건너뛰기, 다음 장 미리 보기를 눌러 넘기기
    await order.getByRole('button', { name: /시작/ }).click();
    await expect(stage).toHaveAccessibleName('표지');
    await desk.getByRole('button', { name: /^다음 장으로: / }).click();
    await expect(stage).toHaveAccessibleName(/경배와 찬양/);
    // 마지막 장에서는 다음 장이 없다
    await desk.keyboard.press('End');
    await expect(stage).toContainText('다음 주일에 만나요');
    await expect(desk.getByText('마지막 장이에요')).toBeVisible();
    await expect(desk.getByRole('button', { name: '다음 장', exact: true })).toBeDisabled();
    if (process.env.SHOTS) await desk.screenshot({ path: `${process.env.SHOTS}/desk-end.png` });

    // 끝내기: 한 번 더 묻고, 발표자 화면 창은 닫히고 예배 화면이 어떻게 끝낼지 묻는다
    await desk.getByRole('button', { name: '끝내기' }).click();
    const ending = desk.getByRole('dialog', { name: '예배 화면 끝내기' });
    if (process.env.SHOTS) await desk.screenshot({ path: `${process.env.SHOTS}/desk-ending.png` });
    await ending.getByRole('button', { name: '계속하기' }).click();
    await expect(ending).toHaveCount(0);
    await desk.getByRole('button', { name: '끝내기' }).click();
    await Promise.all([desk.waitForEvent('close'), ending.getByRole('button', { name: '끝내기' }).click()]);
    await expect(page.getByRole('dialog', { name: '예배 화면 끝내기' })).toBeVisible();
    await expect(page.locator('main')).not.toHaveAttribute('data-audience', 'true');
    await expect(bar).toHaveCSS('opacity', '1');
    await expect(stage).toContainText('다음 주일에 만나요');
  });

  test('발표자 화면 창을 닫으면 예배 화면이 한 화면으로 돌아오고, 청중 화면 창이 닫히면 발표자 화면에서 이어 한다', async ({ page }) => {
    test.setTimeout(60_000);
    await noPlacing(page);
    await openShow(page);
    const bar = page.getByRole('toolbar', { name: '예배 화면 조작' });

    // 발표자 화면 창을 닫았다: 조작 줄이 돌아온다(보던 장 그대로)
    let desk = await openDesk(page);
    await desk.keyboard.press('ArrowRight');
    await expect(page.getByRole('img').first()).toHaveAccessibleName(/경배와 찬양/);
    await desk.close();
    await expect(page.locator('main')).not.toHaveAttribute('data-audience', 'true');
    await page.mouse.move(640, 300);
    await page.mouse.move(640, 700, { steps: 5 });
    await expect(bar).toHaveCSS('opacity', '1');
    await expect(page.getByText('2 / 5')).toBeVisible();

    // 청중 화면 창이 닫혔다(다른 화면으로 가 버렸다): 발표자 화면이 알리고, 그 창에서 보던 장부터 잇는다
    desk = await openDesk(page);
    await desk.keyboard.press('ArrowRight');
    await expect(desk.getByRole('region', { name: '지금 장' }).getByRole('img')).toHaveAccessibleName(/설교/);
    await page.goto('#/t/admin/worship');
    await expect(desk.getByText('청중 화면 창이 닫혔어요')).toBeVisible();
    // 지금 장이 아무에게도 나가지 않는다고, 슬라이드 위에서도 알린다
    await expect(desk.getByText('청중 화면 없음')).toBeVisible();
    await expect(desk.getByText('지금은 청중에게 나가지 않아요')).toBeVisible();
    if (process.env.SHOTS) await desk.screenshot({ path: `${process.env.SHOTS}/desk-alone.png` });
    // 창을 좁혀도 옆으로 넘치지 않는다
    await desk.setViewportSize({ width: 720, height: 900 });
    expect(await desk.evaluate(() => document.querySelector('main')!.scrollWidth <= window.innerWidth)).toBe(true);
    // 지금 장 아래에 넘기는 단추가, 그 아래에 다음 장이 겹치지 않고 이어진다
    const slideBox = (await desk.getByRole('region', { name: '지금 장' }).getByRole('img').boundingBox())!;
    const nextBox = (await desk.getByRole('button', { name: '다음 장', exact: true }).boundingBox())!;
    const peekBox = (await desk.getByRole('button', { name: /^다음 장으로: / }).boundingBox())!;
    expect(slideBox.width).toBeGreaterThan(600);
    expect(nextBox.y).toBeGreaterThanOrEqual(slideBox.y + slideBox.height);
    expect(peekBox.y).toBeGreaterThanOrEqual(nextBox.y + nextBox.height);
    // 좁아도 다음 장은 지금 장보다 작다
    expect(peekBox.width).toBeLessThan(slideBox.width / 2);
    if (process.env.SHOTS) await desk.screenshot({ path: `${process.env.SHOTS}/desk-narrow.png` });
    await desk.setViewportSize({ width: 1366, height: 700 });
    await desk.getByRole('button', { name: '이 창에서 이어 하기' }).click();
    await expect(desk).toHaveURL(new RegExp(`#/t/show/${SUNDAY}$`));
    await expect(desk.getByRole('img').first()).toHaveAccessibleName(/설교/);
    await expect(desk.getByText('3 / 5')).toBeVisible();
  });

  test('노트북과 프로젝터: 한 번 눌러 프로젝터에 전체 화면, 노트북 자리에 발표자 화면 창', async ({ page }) => {
    // 브라우저의 화면 목록을 지어낸다: 왼쪽에 노트북(1366×768, 작업 표시줄 40), 오른쪽에 프로젝터(1920×1080)
    await page.addInitScript(() => {
      const laptop = { left: 0, top: 0, width: 1366, height: 768, availLeft: 0, availTop: 0, availWidth: 1366, availHeight: 728, isInternal: true };
      const projector = { left: 1366, top: 0, width: 1920, height: 1080, availLeft: 1366, availTop: 0, availWidth: 1920, availHeight: 1080, isInternal: false };
      const calls: unknown[] = [];
      Object.assign(window, { __calls: calls });
      Object.defineProperty(window.screen, 'isExtended', { get: () => true, configurable: true });
      Object.defineProperty(window, 'getScreenDetails', { value: async () => ({ screens: [laptop, projector], currentScreen: laptop }), configurable: true });
      let full: Element | null = null;
      Object.defineProperty(document, 'fullscreenElement', { get: () => full, configurable: true });
      Element.prototype.requestFullscreen = function (options?: FullscreenOptions & { screen?: { left: number } }) {
        calls.push(['full', options?.screen?.left ?? null]);
        full = this;
        document.dispatchEvent(new Event('fullscreenchange'));
        return Promise.resolve();
      };
      const open = window.open.bind(window);
      window.open = (url, name, features) => { calls.push(['open', name, features]); return open(url, name, features); };
    });
    await openShow(page);
    const desk = await openDesk(page);
    // 먼저 프로젝터(왼쪽 끝이 1366인 화면)에 전체 화면, 그다음 노트북의 쓸 수 있는 자리에 창
    expect(await page.evaluate(() => (window as unknown as { __calls: unknown[] }).__calls)).toEqual([
      ['full', 1366],
      ['open', 'jdb-show-desk', 'popup,left=0,top=0,width=1366,height=728'],
    ]);
    await expect(page.locator('main')).toHaveAttribute('data-audience', 'true');
    // 발표자 화면은 청중 화면이 전체 화면으로 나가고 있다고 알려 준다
    await expect(desk.getByText('청중 화면에 나가고 있어요')).toBeVisible();
    await expect(desk.getByText(/전체 화면이 아니에요/)).toHaveCount(0);
    if (process.env.SHOTS) await desk.screenshot({ path: `${process.env.SHOTS}/desk-live.png` });
    await desk.close();
  });

  test('화면이 하나로 잡혀 있으면 나누지 않고 「확장」으로 바꾸는 법을 알려 준다', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window.screen, 'isExtended', { get: () => false, configurable: true });
      Object.defineProperty(window, 'getScreenDetails', { value: async () => { throw new Error('부르지 않는다'); }, configurable: true });
    });
    await openShow(page);
    let popups = 0;
    page.on('popup', () => { popups += 1; });
    await page.mouse.move(640, 300);
    await page.mouse.move(640, 700, { steps: 5 });
    await page.getByRole('button', { name: '발표자 화면 열기' }).click();
    const note = page.getByRole('alertdialog', { name: '발표자 화면 열기' });
    await expect(note).toContainText('화면이 하나로 잡혀 있어요');
    await expect(note).toContainText('확장');
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/show-single.png` });
    await note.getByRole('button', { name: '알겠어요' }).click();
    await expect(note).toHaveCount(0);
    expect(popups).toBe(0);
    // 한 화면으로 그대로 쓴다
    await page.keyboard.press('ArrowRight');
    await expect(page.getByText('2 / 5')).toBeVisible();

    // 연습: 화면이 하나여도 「이 화면에서 열어 보기」로 발표자 화면을 띄워 볼 수 있다
    await page.mouse.move(640, 300);
    await page.mouse.move(640, 700, { steps: 5 });
    await page.getByRole('button', { name: '발표자 화면 열기' }).click();
    const [desk] = await Promise.all([page.waitForEvent('popup'), note.getByRole('button', { name: '이 화면에서 열어 보기' }).click()]);
    await expect(desk.getByRole('heading', { name: '발표자 화면' })).toBeVisible();
    await expect(desk.getByRole('region', { name: '지금 장' }).getByRole('img')).toHaveAccessibleName(/경배와 찬양/);
    await expect(note).toHaveCount(0);
    await expect(page.locator('main')).toHaveAttribute('data-audience', 'true');
    await desk.close();
  });
});
