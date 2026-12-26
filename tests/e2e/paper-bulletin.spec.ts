// 종이 주보와 같은 보는 화면: 한 장으로 이어진 세 칸 순서표, 예배위원·출석·새 친구·생일, 중등부 안내 카드.
// 새 친구·생일·섬기는 분들·연락처는 잠긴 문서라 학생 세션이 준비된 뒤에만 보인다.
import { expect, test } from '@playwright/test';
import { doc, setDoc } from 'firebase/firestore';
import { addDays, nearestSunday, toDateId } from '../../src/lib/dates';
import { storyPage, closeStudents, loginAsEmu, openStudent } from './helpers';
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

test('학생 첫 화면: 누르지 않고 종이 주보 순서대로 한 장에 이어진다', async ({ browser }) => {
  await seedFull();
  const { page } = await openStudent(browser, `#/s/${TOKEN}`);

  const cover = await storyPage(page, 'cover');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('주일예배');
  await expect(cover).toContainText('2026-41호');
  await expect(cover).toContainText(SERMON_TITLE);
  await expect(cover).toContainText(SCRIPTURE);
  // 표어는 이름표에 작게, 주제 말씀은 맨 아래에 접어 둔다
  await expect(cover).toContainText('함께 지어져 가는 우리');
  await expect(cover).toContainText('에베소서 2:21-22');
  const opening = cover.getByRole('region', { name: '여는 말씀' });
  await expect(opening.getByRole('heading')).toHaveText('여는 말씀');
  await expect(opening.getByRole('blockquote')).toContainText(FULL_BULLETIN.opening.text);
  await expect(opening.getByText(FULL_BULLETIN.opening.ref)).toBeVisible();

  // 넘기는 장치가 없다: 모든 구역이 이미 그려져 있고 종이 순서를 따른다
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /다음 장|이전 장|주보 열기|주보 닫기|자동 넘김/ })).toHaveCount(0);
  await expect(page.getByRole('region', { name: '이번 달 생일' })).toBeVisible();
  expect(await page.locator('[data-part]').evaluateAll(els => els.map(el => el.getAttribute('data-part'))))
    .toEqual(['cover', 'order', 'word', 'servers', 'attendance', 'people', 'info']);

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

  const word = await storyPage(page, 'word');
  await expect(word.getByRole('heading', { name: '오늘 말씀' })).toBeVisible();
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
  await expect(birthdays.getByText('김하늘')).toBeVisible();
  await expect(birthdays).toContainText('11월 20일');

  const info = await storyPage(page, 'info');
  await expect(page.getByRole('heading', { name: '중등부 안내' })).toBeVisible();
  const verse = info.getByText(/함께 지어져 가느니라/);
  await expect(verse).toBeHidden();
  await info.getByRole('button', { name: /올해 표어 말씀/ }).click();
  await expect(verse).toBeVisible();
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

    // 세션이 정말 실패했는지 기도 탭에서 확인한다(failed 면 올리기를 누를 수 있다)
    await page.getByRole('tab', { name: '기도' }).click();
    await expect(page.getByRole('button', { name: '우리 반에 올리기' })).toBeEnabled({ timeout: 12000 });
    await page.getByRole('tab', { name: '주보' }).click();

    await storyPage(page, 'order');
    await storyPage(page, 'attendance');
    await expect(page.getByRole('heading', { name: '지난 주 함께한 인원' })).toBeVisible();
    await storyPage(page, 'info');
    await expect(page.getByText(/02-000-0000/)).toBeVisible();
    await expect(page.locator('[data-part="people"]')).toHaveCount(0);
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

test('선생님 첫 화면에서도 같은 주보가 보인다', async ({ page }) => {
  await seedFull();
  await loginAsEmu(page, ADMIN, '관리자');
  await expect(page.getByRole('tab', { name: '주보' })).toHaveAttribute('aria-selected', 'true');
  await storyPage(page, 'order');
  await expect(page.getByRole('heading', { name: '예배 순서', exact: true })).toBeVisible();
  const order = page.getByRole('table', { name: '예배 순서' });
  await expect(order).toContainText(SERMON_TITLE);
  await expect(order.getByRole('link')).toHaveCount(0);
  const word = await storyPage(page, 'word');
  await expect(word).toContainText('감사는 지금 있는 자리에서 시작돼요.');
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
  expect(await page.locator('[data-part]').evaluateAll(els => els.map(el => el.getAttribute('data-part'))))
    .toEqual(['cover', 'order']);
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
    const range = table.getByText('17장 11-19절', { exact: true });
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

  // 지난 주보는 맨 아래 접힌 목록에서 고르고, 「이번 주 주보」로 돌아온다
  const archive = page.getByRole('button', { name: /지난 주보/ });
  const last = page.getByRole('link', { name: /서로를 세우는 한 주/ });
  await expect(last).toBeHidden();
  await archive.focus();
  await page.keyboard.press('Enter');
  await expect(last).toBeVisible();
  await last.click();
  await expect(page).toHaveURL(url => url.hash === `#/s/${TOKEN}/bulletin/${LAST_SUNDAY}`);
  await expect(page.locator('[data-bulletin]')).toHaveAttribute('data-bulletin', LAST_SUNDAY);
  await storyPage(page, 'order');
  await expect(page.getByRole('table', { name: '예배 순서' })).toContainText('서로를 세우는 한 주');
  await expect(page.getByRole('tab', { name: '주보' })).toHaveAttribute('aria-selected', 'true');
  await page.getByRole('link', { name: '이번 주 주보' }).click();
  await expect(page).toHaveURL(url => url.hash === `#/s/${TOKEN}`);
  await expect(page.getByRole('table', { name: '예배 순서' })).toContainText(SERMON_TITLE);
});

test('학생 주보·말씀·기도·나 화면의 HTML 에 반 ID 가 없다', async ({ browser }) => {
  await seedFull();
  const { page } = await openStudent(browser, `#/s/${TOKEN}`);
  // 세션이 준비되어 잠긴 구역(새 친구·생일·섬기는 분들)까지 그려진 상태에서 본다
  await page.getByRole('tab', { name: '기도' }).click();
  await expect(page.getByRole('button', { name: '우리 반에 올리기', exact: true })).toBeEnabled();
  await expect(page.getByRole('tab')).toHaveText(['주보', '기도', '나']);
  for (const tab of ['주보', '기도', '나']) {
    await page.getByRole('tab', { name: tab }).click();
    await expect(page.getByRole('tab', { name: tab })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByText('불러오는 중이에요')).toHaveCount(0);
    if (tab === '주보') {
      for (const key of ['order', 'attendance', 'people', 'info']) await storyPage(page, key);
    }
    const html = await page.content();
    expect(html, `${tab} 화면에 반 ID`).not.toContain(CLASS_ID);
  }
  for (const path of ['sermon', `sermon/${THIS_SUNDAY}`]) {
    await page.goto(`#/s/${TOKEN}/${path}`);
    await expect(page.getByText(SERMON_TITLE).first()).toBeVisible();
    expect(await page.content(), `${path} 화면에 반 ID`).not.toContain(CLASS_ID);
  }
});

test('짧은 360px 화면에서 맨 위의 설교 제목·본문은 가운데에 맞는다', async ({ page }) => {
  await seedFull();
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto(`#/s/${TOKEN}/bulletin`);
  const cover = await storyPage(page, 'cover');
  await expect(cover.getByText(SERMON_TITLE, { exact: true })).toHaveCSS('text-align', 'center');
  await expect(cover.locator('p').filter({ hasText: SCRIPTURE })).toHaveCSS('text-align', 'center');
  expect(await page.locator('[data-bulletin]').evaluate(el => el.scrollWidth)).toBeLessThanOrEqual(360);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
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

test('관리 미리보기는 작성 화면 안에서 한 장으로 열리고 공개 범위를 바꾸면 개인 구역이 빠진다', async ({ page }) => {
  await seedFull();
  await loginAsEmu(page, ADMIN, '관리자');
  await page.goto('#/t/admin/bulletin');
  await page.getByRole('button', { name: /좁은 미리보기/ }).click();
  const preview = page.locator('#editor-preview [data-bulletin]');
  await expect(preview).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  // 작성 화면의 제목이 하나뿐이게 미리보기 제목은 한 단계 내린다
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  await expect(preview.locator('[data-part="people"]').getByRole('region', { name: '새 친구', exact: true })).toContainText('윤새봄');
  await page.getByRole('radio', { name: '공개 안내만' }).check();
  await expect(preview.locator('[data-part="people"]')).toHaveCount(0);
  await expect(preview.locator('[data-part="attendance"]')).toBeVisible();
  await expect(preview.locator('[data-part="info"]')).not.toContainText('고하람 목사님');
  await page.getByRole('button', { name: /좁은 미리보기/ }).click();
  await expect(preview).toHaveCount(0);
});

test('1280 작성 화면은 미리보기가 제 상자 안에서만 내려가고 저장 줄을 가리지 않는다', async ({ page }) => {
  await seedFull();
  await page.setViewportSize({ width: 1280, height: 844 });
  await loginAsEmu(page, ADMIN, '관리자');
  await page.goto('#/t/admin/bulletin');
  const preview = page.locator('#editor-preview [data-bulletin]');
  await expect(preview).toBeVisible();
  await page.getByLabel('호수', { exact: true }).fill('견본 호수');
  await expect(preview).toContainText('견본 호수');
  await page.evaluate(() => window.scrollTo(0, 0));
  expect(await preview.evaluate(el => getComputedStyle(el).overflowY)).toBe('auto');
  expect(await preview.evaluate(el => el.scrollHeight > el.clientHeight)).toBe(true);
  for (const name of ['초안 저장', '게시']) {
    const button = page.getByRole('button', { name, exact: true });
    await expect(button).toBeEnabled();
    await expect.poll(() => button.evaluate(el => {
      const r = el.getBoundingClientRect();
      return scrollY === 0 && el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
    }), { message: name }).toBe(true);
  }
});

test('설교를 읽고 뒤로 가면 주보의 읽던 자리로 돌아온다', async ({ page }) => {
  await seedFull();
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto(`#/s/${TOKEN}`);
  const link = (await storyPage(page, 'word')).getByRole('link', { name: '말씀 자세히 보기' });
  await link.scrollIntoViewIfNeeded();
  const y = () => page.evaluate(() => scrollY);
  const top = await y();
  expect(top).toBeGreaterThan(300);
  await link.click();
  await expect(page).toHaveURL(/\/sermon\//);
  // 설교는 맨 위에서 시작하고, 주보 탭은 켜진 채로 남는다
  await expect(page.getByRole('heading', { name: SERMON_TITLE })).toBeVisible();
  await expect.poll(y).toBe(0);
  await expect(page.getByRole('tab', { name: '주보' })).toHaveAttribute('aria-selected', 'true');
  await page.goBack();
  await expect(link).toBeVisible();
  await expect.poll(y).toBe(top);
  // 설교 화면의 「주보」 링크로 돌아와도 맨 위에서 다시 시작한다
  await link.click();
  await page.getByRole('link', { name: '주보', exact: true }).click();
  await expect(page).toHaveURL(url => url.hash === `#/s/${TOKEN}`);
  await expect(page.getByRole('table', { name: '예배 순서' })).toBeVisible();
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
