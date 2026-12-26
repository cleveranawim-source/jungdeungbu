// 종이 주보와 같은 보는 화면: 세 칸 순서표, 예배위원·출석·새 친구·생일, 중등부 안내 카드.
// 새 친구·생일·섬기는 분들·연락처는 잠긴 문서라 학생 세션이 준비된 뒤에만 보인다.
import { expect, test, type Locator } from '@playwright/test';
import { doc, setDoc } from 'firebase/firestore';
import { addDays, formatMonthDay, nearestSunday, toDateId } from '../../src/lib/dates';
import { storyPage, closeStory, closeStudents, loginAsEmu, openStudent } from './helpers';
import { clear, seed, seedAdmin } from './seed';

const ADMIN = 'admin@example.com';
const TOKEN = 'testStudentToken_00004'; // 22자
// 화면 HTML 에 반 ID 가 섞이면 바로 찾을 수 있게 흔하지 않은 ID 를 쓴다
const CLASS_ID = 'classPaperBulletinA7';

// 앱과 같은 규칙으로 "이번 주" 주일을 잡는다
const SUNDAY = nearestSunday(new Date());
const THIS_SUNDAY = toDateId(SUNDAY);
const LAST_SUNDAY = toDateId(addDays(SUNDAY, -7));

const SERMON_TITLE = '지금의 자리에서 감사';
const SCRIPTURE = '누가복음 17장 11-19절';

const FULL_BULLETIN = {
  date: THIS_SUNDAY, published: true, updatedBy: 'seed', updatedAt: new Date(),
  issue: '2026-41호', leader: '정한결 선생님',
  opening: { text: '하나님은 영이시니 예배하는 자가 영과 진리로 예배할지니라', ref: '요 4:24' },
  order: [
    { type: '경배와 찬양', title: '', detail: '리조이스 찬양팀' },
    { type: '신앙고백', title: '사도신경', detail: '다함께', standing: true },
    { type: '성경봉독', title: '', detail: '다함께' },
    { type: '설교', title: '', detail: '고하람 목사님' },
  ],
  hymns: [], scripture: SCRIPTURE, sermonTitle: SERMON_TITLE,
  nextServers: [{ role: '인도', name: '한가람 학생' }, { role: '기도', name: '서다온 학생' }],
  attendance: {
    sunday: LAST_SUNDAY, classes: [{ name: '1-1', present: 5, total: 8 }],
    students: { present: 33, total: 55 }, teachers: { present: 13, total: 15 },
  },
};

async function seedFull(): Promise<void> {
  await seed(async (db) => {
    await setDoc(doc(db, 'bulletins', THIS_SUNDAY), FULL_BULLETIN);
    await setDoc(doc(db, 'sermons', THIS_SUNDAY), {
      date: THIS_SUNDAY, title: SERMON_TITLE, scripture: SCRIPTURE,
      summary: '감사는 지금 있는 자리에서 시작돼요.', body: '열 명이 나았지만 한 명만 돌아왔어요.', questions: [],
    });
    await setDoc(doc(db, 'bulletins', THIS_SUNDAY, 'members', 'main'), {
      newFriends: ['윤새봄', '문하람'], birthdays: [{ name: '김하늘', date: '11-20' }],
    });
    await setDoc(doc(db, 'settings', 'info'), {
      motto: {
        title: '함께 지어져 가는 우리', subtitle: '하나님이 우리를 한 집으로 지어 가세요.',
        verse: '그의 안에서 건물마다 서로 연결하여 주 안에서 성전이 되어 가고 너희도 성령 안에서 하나님이 거하실 처소가 되기 위하여 그리스도 예수 안에서 함께 지어져 가느니라', ref: '에베소서 2:21-22',
      },
      etiquette: ['예배시작은 9:30이며, 9:15부터 찬양이 시작됩니다.'],
      place: { name: '명지대학교교회', address: '서울 서대문구', mapUrl: 'https://example.com/map' },
      churchPhone: '02-000-0000',
    });
    await setDoc(doc(db, 'memberInfo', 'main'), {
      servants: [{ role: '담당', names: '고하람 목사' }],
      contacts: [{ label: '고하람 목사님', phone: '010-0000-0000' }],
    });
  });
}

test.afterEach(closeStudents);

test.beforeEach(async () => {
  await clear();
  await seedAdmin(ADMIN);
  await seed(async (db) => {
    await setDoc(doc(db, 'classes', CLASS_ID), { name: '1학년 1반', grade: 1, order: 1 });
    await setDoc(doc(db, 'students', TOKEN), {
      name: '김하늘', classId: CLASS_ID, birthday: null, active: true, streak: 0, lastPresent: null,
    });
  });
});

test('학생 주보: 종이 주보와 같은 순서표와 덧붙임이 보인다', async ({ browser }) => {
  await seedFull();
  const { page } = await openStudent(browser, `#/s/${TOKEN}/bulletin`);

  await storyPage(page, 'cover');
  const cover = page.getByRole('article', { name: /주일예배/ });
  await expect(cover).toContainText('2026-41호');
  await expect(cover).toContainText(SERMON_TITLE);
  await expect(cover).toContainText(SCRIPTURE);
  const opening = cover.getByRole('region', { name: '여는 말씀' });
  await expect(opening.getByRole('heading')).toHaveText('여는 말씀');
  await expect(opening.getByRole('blockquote')).toContainText(FULL_BULLETIN.opening.text);
  await expect(opening.getByText(FULL_BULLETIN.opening.ref)).toBeVisible();
  await storyPage(page, 'order');
  await expect(page.getByRole('heading', { name: '예배 순서', exact: true })).toBeVisible();
  await expect(page.getByText('인도: 정한결 선생님')).toBeVisible();

  // 순서표: 4줄, 둘째 줄은 일어서는 순서
  const order = page.getByRole('table', { name: '예배 순서' });
  const rows = order.locator('tbody').getByRole('row');
  await expect(rows).toHaveCount(4);
  await expect(rows.nth(1)).toContainText('일어서서');
  await expect(rows.nth(1)).toContainText('사도신경');
  await expect(rows.nth(1)).toContainText('다함께');
  await expect(rows.nth(0)).toContainText('리조이스 찬양팀');
  await expect(page.getByText('* 표가 있는 순서에는 함께 일어서요.')).toBeVisible();

  // 설교 줄 안의 설교 링크, 성경봉독 줄의 본문
  await expect(rows.nth(3).getByRole('link', { name: SERMON_TITLE })).toBeVisible();
  await expect(rows.nth(3)).toContainText('고하람 목사님');
  await expect(rows.nth(2)).toContainText(SCRIPTURE);
  await expect(order.getByRole('rowgroup')).toHaveCount(2);
  await expect(order.getByRole('columnheader')).toHaveText(['순서', '내용', '맡은 사람']);
  await expect(rows.nth(2).getByRole('rowheader')).toHaveAccessibleName('성경봉독');
  await expect(rows.nth(2).getByRole('cell').first()).toContainText(SCRIPTURE);

  await storyPage(page, 'word');
  const word = page.getByRole('article', { name: '오늘 말씀' });
  await expect(word.getByRole('heading', { name: SERMON_TITLE })).toBeVisible();
  await expect(word).toContainText(SCRIPTURE);
  await expect(word).toContainText('감사는 지금 있는 자리에서 시작돼요.');
  await expect(word).not.toContainText(FULL_BULLETIN.opening.ref);
  await expect(word).not.toContainText(FULL_BULLETIN.opening.text);
  await expect(word.getByRole('link', { name: '말씀 자세히 보기' })).toHaveAttribute('href', `#/s/${TOKEN}/sermon/${THIS_SUNDAY}`);
  await storyPage(page, 'servers');
  await expect(page.getByRole('heading', { name: '다음 주 예배위원' })).toBeVisible();
  await expect(page.getByText('한가람 학생')).toBeVisible();
  await storyPage(page, 'attendance');
  await expect(page.getByRole('heading', { name: '지난 주 함께한 인원' })).toBeVisible();
  await expect(page.getByText('학생 33 / 55명')).toBeVisible();
  await expect(page.getByText('교사 13 / 15명')).toBeVisible();
  await expect(page.getByText('1학년 1반', { exact: true })).toBeVisible();
  await expect(page.getByRole('table', { name: '반별 출석' }).getByRole('row', { name: '1학년 1반 5명 8명' })).toBeVisible();

  // 잠긴 구역: 세션이 준비되면 나타난다
  await storyPage(page, 'people');
  await expect(page.getByRole('heading', { name: '새 친구' })).toBeVisible();
  await expect(page.getByText('윤새봄')).toBeVisible();
  // 생일 구역의 이름(학생 이름이 화면 머리에도 있어서 구역 안에서 찾는다)
  const birthdays = page.getByRole('region', { name: '이번 달 생일' });
  await expect(birthdays).toBeVisible();
  await expect(birthdays.getByText('김하늘')).toBeVisible();
  await expect(birthdays).toContainText('11월 20일');

  await storyPage(page, 'info');
  // 중등부 안내
  await expect(page.getByRole('heading', { name: '중등부 안내' })).toBeVisible();
  await expect(page.getByText('함께 지어져 가는 우리')).toBeVisible();
  await page.getByRole('button', { name: /섬기는 분들/ }).click();
  await expect(page.getByText('담당', { exact: true })).toBeVisible();
  await expect(page.getByText('고하람 목사', { exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: '지도 보기' })).toHaveAttribute('href', 'https://example.com/map');
  await expect(page.getByRole('link', { name: /02-000-0000/ })).toHaveAttribute('href', 'tel:020000000');
  await page.getByRole('button', { name: /선생님 연락처/ }).click();
  await expect(page.getByRole('link', { name: /010-0000-0000/ })).toBeVisible();
});

test('세션을 못 만든 기기: 잠긴 구역만 빠지고 나머지는 보인다', async ({ browser }) => {
  await seedFull();
  const context = await browser.newContext({
    baseURL: test.info().project.use.baseURL,
    viewport: { width: 390, height: 844 },
  });
  try {
    await context.route('**/identitytoolkit.googleapis.com/**', (r) => r.abort());
    await context.route('**/127.0.0.1:9099/**', (r) => r.abort()); // Auth 에뮬레이터
    const page = await context.newPage();
    await page.goto(`#/s/${TOKEN}/bulletin`);
    await storyPage(page, 'order');
    await expect(page.getByRole('heading', { name: '예배 순서', exact: true })).toBeVisible();

    await closeStory(page);
    // 세션이 정말 실패했는지 기도 탭에서 확인한다(failed 면 올리기를 누를 수 있다)
    await page.getByRole('tab', { name: '기도' }).click();
    await expect(page.getByRole('button', { name: '우리 반에 올리기' })).toBeEnabled({ timeout: 12000 });
    await page.getByRole('tab', { name: '주보' }).click();

    await storyPage(page, 'order');
    await expect(page.getByRole('heading', { name: '예배 순서', exact: true })).toBeVisible();
    await storyPage(page, 'attendance');
    await expect(page.getByRole('heading', { name: '지난 주 함께한 인원' })).toBeVisible();
    await page.getByRole('button', { name: '다음 장' }).click();
    await expect(page.locator('[data-story]')).toHaveAttribute('data-story','info');
    await expect(page.getByText(/02-000-0000/)).toBeVisible();
    await expect(page.getByRole('heading', { name: '새 친구' })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: '이번 달 생일' })).toHaveCount(0);
    await expect(page.getByText('010-0000-0000')).toHaveCount(0);
    await expect(page.getByText('섬기는 분들')).toHaveCount(0);
    // 오류 카드 없음
    await expect(page.getByText('불러오지 못했어요')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /다시 시도|다시 불러오기/ })).toHaveCount(0);
  } finally {
    await context.close();
  }
});

test('선생님 주보 탭에서도 같은 내용이 보인다', async ({ page }) => {
  await seedFull();
  await loginAsEmu(page, ADMIN, '관리자');
  await page.getByRole('tab', { name: '주보' }).click();
  await storyPage(page, 'order');
  await expect(page.getByRole('heading', { name: '예배 순서', exact: true })).toBeVisible();
  const order = page.getByRole('table', { name: '예배 순서' });
  await expect(order).toContainText(SERMON_TITLE);
  await expect(order.getByRole('link')).toHaveCount(0);
  await storyPage(page, 'word');
  const word = page.getByRole('article', { name: '오늘 말씀' });
  await expect(word).toContainText(SERMON_TITLE);
  await expect(word).toContainText(SCRIPTURE);
  await expect(word.getByRole('link')).toHaveCount(0);
  await storyPage(page, 'people');
  await expect(page.getByRole('heading', { name: '새 친구' })).toBeVisible();
  await expect(page.getByText('윤새봄')).toBeVisible();
  await storyPage(page, 'info');
  await page.getByRole('button', { name: /선생님 연락처/ }).click();
  await expect(page.getByText(/010-0000-0000/)).toBeVisible();
});

test('비어 있는 덧붙임은 구역을 그리지 않는다', async ({ browser }) => {
  await seed((db) => setDoc(doc(db, 'bulletins', THIS_SUNDAY), {
    ...FULL_BULLETIN,
    issue: '', leader: '', opening: { text: '', ref: '' }, nextServers: [], attendance: null,
    order: [{ type: '설교', title: '', detail: '' }],
  }));
  const { page } = await openStudent(browser, `#/s/${TOKEN}/bulletin`);
  await storyPage(page, 'order');
  await expect(page.getByRole('heading', { name: '예배 순서', exact: true })).toBeVisible();
  await expect(page.getByRole('table', { name: '예배 순서' }).getByText(SERMON_TITLE)).toBeVisible();
  await expect(page.getByText('다음 주 예배위원')).toHaveCount(0);
  await expect(page.getByText('지난 주 함께한 인원')).toHaveCount(0);
  await expect(page.getByText('새 친구')).toHaveCount(0);
  await expect(page.getByText('이번 달 생일')).toHaveCount(0);
  await expect(page.getByText('중등부 안내')).toHaveCount(0);
  await expect(page.getByText('인도:')).toHaveCount(0);
  await expect(page.getByText('* 표가 있는 순서에는 함께 일어서요.')).toHaveCount(0);
});

test('360px 다크 모드에서도 왼쪽 순서·가운데 내용·오른쪽 담당을 읽고 키보드로 지난 주보를 펼친다', async ({ browser }) => {
  await seedFull();
  await seed((db) => setDoc(doc(db, 'bulletins', LAST_SUNDAY), { ...FULL_BULLETIN, date: LAST_SUNDAY, sermonTitle: '서로를 세우는 한 주' }));
  const { page } = await openStudent(browser, `#/s/${TOKEN}/bulletin`);
  await page.setViewportSize({ width: 360, height: 780 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.getByRole('button', { name: /어두운 화면으로 바꾸기/ }).click();
  await storyPage(page, 'order');
  const table = page.getByRole('table', { name: '예배 순서' });
  await expect(table).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  const cells = await table.locator('tbody tr').first().locator('th,td').evaluateAll((els) => els.map((el) => {
    const box = el.getBoundingClientRect();
    return { x: box.x, right: box.right, width: box.width, top: box.top, bottom: box.bottom };
  }));
  expect(cells).toHaveLength(3);
  expect(cells[0].width).toBeGreaterThan(0);
  expect(cells[1].x).toBeGreaterThanOrEqual(cells[0].right);
  expect(cells[1].top).toBe(cells[0].top);
  expect(cells[1].top).toBe(cells[2].top);
  expect((cells[1].x + cells[1].right) / 2).toBeCloseTo(180, 0);
  expect(cells[2].x).toBeGreaterThanOrEqual(cells[1].right);
  for (const width of [360, 390]) {
    await page.setViewportSize({ width, height: 780 });
    const range = page.getByText('17장 11-19절', { exact: true });
    await expect(range).toBeVisible();
    expect(await range.evaluate(el => {
      const text = document.createRange();
      text.selectNodeContents(el);
      return text.getClientRects().length;
    })).toBe(1);
    await expect(page.getByRole('columnheader', { name: '내용' })).toHaveCSS('text-align', 'center');
    for (const row of await table.locator('tbody tr').all()) {
      const fields = row.locator('th,td');
      expect(await fields.evaluateAll(els => els.map(el => getComputedStyle(el).textAlign)))
        .toEqual(['left', 'center', 'right']);
      expect(await fields.evaluateAll(els => els.every(el => el.scrollWidth <= el.clientWidth + 1))).toBe(true);
    }
  }
  await page.setViewportSize({ width: 360, height: 780 });
  expect(cells[2].right).toBeLessThanOrEqual(360);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);

  // 구역 이동은 앱의 hash 경로를 바꾸지 않고 초점을 옮긴다.
  const route = page.url();
  await storyPage(page, 'info');
  await expect(page.getByRole('article', { name: '안내', exact: true })).toBeFocused();
  await expect(page.getByRole('region', { name: '중등부 안내', exact: true })).toBeVisible();
  expect(page.url()).toBe(route);
  await closeStory(page);
  await expect(page.getByRole('button', { name: /주일 주보 열기$/ })).toBeFocused();

  const archive = page.getByRole('button', { name: /지난 주보/ });
  const last = page.getByRole('link', { name: /서로를 세우는 한 주/ });
  await expect(last).toBeHidden();
  await archive.focus();
  await page.keyboard.press('Enter');
  await expect(last).toBeVisible();
  await last.click();
  await expect(page.getByRole('dialog', { name: '주보 읽기' })).toBeVisible();
  await storyPage(page, 'order');
  await expect(page.getByRole('table', { name: '예배 순서' })).toContainText('서로를 세우는 한 주');
  await closeStory(page);
  await expect(last).toBeFocused();
  await expect(page).toHaveURL(url => url.hash === `#/s/${TOKEN}/bulletin`);
  await expect(page.getByRole('button', { name: /주일 주보 열기$/ })).toHaveAccessibleName(
    formatMonthDay(THIS_SUNDAY) + ' 주일 주보 열기',
  );
});

test('학생 홈·주보·기도·나 화면의 HTML 에 반 ID 가 없다', async ({ browser }) => {
  await seedFull();
  const { page } = await openStudent(browser, `#/s/${TOKEN}`);
  // 세션이 준비되어 잠긴 구역(새 친구·생일·섬기는 분들)까지 그려진 상태에서 본다
  await page.getByRole('tab', { name: '기도' }).click();
  await expect(page.getByRole('button', { name: '우리 반에 올리기', exact: true })).toBeEnabled();
  for (const tab of ['홈', '주보', '기도', '나']) {
    await page.getByRole('tab', { name: tab }).click();
    await expect(page.getByRole('tab', { name: tab })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByText('불러오는 중이에요')).toHaveCount(0);
    if (tab === '주보') {
      for (const key of ['order', 'attendance', 'people', 'info']) {
        await storyPage(page, key);
        expect(await page.content()).not.toContain(CLASS_ID);
      }
      await closeStory(page);
    }
    const html = await page.content();
    expect(html, `${tab} 화면에 반 ID`).not.toContain(CLASS_ID);
  }
});


// 계산된 outline은 자식이 가려도 남는다. 실제로 그려진 가운데 가로줄 양끝을 확인한다.
async function expectPaperFocus(surface: Locator) {
  const png = await surface.screenshot({ scale: 'css' });
  const edges = await surface.evaluate(async (el, bytes) => {
    const image = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: 'image/png' }));
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = 1;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = getComputedStyle(el).getPropertyValue('--focus-art').trim();
    ctx.fillRect(0, 0, 1, 1);
    const color = ctx.getImageData(0, 0, 1, 1).data;
    ctx.drawImage(image, 0, -Math.floor(image.height / 2));
    const pixels = ctx.getImageData(0, 0, image.width, 1).data;
    const painted = (x: number) => [0, 1, 2].every(i => Math.abs(pixels[x * 4 + i] - color[i]) < 8);
    return [0, image.width - 32].map(start =>
      Array.from({ length: 32 }, (_, i) => start + i).filter(painted).length);
  }, Array.from(png));
  expect(Math.min(...edges)).toBeGreaterThanOrEqual(2);
}

for (const colorScheme of ['light', 'dark'] as const) {
  test(`${colorScheme} 키보드 초점이 주보 앞면과 말씀 그림 위에 보인다`, async ({ page }) => {
    await seedFull();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.addInitScript(theme => localStorage.setItem('jd-theme', theme), colorScheme);
    await page.goto(`#/s/${TOKEN}`);
    const paper = page.getByRole('link', { name: '이번 주 주보 보기' });
    await expect(paper).toBeVisible();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: /화면으로 바꾸기/ })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(paper).toBeFocused();
    await expectPaperFocus(paper);
    await page.keyboard.press('Enter');
    await expect(page.getByRole('button', { name: '주보 닫기' })).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    const word = page.getByRole('article', { name: '오늘 말씀' });
    await expect(word).toBeFocused();
    await expectPaperFocus(word.locator('[data-ink="word"]'));
  });
}

test('짧은 360px 화면에서 표지와 오늘 말씀의 설교 제목·본문은 가운데에 맞는다', async ({ page }) => {
  await seedFull();
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto(`#/s/${TOKEN}/bulletin`);
  for (const key of ['cover', 'word']) {
    await storyPage(page, key);
    const sheet = page.getByRole('article');
    await expect(sheet.getByText(SERMON_TITLE, { exact: true })).toHaveCSS('text-align', 'center');
    await expect(sheet.locator('p').filter({ hasText: SCRIPTURE })).toHaveCSS('text-align', 'center');
    expect(await sheet.evaluate(el => el.scrollWidth)).toBeLessThanOrEqual(360);
  }
});

for (const [book, ref] of [
  ['누가복음', '17:37–18:1'],
  ['시편', '119편 105절 - 120편 7절'],
  ['시편', '119편 105절 - 120편 176절'],
]) {
  test(`360px에서 ${book} ${ref} 범위가 옆 칸을 침범하지 않고 한 줄에 들어간다`, async ({ browser }) => {
    await seedFull();
    await seed(db => setDoc(doc(db, 'bulletins', THIS_SUNDAY), { scripture: book + ' ' + ref }, { merge: true }));
    const { page } = await openStudent(browser, '#/s/' + TOKEN + '/bulletin');
    await page.setViewportSize({ width: 360, height: 800 });
    await storyPage(page, 'order');
    const range = page.getByRole('table', { name: '예배 순서' }).getByText(ref, { exact: true });
    await expect(range).toHaveCSS('display', 'inline-block');
    const sizes = await range.evaluate(el => {
      const cell = el.closest('td')!;
      const box = cell.getBoundingClientRect();
      const text = document.createRange();
      text.selectNodeContents(el);
      const line = text.getBoundingClientRect();
      const content = document.createRange();
      content.selectNodeContents(cell);
      const block = content.getBoundingClientRect();
      return {
        lines: text.getClientRects().length,
        textWidth: line.width,
        cellWidth: box.width,
        within: line.left >= box.left && line.right <= box.right && cell.scrollWidth <= cell.clientWidth,
        center: (block.left + block.right) / 2,
        pageWidth: document.documentElement.scrollWidth,
      };
    });
    expect(sizes.lines).toBe(1);
    expect(sizes.within).toBe(true);
    expect(sizes.textWidth).toBeLessThanOrEqual(sizes.cellWidth - 4);
    expect(sizes.center).toBeCloseTo(180, 0);
    expect(sizes.pageWidth).toBe(360);
    if (ref.endsWith('176절')) {
      // 글꼴 크기를 강제로 키워도 각 숫자를 온전히 남기고 옆 칸을 넘지 않는다.
      const enlarged = await range.evaluate(el => {
        el.style.fontSize = '16px';
        const cell = el.closest('td')!;
        const numbers = Array.from(el.textContent.matchAll(/\d+/g), match => {
          const number = document.createRange();
          number.setStart(el.firstChild!, match.index);
          number.setEnd(el.firstChild!, match.index + match[0].length);
          return number.getClientRects().length;
        });
        return { fits: cell.scrollWidth <= cell.clientWidth, numbers };
      });
      expect(enlarged).toEqual({ fits: true, numbers: [1, 1, 1, 1] });
    }
  });
}

test('자료가 있는 장만 버튼과 화살표로 넘기고 줄인 움직임에서는 재생하지 않는다', async ({ page }) => {
  await seed(db => setDoc(doc(db, 'bulletins', THIS_SUNDAY), {
    ...FULL_BULLETIN, nextServers: [], attendance: null,
  }));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`#/s/${TOKEN}`);
  const ticket = page.getByRole('link', { name: '이번 주 주보 보기' });
  await ticket.click();
  const reader = page.getByRole('dialog', { name: '주보 읽기' });
  await expect(reader).toBeVisible();
  await expect(reader.getByText('1 / 3', { exact: false })).toBeVisible();
  await expect(reader.getByRole('button', { name: /자동 넘김/ })).toHaveCount(0);
  await page.keyboard.press('ArrowRight');
  await expect(reader.getByRole('table', { name: '예배 순서' })).toBeVisible();
  await reader.getByRole('button', { name: '다음 장' }).click();
  await expect(reader.getByRole('heading', { name: '오늘 말씀' })).toBeVisible();
  await expect(reader.getByRole('button', { name: /다 읽었어요/ })).toBeVisible();
  await reader.getByRole('button', { name: '이전 장' }).click();
  await page.keyboard.press('ArrowLeft');
  await expect(reader.getByRole('heading', { name: /주일예배/ })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(ticket).toBeFocused();
});

test('옆을 누르거나 가로로 밀어 이동하고 재생 중 꾹 누르면 장이 머문다', async ({ page }) => {
  await seedFull();
  await page.goto(`#/s/${TOKEN}/bulletin`);
  await storyPage(page, 'cover');
  const stage = page.locator('[data-story]');
  const bounds = (await stage.boundingBox())!;
  const spot = (fraction: number) => bounds.x + bounds.width * fraction;
  const y = bounds.y + bounds.height * .54;
  const line = await stage.getByRole('blockquote').locator('p').evaluate(el => {
    const range = document.createRange();
    range.selectNodeContents(el);
    const first = range.getClientRects()[0];
    return { x: first.x + 2, y: first.y + first.height / 2, width: first.width };
  });
  await page.mouse.move(line.x, line.y);
  await page.mouse.down();
  await page.mouse.move(line.x + line.width * .72, line.y, { steps: 8 });
  await page.mouse.up();
  expect(await page.evaluate(() => window.getSelection()?.toString().trim())).toBeTruthy();
  await expect(stage).toHaveAttribute('data-story', 'cover');

  await page.mouse.click(spot(.88), y);
  await expect(stage).toHaveAttribute('data-story', 'order');
  await page.keyboard.press('ArrowRight');
  await expect(stage).toHaveAttribute('data-story', 'word');
  await page.keyboard.press('ArrowLeft');
  await expect(stage).toHaveAttribute('data-story', 'order');
  await page.mouse.move(spot(.43), y);
  await page.mouse.down();
  await page.mouse.move(spot(.85), y, { steps: 6 });
  await page.mouse.up();
  await expect(stage).toHaveAttribute('data-story', 'order');
  const touch = await page.context().newCDPSession(page);
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: spot(.38), y }] });
  await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: spot(.38) + 32, y }] });
  await expect(stage.locator('[inert] [data-page="cover"]')).toBeAttached();
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect(stage.locator('[inert] [data-page="cover"]')).toHaveCount(0);
  await expect(stage).toHaveAttribute('data-story', 'order');
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: spot(.38), y }] });
  await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: spot(.84), y }] });
  const adjacent = stage.locator('[inert] [data-page="cover"]');
  await expect(adjacent).toBeAttached();
  const sliding = await adjacent.boundingBox();
  expect(sliding!.x).toBeCloseTo(spot(.46) - bounds.width, -1);
  await expect(stage).toHaveAttribute('data-story', 'order');
  // 손을 놓은 뒤 표지가 오른쪽으로 다 들어오다가 이전 장으로 후퇴하는 프레임이 없어야 한다.
  const movement = adjacent.evaluate(async el => {
    const left: number[] = [];
    while (el.isConnected && left.length < 120) {
      left.push(el.getBoundingClientRect().left);
      await new Promise(requestAnimationFrame);
    }
    return left;
  });
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await touch.detach();
  await expect(stage).toHaveAttribute('data-story', 'cover');
  const left = await movement;
  expect(left.length).toBeGreaterThan(0);
  expect(left.every((x, i) => !i || x >= left[i - 1] - 1)).toBe(true);
  expect((await stage.locator('article').boundingBox())!.x).toBeCloseTo(bounds.x, 0);
  await page.clock.install();
  await page.clock.fastForward(7000);
  await expect(stage).toHaveAttribute('data-story', 'cover');
  await page.getByRole('button', { name: '자동 넘김 재생' }).click();
  await page.mouse.move(spot(.52), y);
  await page.mouse.down();
  await page.clock.fastForward(7000);
  await expect(stage).toHaveAttribute('data-story', 'cover');
  await page.mouse.up();
  await page.clock.fastForward(7000);
  await expect(stage).toHaveAttribute('data-story', 'order');
});

test('넓은 작성 화면의 좁은 미리보기는 쪽수·표지·조작 버튼이 한 줄이다', async ({ page }) => {
  await seedFull();
  await page.setViewportSize({ width: 1280, height: 844 });
  await loginAsEmu(page, ADMIN, '관리자');
  await page.goto('#/t/admin/bulletin');
  const header = page.locator('[data-story="cover"] header');
  await expect(header).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  for (const width of [1280, 1100]) {
    await page.setViewportSize({ width, height: 844 });
    const label = header.locator('[aria-live]');
    const previous = page.getByRole('button', { name: '이전 장' });
    await expect(previous).toHaveCSS('white-space', 'nowrap');
    const play = header.getByRole('button', { name: '자동 넘김 재생' });
    await expect(play.locator('svg')).toBeVisible();
    const close = header.getByRole('button', { name: '미리보기 접기' });
    await expect(label.locator('[aria-hidden="true"]')).toBeVisible();
    await expect(label.locator('[aria-hidden="true"]')).toHaveText('표지', { useInnerText: true });
    expect(await label.evaluate(el =>
      el.scrollWidth <= el.clientWidth && el.clientHeight <= parseFloat(getComputedStyle(el).lineHeight) + 1,
    )).toBe(true);
    const [a, b, c] = await Promise.all([label, play, close].map(el => el.boundingBox()));
    expect(a!.x + a!.width).toBeLessThanOrEqual(b!.x);
    expect(b!.x + b!.width).toBeLessThanOrEqual(c!.x);
    // 등장 전환 중 소수점 좌표로 반올림되는 경계 상자와 별개로 실제 배치 크기를 확인한다.
    for (const control of [play, close]) {
      expect(await control.evaluate(el =>
        el instanceof HTMLButtonElement && el.offsetWidth >= 44 && el.offsetHeight >= 44,
      )).toBe(true);
    }
  }
});

test('관리 미리보기는 작성 화면 안에서 열리고 공개 범위를 바꾸면 개인 장이 빠진다', async ({ page }) => {
  await seedFull();
  await loginAsEmu(page, ADMIN, '관리자');
  await page.goto('#/t/admin/bulletin');
  await page.getByRole('button', { name: /좁은 미리보기/ }).click();
  await expect(page.getByRole('button', { name: '미리보기 접기' })).toBeFocused();
  await storyPage(page, 'people');
  await expect(page.getByRole('region', { name: '새 친구', exact: true })).toContainText('윤새봄');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('radio', { name: '공개 안내만' }).check();
  await expect(page.locator('[data-story]')).toHaveAttribute('data-story', 'cover');
  await storyPage(page, 'attendance');
  await page.getByRole('button', { name: '다음 장', exact: true }).click();
  await expect(page.locator('[data-story]')).toHaveAttribute('data-story', 'info');
  await expect(page.locator('[data-story]')).not.toContainText('고하람 목사님');
  await page.getByRole('button', { name: '미리보기 접기' }).click();
  await expect(page.getByRole('button', { name: /주일 주보 열기$/ })).toBeFocused();
  const launcher = page.getByRole('button', { name: /주일 주보 열기$/ });
  await launcher.click();
  await expect(page.getByRole('button', { name: '미리보기 접기' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(launcher).toBeFocused();
});

test('읽기 주소를 닫고 지난 호를 다녀오면 이번 호 목록과 날짜 링크로 돌아간다', async ({ page }) => {
  await seedFull();
  await seed(db => setDoc(doc(db, 'bulletins', LAST_SUNDAY), {
    ...FULL_BULLETIN, date: LAST_SUNDAY, sermonTitle: '지난 주의 말씀',
  }));
  const base = `#/s/${TOKEN}/bulletin`;
  await page.goto(base + '/read');
  await closeStory(page);
  await expect(page).toHaveURL(url => url.hash === base);
  const launcher = page.getByRole('button', { name: /주일 주보 열기$/ });
  await expect(launcher).toBeFocused();
  await page.getByRole('button', { name: '지난 주보' }).click();
  const past = page.getByRole('link', { name: /지난 주의 말씀/ });
  await past.click();
  await expect(page.getByRole('article')).toContainText('지난 주의 말씀');
  await closeStory(page);
  await expect(past).toBeFocused();
  await expect(page).toHaveURL(url => url.hash === base);
  await expect(page.getByRole('dialog')).toHaveCount(0);

  for (const path of ['/unknown', '/read/extra']) {
    await page.goto(base + path);
    await expect(launcher).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  }
});


test('열린 교사 주보 안에서 공유 실패 알림과 오프라인 상태를 확인한다', async ({ page, context }) => {
  await seedFull();
  await loginAsEmu(page, ADMIN, '관리자');
  await page.goto(`#/t/class/${TOKEN}`);
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true, value: { writeText: () => Promise.reject(new Error('denied')) },
    });
  });
  await page.getByRole('button', { name: '링크 공유' }).click();
  const message = '복사하지 못했어요. 주소 칸을 길게 눌러 복사해 주세요';
  await expect(page.getByRole('alert')).toHaveText(message);
  await page.getByRole('tab', { name: '주보' }).click();
  await storyPage(page, 'cover');
  const dialog = page.getByRole('dialog', { name: '주보 읽기' });
  await expect(dialog.getByRole('alert')).toHaveText(message);
  await dialog.getByRole('button', { name: /어두운 화면으로 바꾸기/ }).click();
  await expect(dialog.getByRole('status').filter({ hasText: '어두운 화면으로 바뀌었어요' })).toHaveCount(1);
  await expect(dialog.getByRole('alert')).toHaveText(message);
  await expect(dialog.getByRole('button', { name: '알림 닫기' })).toBeVisible();
  await dialog.getByRole('button', { name: '알림 닫기' }).click();
  await expect(dialog.getByRole('alert')).toBeEmpty();
  await context.setOffline(true);
  await expect(dialog.getByRole('status').filter({ hasText: '오프라인이에요' })).toBeVisible();
  await context.setOffline(false);
});

test('복귀할 홈 링크가 사라진 뒤 다음 이동까지 초점 요청이 남지 않는다', async ({ page }) => {
  await seedFull();
  await page.goto(`#/s/${TOKEN}`);
  const opener = page.getByRole('link', { name: '이번 주 주보 보기' });
  await opener.click();
  await expect(page.getByRole('dialog')).toBeVisible();
  const publish = (published: boolean) => seed(db =>
    setDoc(doc(db, 'bulletins', THIS_SUNDAY), { published }, { merge: true }));
  await publish(false);
  await closeStory(page);
  await expect(page.getByRole('heading', { name: '이번 주 주보가 아직 없어요' })).toBeVisible();
  await page.getByRole('tab', { name: '나', exact: true }).click();
  await publish(true);
  const home = page.getByRole('tab', { name: '홈' });
  await home.click();
  await expect(opener).toBeVisible();
  await expect(home).toBeFocused();
});

test('1280 첫 화면에서 미리보기와 저장 줄을 따로 누른다', async ({ page }) => {
  await seedFull();
  await page.setViewportSize({ width: 1280, height: 844 });
  await loginAsEmu(page, ADMIN, '관리자');
  await page.goto('#/t/admin/bulletin');
  await page.getByLabel('호수', { exact: true }).fill('견본 호수');
  await page.evaluate(() => window.scrollTo(0, 0));
  for (const name of ['다음 장', '이전 장', '초안 저장', '게시']) {
    const button = page.getByRole('button', { name, exact: true });
    await expect(button).toBeEnabled();
    await expect.poll(() => button.evaluate(el => {
      const r = el.getBoundingClientRect();
      return scrollY === 0 && el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
    }), { message: name }).toBe(true);
    if (name.endsWith(' 장')) {
      const box = await button.boundingBox();
      await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2);
    }
  }
  await expect(page.locator('[data-story]')).toHaveAttribute('data-story', 'cover');
  expect(await page.locator('aside:has([data-story])').evaluate(el => el.scrollHeight - el.clientHeight)).toBe(0);
});

test('390 주보의 뒷장은 표와 안내를 먼저 보여 주고 넘칠 때만 아래를 가리킨다', async ({ page }) => {
  await seedFull();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`#/s/${TOKEN}/bulletin`);
  for (const [key, scene] of [['servers', 'guide'], ['attendance', 'home'], ['people', 'welcome'], ['info', 'guide']]) {
    await storyPage(page, key);
    const art = page.locator('article [data-ink]');
    await expect(art).toBeVisible();
    await expect(art).toHaveAttribute('data-ink', scene);
    expect((await art.boundingBox())!.height).toBeCloseTo(169, 0);
  }
  await expect(page.getByRole('link', { name: '지도 보기' })).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('button', { name: /선생님 연락처/ })).toBeInViewport({ ratio: 1 });
  await page.setViewportSize({ width: 360, height: 540 });
  const hint = page.getByText('아래로 ↓');
  await expect(hint).toBeVisible();
  await page.locator('article').evaluate(el => el.parentElement!.scrollTo(0, el.scrollHeight));
  await expect(hint).toHaveCount(0);
});

test('자동 넘김은 끝까지 읽고 링크와 펼친 내용을 떠날 때까지 기다린다', async ({ page }) => {
  await seedFull();
  await page.setViewportSize({ width: 360, height: 410 });
  await page.goto(`#/s/${TOKEN}/bulletin`);
  await storyPage(page, 'attendance');
  const stage = page.locator('[data-story]');
  const hint = page.getByText('아래로 ↓');
  const play = page.getByRole('button', { name: '자동 넘김 재생' });
  await expect(hint).toBeVisible();
  await page.clock.install();
  await play.click();
  await page.clock.fastForward(7000);
  await expect(stage).toHaveAttribute('data-story', 'attendance');
  await page.locator('article').evaluate(el => el.parentElement!.scrollTo(0, el.scrollHeight));
  await expect(hint).toHaveCount(0);
  await page.clock.fastForward(7000);
  await expect(stage).toHaveAttribute('data-story', 'people');
  await page.setViewportSize({ width: 390, height: 1100 });
  await storyPage(page, 'order');
  await play.click();
  await stage.locator('article a').focus();
  await page.clock.fastForward(7000);
  await expect(stage).toHaveAttribute('data-story', 'order');
  await storyPage(page, 'info');
  await page.getByRole('button', { name: /섬기는 분들/ }).click();
  await expect(hint).toHaveCount(0);
  await play.click();
  await page.clock.fastForward(7000);
  await expect(page.getByRole('button', { name: '자동 넘김 멈춤' })).toBeVisible();
});

test('설교 상세에서 뒤로 가면 예배 순서의 같은 위치와 설교 링크로 돌아온다', async ({ page }) => {
  await seedFull();
  await page.setViewportSize({ width: 360, height: 360 });
  await page.goto(`#/s/${TOKEN}`);
  const opener = page.getByRole('link', { name: '이번 주 주보 보기' });
  await opener.click();
  await storyPage(page, 'order');
  const link = page.locator('article a');
  await link.scrollIntoViewIfNeeded();
  const scroll = () => page.locator('article').evaluate(el => el.parentElement!.scrollTop);
  const top = await scroll();
  await link.click();
  await expect(page).toHaveURL(/\/sermon\//);
  await page.goBack();
  await expect(page.locator('[data-story]')).toHaveAttribute('data-story', 'order');
  await expect(link).toBeFocused();
  expect(await scroll()).toBe(top);
  await closeStory(page);
  await expect(opener).toBeFocused();
});

test('390 편집기는 저장된 내용과 같으면 저장 줄이 80px 이내다', async ({ page }) => {
  await seedFull();
  await page.setViewportSize({ width: 390, height: 844 });
  await loginAsEmu(page, ADMIN, '관리자');
  for (const key of ['bulletin', 'sermon', 'info']) {
    await page.goto(`#/t/admin/${key}`);
    const bar = page.locator('[data-clean]');
    await expect(bar).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    expect((await bar.boundingBox())!.height).toBeLessThanOrEqual(80);
    for (const control of await bar.locator('a,button').all()) {
      expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
  }
});

test('넓은 학생 주보·말씀·기도는 그림과 내용을 가운데 읽기 폭에 둔다', async ({ page }) => {
  await seedFull();
  await page.setViewportSize({ width: 1280, height: 844 });
  for (const tab of ['bulletin', 'sermon', 'sermon/' + THIS_SUNDAY, 'prayer']) {
    await page.goto(`#/s/${TOKEN}/${tab}`);
    const art = page.locator('main [data-ink]').first();
    await expect(art).toBeVisible();
    const box = (await art.boundingBox())!;
    expect(box.width).toBeLessThanOrEqual(840);
    expect(box.x + box.width / 2).toBeCloseTo(640, 0);
    expect((await page.getByRole('main').boundingBox())!.width).toBeLessThanOrEqual(840);
  }
});
