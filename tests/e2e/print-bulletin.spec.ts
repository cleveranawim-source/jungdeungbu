import { expect, test, type Page } from '@playwright/test';
import { doc, writeBatch } from 'firebase/firestore';
import { nearestSunday, shiftDateId, toDateId } from '../../src/lib/dates';
import { clear, seed, seedAdmin } from './seed';
import { closeVisitors, loginAsEmu, openVisitor } from './helpers';

const admin = 'print-admin@example.com';
const date = toDateId(nearestSunday(new Date()));
const last = shiftDateId(date, -7);
const classId = (i: number) => 'secretPrintClass' + String(i).padStart(6, '0');
const token = (i: number) => 'secretPrintPupil' + String(i).padStart(6, '0');
const pupil = (i: number) => '가나다라마바사아자차'[i % 10] + '하늘가온다솔새'[Math.floor(i / 10)] + '별';
const phone = '010-0000-0000';

test.beforeEach(clear);
test.afterEach(closeVisitors);

async function seedPaper(gifts?: { tithe?: string[]; thanks?: string[]; weekly?: string[] }) {
  await seedAdmin(admin);
  await seed(async (db) => {
    const batch = writeBatch(db);
    const put = (path: string, data: object) => batch.set(doc(db, path), data);
    const classes = Array.from({ length: 9 }, (_, i) => ({
      name: Math.floor(i / 3) + 1 + '-' + (i % 3 + 1), total: i < 7 ? 8 : 7, present: 4,
    }));
    classes.forEach(({ name }, i) => {
      put('classes/' + classId(i), { name, grade: Math.floor(i / 3) + 1, order: i });
      put('teachers/t' + i, { name: '오하늘', email: 't' + i + '@example.com', role: 'teacher', classIds: [classId(i)] });
      put('invites/p' + i + '@example.com', { name: '가나비', role: 'teacher', classIds: [classId(i)] });
    });
    for (let i = 0; i < 70; i++) {
      const path = 'students/' + token(i);
      put(path, {
        name: pupil(i), classId: classId(i % 9), active: true, streak: 0, lastPresent: null,
        birthday: i < 3 ? date.slice(5, 7) + '-09' : null,
      });
      if (i < 36) put(path + '/attendance/' + last, { date: last, present: true, by: 'seed', at: new Date() });
    }
    put('bulletins/' + date, {
      date, issue: '저장한 호수', leader: '도하늘 학생', published: true, updatedBy: 'seed', updatedAt: new Date(),
      order: ['경배와 찬양', '신앙고백', '영광찬송', '합심기도', '기도', '봉헌', '성경봉독', '설교', '찬송', '축복기도', '소식나눔', '축하나눔']
        .map((type, i) => ({ type, title: '', detail: '다함께', standing: i === 1 })),
      hymns: [], opening: { text: '사랑으로 서로를 섬기자', ref: '예시 말씀' },
      scripture: '에베소서 2장 19-22절', sermonTitle: '다른 돌이 만나는 문',
      nextServers: [{ role: '인도', name: '남빛 학생' }, { role: '기도', name: '강다솔 선생님' }],
      attendance: { sunday: last, students: { present: 36, total: 70 }, teachers: { present: 17, total: 18 }, classes },
    });
    put('bulletins/' + date + '/members/main', { newFriends: ['윤새봄'], birthdays: [] });
    put('settings/info', {
      motto: { title: '함께 지어져 가는 우리', subtitle: '생략할 부제', verse: '우리는 함께 자라요', ref: '예시' },
      etiquette: ['휴대폰은 소리를 끄고 가방에 넣어 주세요.'], churchPhone: phone,
      place: { name: '견본 예배실', address: '가상시 예시로 123', mapUrl: 'https://example.com/skip' },
    });
    put('memberInfo/main', {
      servants: [
        ...Array.from({ length: 9 }, (_, i) => ({ role: '담당', names: pupil(i) + ' 선생님' })),
        { role: '찬양팀', names: '고새별 · 남가온 · 소나무 · 윤하늘' },
      ],
      contacts: [{ label: '담당', phone }],
    });
    // 관리 → 드린 예물에 적어 둔 지난 주일 명단(관리자만 읽는 원본)
    if (gifts) put('offerings/' + last, { date: last, tithe: [], thanks: [], weekly: [], ...gifts, updatedBy: 'seed', updatedAt: new Date() });
    for (let i = 0; i < 5; i++) {
      put('announcements/n' + i, {
        title: '예배 후 모임 ' + (i + 1), body: '새 학년을 맞아 예배가 끝나면 각 반 선생님과 함께 모여 주세요.',
        startDate: date, endDate: date, pinned: false, createdAt: new Date(),
      });
    }
    await batch.commit();
  });
}

async function editor(page: Page, gifts?: Parameters<typeof seedPaper>[0]) {
  await seedPaper(gifts);
  await loginAsEmu(page, admin, '관리자');
  await page.getByRole('tab', { name: '관리' }).click();
  await page.getByRole('link', { name: /^주보 작성/ }).click();
  await expect(page.getByLabel('호수', { exact: true })).toHaveValue('저장한 호수');
}

function checkPdf(pdf: Buffer) {
  const source = pdf.toString('latin1');
  expect(source.match(/\/Type\s*\/Page\b/g)).toHaveLength(2);
  const sizes = [...source.matchAll(/\/MediaBox\s*\[0 0 ([\d.]+) ([\d.]+)\]/g)];
  expect(sizes).toHaveLength(2);
  for (const [, w, h] of sizes) {
    expect(Math.abs(+w - 297 * 72 / 25.4)).toBeLessThan(1);
    expect(Math.abs(+h - 210 * 72 / 25.4)).toBeLessThan(1);
  }
}

test('저장 전 편집본과 적어 둔 예물을 A4 가로 두 쪽에만 넣는다: 인쇄 준비에는 적는 칸이 없다', async ({ page }) => {
  await editor(page, { thanks: ['별하람', '구새봄', '문노을'], weekly: Array.from({ length: 60 }, (_, i) => pupil(i)) });
  await page.getByLabel('호수', { exact: true }).fill('편집 중인 호수');
  const writes: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.port !== '8080') return;
    if (/\/Write\/|:commit|:batchWrite|:write/i.test(url.pathname) || ['DELETE', 'PATCH', 'PUT'].includes(request.method())) {
      writes.push(request.method());
    }
  });
  const open = page.getByRole('button', { name: '인쇄용 PDF 받기' });
  await open.click();
  const dialog = page.getByRole('dialog', { name: '인쇄 준비' });
  const print = dialog.getByRole('button', { name: '인쇄하기' });
  await expect(print).toBeEnabled();
  // 이름은 관리 → 드린 예물에서만 적는다: 여기에는 날짜도 이름 칸도 없고, 적어 둔 것이 그대로 실린다
  await expect(dialog.getByRole('textbox')).toHaveCount(0);
  await expect(dialog.getByLabel('예물 날짜')).toHaveCount(0);
  await expect(dialog.locator('[data-gifts]')).toContainText('이름 63명이 함께 실려요');
  const sheets = dialog.getByRole('region', { name: /^(바깥 장|안쪽 장)/ });
  await expect(sheets).toHaveCount(2);
  await expect(sheets.last()).toContainText('하나님께 드린 예물');
  await expect(sheets.last()).toContainText('별하람, 구새봄, 문노을');
  await expect(dialog.getByRole('alert')).toHaveCount(0);
  const roster = dialog.getByRole('table', { name: '반별명단' });
  await expect(roster.locator('tbody tr')).toHaveCount(10);
  const lines = await roster.getByRole('cell', { name: /^\d-\d$/ }).evaluateAll((cells) => cells.map((cell) => {
    const range = document.createRange();
    range.selectNodeContents(cell);
    return range.getClientRects().length;
  }));
  expect(lines).toEqual(Array(9).fill(1));
  await expect(sheets.first()).toContainText('편집 중인 호수');
  await expect(sheets.first()).not.toContainText('생략할 부제');
  await expect(sheets.last()).toContainText('가나비 · 오하늘');
  await expect(sheets.last()).toContainText('윤새봄');
  await expect(sheets.last()).toContainText('05예배 후 모임');
  await expect(sheets.last()).toContainText('36/70');
  await expect(sheets.last()).toContainText('다른 돌이 만나는 문');
  await expect(sheets.last().getByRole('region', { name: '생일 달력' })).toContainText(pupil(2));
  expect(await page.content()).not.toMatch(/secretPrintClass|secretPrintPupil/);
  await page.keyboard.press('Control+s');
  await page.evaluate(() => { window.print = () => { document.title = '인쇄 창 호출'; }; });
  await print.click();
  await expect(page).toHaveTitle('인쇄 창 호출');
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('#root')).toBeHidden();
  await expect(page.locator('header:visible, [role="tablist"]:visible, textarea:visible')).toHaveCount(0);
  await expect(sheets.first()).toBeVisible();
  await expect(sheets.last()).toBeVisible();
  await expect(sheets.first()).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  const edges = await sheets.last().evaluate((sheet) =>
    Array.from(sheet.children, (panel) => panel.firstElementChild!.lastElementChild!.getBoundingClientRect().bottom),
  );
  expect(Math.abs(edges[0] - edges[1])).toBeLessThan(0.1);
  checkPdf(await page.pdf({ preferCSSPageSize: true, printBackground: true }));
  await page.emulateMedia({ media: 'screen' });
  // 예물 이름은 기기에 남기지 않고, 인쇄 준비는 아무것도 쓰지 않는다
  expect(await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]))).not.toContain('별하람');
  await dialog.getByRole('button', { name: '닫기' }).click();
  await expect(dialog).toHaveCount(0);
  expect(writes).toEqual([]);
});

// 2027-01-01 P가 인쇄본에서 짚은 세 곳: 반 이름이 두 줄로 갈림, 「섬기는 분들」 줄마다 시작 자리가 다름, 다음 구역 제목이 붙어 보임
test('짧은 반 이름은 한 줄에, 섬기는 분들은 직책과 이름이 줄마다 같은 자리에서 시작하고, 다음 구역과 틈을 둔다', async ({ page }) => {
  await seedPaper();
  await seed(async (db) => {
    const batch = writeBatch(db);
    batch.update(doc(db, 'classes/' + classId(8)), { name: '3학년' });
    const one = (role: string, i: number, title: string) => ({ role, names: pupil(i) + ' ' + title, group: 'people' });
    batch.set(doc(db, 'memberInfo/main'), {
      servants: [
        one('담당', 0, '목사'), one('부장', 1, '집사'), one('부감', 2, '집사'),
        one('총무', 3, '선생님'), one('회계', 4, '선생님'), one('서기', 5, '선생님'),
        one('부회계', 6, '선생님'), one('부서기', 7, '선생님'),
        { role: '리조이스', names: [10, 11, 12, 13, 14].map((i) => pupil(i) + ' 선생님').join(', '), group: 'people' },
        { role: '회장', names: pupil(20), group: 'teams' }, { role: '예배팀장', names: pupil(21) + ' · ' + pupil(22), group: 'teams' },
      ],
      contacts: [{ label: '담당', phone }],
    });
    await batch.commit();
  });
  await loginAsEmu(page, admin, '관리자');
  await page.goto('#/t/admin/bulletin');
  await page.getByRole('button', { name: '인쇄용 PDF 받기' }).click();
  const dialog = page.getByRole('dialog', { name: '인쇄 준비' });
  await expect(dialog.getByRole('button', { name: '인쇄하기' })).toBeEnabled();
  await expect(dialog.getByRole('alert')).toHaveCount(0);

  const lines = await dialog.getByRole('table', { name: '반별명단' }).getByRole('cell', { name: '3학년', exact: true }).evaluate((cell) => {
    const range = document.createRange();
    range.selectNodeContents(cell);
    return range.getClientRects().length;
  });
  expect(lines).toBe(1);

  const cover = dialog.getByRole('region', { name: /^바깥 장/ });
  // 「담당」은 연락처 칸에도 있으니 「섬기는 분들」 구역 안에서만 찾는다
  const people = cover.getByRole('heading', { name: '섬기는 분들' }).locator('xpath=../..');
  const box = async (text: string) => (await people.getByText(text, { exact: true }).boundingBox())!;
  // 왼쪽 칸의 직책(담당·총무·부회계)과 한 줄을 다 쓰는 직책(리조이스)이 같은 자리에서 시작한다
  const roles = await Promise.all(['담당', '총무', '부회계', '리조이스'].map(box));
  for (const r of roles) expect(Math.abs(r.x - roles[0].x)).toBeLessThan(0.6);
  // 그 이름들도 같은 자리에서 시작한다
  const names = await Promise.all([pupil(0) + ' 목사', pupil(3) + ' 선생님', pupil(6) + ' 선생님'].map(box));
  const wide = await box(pupil(10) + ' 선생님');
  for (const n of [...names, wide]) expect(Math.abs(n.x - names[0].x)).toBeLessThan(0.6);
  // 가운데·오른쪽 칸도 줄마다 같은 자리
  const [mid1, mid2, mid3, right1, right2] = await Promise.all(['부장', '회계', '부서기', '부감', '서기'].map(box));
  expect(Math.abs(mid1.x - mid2.x)).toBeLessThan(0.6);
  expect(Math.abs(mid1.x - mid3.x)).toBeLessThan(0.6);
  expect(Math.abs(right1.x - right2.x)).toBeLessThan(0.6);
  // 「섬기는 분들」의 마지막 줄과 「학생임원 및 팀장」 제목 사이: 글자 한 줄 높이보다 넓게
  const last = roles[3];
  const next = (await cover.getByRole('heading', { name: '학생임원 및 팀장' }).boundingBox())!;
  expect(next.y - (last.y + last.height)).toBeGreaterThan(last.height * 1.1);
});

test('적어 둔 예물이 없으면 예물 칸 없이 인쇄하고, 어디서 적는지 알려 준다', async ({ page }) => {
  await editor(page);
  await page.getByRole('button', { name: '인쇄용 PDF 받기' }).click();
  const dialog = page.getByRole('dialog', { name: '인쇄 준비' });
  await expect(dialog.getByRole('button', { name: '인쇄하기' })).toBeEnabled();
  await expect(dialog.locator('[data-gifts]')).toContainText('적어 둔 이름이 없어서 예물 칸은 빠져요. 이름은 관리 → 드린 예물에서 적어요.');
  await expect(dialog.getByRole('textbox')).toHaveCount(0);
  await expect(dialog.getByRole('region', { name: /^안쪽 장/ })).not.toContainText('하나님께 드린 예물');
});

test('명단이 너무 길면 해당 면을 경고하고 인쇄할 수 있다', async ({ page }) => {
  await editor(page, { tithe: Array.from({ length: 500 }, (_, i) => pupil(i % 70) + '가나다라마바사아'[Math.floor(i / 70)]) });
  await page.getByRole('button', { name: '인쇄용 PDF 받기' }).click();
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('생일·반별명단 면이 넘쳐요');
  await expect(page.getByRole('button', { name: '인쇄하기' })).toBeEnabled();
});

test('로그인하지 않은 사람과 권한 없는 계정은 주보 인쇄 화면을 열 수 없다', async ({ browser, page }) => {
  await seedPaper();
  await loginAsEmu(page, 'p0@example.com', '가나비', { expectTabBar: false });
  await page.goto('#/t/admin/bulletin');
  await expect(page.getByRole('heading', { name: '이제 로그인하지 않아도 돼요' })).toBeVisible();
  const { page: student } = await openVisitor(browser, '#/');
  await expect(student.getByRole('tab', { name: '이번 주' })).toBeVisible();
  for (const p of [page, student]) {
    await expect(p.getByRole('button', { name: '인쇄용 PDF 받기' })).toHaveCount(0);
    expect(await p.evaluate(() => performance.getEntriesByType('resource').some((r) => r.name.includes('/src/print/')))).toBe(false);
  }
});
