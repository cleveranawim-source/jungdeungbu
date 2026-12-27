// 종이 주보와 같은 보는 화면: 네 면(앞표지 → 주일예배 → 생일·반별명단 → 예배안내)을 옆으로 넘겨 읽는다.
// 반별 명단·드린 예물·새 친구·생일·섬기는 분들·연락처까지 로그인 없이 누구나 읽는다(금액은 어디에도 없다).
import { expect, test } from '@playwright/test';
import { doc, setDoc } from 'firebase/firestore';
import { addDays, nearestSunday, toDateId } from '../../src/lib/dates';
import { faceSettled, storyPage, closeVisitors, loginAsEmu, openVisitor } from './helpers';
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
      roster: {
        sunday: LAST_SUNDAY,
        classes: [{
          name: '1-1', teachers: ['강다은', '허예준'],
          students: [{ name: '김하늘', present: true }, { name: '박별', present: false }],
        }],
      },
      offerings: { sunday: LAST_SUNDAY, tithe: ['문새봄'], thanks: [], weekly: ['김하늘', '무명'] },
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

test.afterEach(closeVisitors);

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

test('누구나 보는 첫 화면: 종이 주보처럼 네 면을 차례로 넘겨 읽는다', async ({ browser }) => {
  await seedFull();
  const { page } = await openVisitor(browser, '#/');
  const sheet = page.locator('[data-bulletin]');
  const tabs = sheet.getByRole('navigation', { name: '주보 면' }).getByRole('button');
  await expect(tabs).toHaveText([/앞표지/, /주일예배/, /생일·반별명단/, /예배안내/]);
  await expect(tabs.nth(0)).toHaveAttribute('aria-current', 'true');
  // 화면 제목은 하나이고 어느 면에서도 읽힌다
  await expect(page.getByRole('heading', { level: 1 })).toContainText('주일예배 주보');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // 면과 구역은 종이 주보의 순서를 따른다
  expect(await sheet.locator('[data-face]').evaluateAll(els => els.map(el => [
    el.getAttribute('data-face'), ...Array.from(el.querySelectorAll('[data-part]'), part => part.getAttribute('data-part')),
  ]))).toEqual([
    ['cover'],
    ['worship', 'opening', 'order', 'word', 'servers', 'attendance'],
    ['people', 'birthdays', 'roster', 'offerings'],
    ['guide', 'etiquette', 'place', 'selfcheck', 'contacts', 'servants'],
  ]);

  // 1면 앞표지: 호수·날짜, 표어, 표어 말씀
  const cover = await storyPage(page, 'cover');
  await expect(cover).toContainText('2026-41호');
  await expect(cover).toContainText('주일예배');
  await expect(cover).toContainText('함께 지어져 가는 우리');
  await expect(cover.getByRole('blockquote')).toContainText('함께 지어져 가느니라');
  await expect(cover).toContainText('에베소서 2:21-22');
  // 펼치지 않은 면은 읽히지도 눌리지도 않는다
  for (const key of ['worship', 'people', 'guide']) await expect(sheet.locator(`[data-face="${key}"]`)).toHaveAttribute('inert', '');

  // 「다음 면」으로 2면 주일예배
  await cover.getByRole('button', { name: /다음 면/ }).click();
  await expect(tabs.nth(1)).toHaveAttribute('aria-current', 'true');
  await faceSettled(page, 'worship');
  await expect(cover).toHaveAttribute('inert', '');
  // 누른 단추가 든 면은 닫히므로, 초점은 새 면의 제목으로 옮겨 간다(키보드·화면 읽기가 길을 잃지 않게)
  await expect(page.getByRole('heading', { name: '주일예배', exact: true })).toBeFocused();
  // 손가락으로 민 것처럼 종이를 옆으로 밀어도 지금 면이 따라 바뀐다(이름표 단추를 누르지 않고)
  const pager = sheet.locator('[data-face="worship"]').locator('..');
  await pager.evaluate((el) => el.scrollTo({ left: el.clientWidth * 2 }));
  await expect(tabs.nth(2)).toHaveAttribute('aria-current', 'true');
  await expect(sheet.locator('[data-face="worship"]')).toHaveAttribute('inert', '');
  await pager.evaluate((el) => el.scrollTo({ left: el.clientWidth }));
  await expect(tabs.nth(1)).toHaveAttribute('aria-current', 'true');
  await faceSettled(page, 'worship');
  await expect(page.getByRole('heading', { name: '주일예배', exact: true })).toBeVisible();
  const opening = await storyPage(page, 'opening');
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

  const word = await storyPage(page, 'word');
  await expect(word.getByRole('heading', { name: '오늘 말씀' })).toBeVisible();
  await expect(word).toContainText('감사는 지금 있는 자리에서 시작돼요.');
  await expect(word).not.toContainText(FULL_BULLETIN.opening.ref);
  await expect(word).not.toContainText(FULL_BULLETIN.opening.text);
  await expect(word.getByRole('link', { name: '말씀 자세히 보기' })).toHaveAttribute('href', `#/sermon/${THIS_SUNDAY}`);
  const servers = await storyPage(page, 'servers');
  await expect(servers.getByRole('heading', { name: '다음 주 예배위원' })).toBeVisible();
  await expect(servers.getByText('한가람 학생')).toBeVisible();
  const attendance = await storyPage(page, 'attendance');
  await expect(attendance.getByRole('heading', { name: /지난 주 출석/ })).toBeVisible();
  await expect(attendance).toContainText('33 / 55명');
  await expect(attendance).toContainText('13 / 15명');

  // 3면 생일·반별명단: 생일, 반별 명단(지난주에 온 학생은 진하게), 새 친구, 하나님께 드린 예물
  const birthdays = await storyPage(page, 'birthdays');
  await expect(tabs.nth(2)).toHaveAttribute('aria-current', 'true');
  await expect(birthdays.getByRole('heading', { name: /생일을 축하해요/ })).toBeVisible();
  await expect(birthdays).toContainText('김하늘');
  await expect(birthdays).toContainText('11월 20일');

  const roster = await storyPage(page, 'roster');
  await expect(roster.getByRole('heading', { name: /반별명단/ })).toContainText('진한 글씨: 지난주 출석자');
  await expect(roster).toContainText('1학년 1반');
  await expect(roster).toContainText('강다은 · 허예준');
  const students = roster.getByRole('list', { name: '1학년 1반 학생' }).getByRole('listitem');
  await expect(students).toHaveText(['김하늘 출석', '박별']);
  await expect(students.nth(0)).toHaveAttribute('data-present', 'true');
  await expect(students.nth(1)).not.toHaveAttribute('data-present');
  // 눈으로도 구별된다: 온 학생이 더 굵다
  const weight = (i: number) => students.nth(i).evaluate(el => Number(getComputedStyle(el).fontWeight));
  expect(await weight(0)).toBeGreaterThan(await weight(1));
  await expect(roster).toContainText('푸른열매(새친구)');
  await expect(roster.getByRole('list', { name: '새 친구' }).getByRole('listitem')).toHaveText(['윤새봄', '문하람']);
  // 명단이 실린 주보에는 숫자만 적은 반별 표를 또 그리지 않는다
  await expect(page.getByRole('table', { name: '반별 출석' })).toHaveCount(0);

  const gifts = await storyPage(page, 'offerings');
  await expect(gifts.getByRole('heading', { name: /하나님께 드린 예물/ })).toBeVisible();
  await expect(gifts.locator('dl > div')).toHaveText(['십일조문새봄', '감사헌금—', '주일헌금김하늘, 무명']);
  // 금액은 어디에도 없다
  await expect(gifts).not.toContainText(/\d[\d,]*\s*원/);

  // 4면 예배안내: 에티켓, 예배장소, 자기 점검, 연락처, 섬기는 분들
  const guide = await storyPage(page, 'guide');
  await expect(tabs.nth(3)).toHaveAttribute('aria-current', 'true');
  await expect(guide.getByRole('heading', { name: '예배안내', exact: true })).toBeVisible();
  await expect(guide.locator('[data-part="etiquette"]')).toContainText('예배시작은 9:30이며');
  await expect(guide.locator('[data-part="place"]')).toContainText('명지대학교교회');
  await expect(guide.getByRole('link', { name: '지도 보기' })).toHaveAttribute('href', 'https://example.com/map');
  await expect(guide.locator('[data-part="selfcheck"]').getByRole('listitem')).toHaveCount(6);
  await expect(guide.getByRole('link', { name: /02-000-0000/ })).toHaveAttribute('href', 'tel:020000000');
  await expect(guide.getByRole('link', { name: /010-0000-0000/ })).toBeVisible();
  const servants = guide.locator('[data-part="servants"]');
  await expect(servants.getByText('담당', { exact: true })).toBeVisible();
  await expect(servants.getByText('고하람 목사', { exact: true })).toBeVisible();
  // 마지막 면에는 「다음 면」이 없고 「앞 면」으로 돌아간다
  await expect(guide.getByRole('button', { name: /다음 면/ })).toHaveCount(0);
  await guide.getByRole('button', { name: /앞 면/ }).click();
  await expect(tabs.nth(2)).toHaveAttribute('aria-current', 'true');
  await faceSettled(page, 'people');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
});

test('로그인 서버에 닿지 못하는 기기에서도 주보 네 면이 모두 보인다', async ({ browser }) => {
  await seedFull();
  const context = await browser.newContext({
    baseURL: test.info().project.use.baseURL,
    viewport: { width: 390, height: 844 },
  });
  try {
    // 누구나 보는 화면은 로그인(익명 포함)을 쓰지 않는다: 인증 서버가 막혀 있어도 반별 명단·드린 예물·연락처까지 읽는다
    let authCalls = 0;
    await context.route('**/identitytoolkit.googleapis.com/**', (r) => { authCalls++; return r.abort(); });
    await context.route('**/127.0.0.1:9099/**', (r) => { authCalls++; return r.abort(); }); // Auth 에뮬레이터
    const page = await context.newPage();
    await page.goto('#/');
    await storyPage(page, 'order');
    await expect(page.getByRole('heading', { name: '예배 순서', exact: true })).toBeVisible();
    const attendance = await storyPage(page, 'attendance');
    await expect(attendance.getByRole('heading', { name: /지난 주 출석/ })).toBeVisible();
    const roster = await storyPage(page, 'roster');
    await expect(roster.getByRole('list', { name: '1학년 1반 학생' })).toContainText('김하늘');
    await expect(roster.getByRole('list', { name: '새 친구' })).toContainText('윤새봄');
    await expect(await storyPage(page, 'offerings')).toContainText('문새봄');
    const contacts = await storyPage(page, 'contacts');
    await expect(contacts.getByText(/02-000-0000/)).toBeVisible();
    await expect(contacts.getByText(/010-0000-0000/)).toBeVisible();
    // 오류 카드 없음, 인증 서버를 부르지도 않는다
    await expect(page.getByText('불러오지 못했어요')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /다시 시도|다시 불러오기/ })).toHaveCount(0);
    expect(authCalls).toBe(0);
  } finally {
    await context.close();
  }
});

test('관리자 첫 화면에서도 같은 주보가 보인다', async ({ page }) => {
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
  const roster = await storyPage(page, 'roster');
  await expect(roster.getByRole('list', { name: '새 친구' })).toContainText('윤새봄');
  await expect(roster.getByRole('list', { name: '1학년 1반 학생' })).toContainText('박별');
  await expect((await storyPage(page, 'contacts')).getByText(/010-0000-0000/)).toBeVisible();
});

test('비어 있는 덧붙임은 구역을 그리지 않는다', async ({ browser }) => {
  await seed((db) => setDoc(doc(db, 'bulletins', THIS_SUNDAY), {
    ...FULL_BULLETIN,
    issue: '', leader: '', opening: { text: '', ref: '' }, nextServers: [], attendance: null,
    order: [{ type: '설교', title: '', detail: '' }],
  }));
  const { page } = await openVisitor(browser, '#/');
  await storyPage(page, 'order');
  await expect(page.getByRole('heading', { name: '예배 순서', exact: true })).toBeVisible();
  await expect(page.getByRole('table', { name: '예배 순서' }).getByText(SERMON_TITLE)).toBeVisible();
  await expect(page.getByText('다음 주 예배위원')).toHaveCount(0);
  await expect(page.getByText('지난 주 출석')).toHaveCount(0);
  await expect(page.getByText('새친구')).toHaveCount(0);
  await expect(page.getByText('생일을 축하해요')).toHaveCount(0);
  await expect(page.getByText('하나님께 드린 예물')).toHaveCount(0);
  await expect(page.getByText('섬기는 분들')).toHaveCount(0);
  await expect(page.getByText('인도:')).toHaveCount(0);
  await expect(page.getByText('* 표가 있는 순서에는 함께 일어서요.')).toHaveCount(0);
  // 네 면은 그대로 있고, 늘 싣는 「예배 전 자기 점검」만 남는다
  // 순서표에 성경봉독 줄이 없으면 본문은 「오늘 말씀」에 적는다
  await expect(await storyPage(page, 'word')).toContainText(SCRIPTURE);
  expect(await page.locator('[data-part]').evaluateAll(els => els.map(el => el.getAttribute('data-part'))))
    .toEqual(['order', 'word', 'selfcheck']);
  await expect(await storyPage(page, 'people')).toContainText('이 주보에는 생일과 명단이 실리지 않았어요.');
});

test('360px 다크 모드에서도 왼쪽 순서·가운데 내용·오른쪽 담당을 읽고 키보드로 지난 주보를 펼친다', async ({ browser }) => {
  await seedFull();
  await seed((db) => setDoc(doc(db, 'bulletins', LAST_SUNDAY), { ...FULL_BULLETIN, date: LAST_SUNDAY, sermonTitle: '서로를 세우는 한 주' }));
  const { page } = await openVisitor(browser, '#/');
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
  await expect(page).toHaveURL(url => url.hash === `#/bulletin/${LAST_SUNDAY}`);
  await expect(page.locator('[data-bulletin]')).toHaveAttribute('data-bulletin', LAST_SUNDAY);
  await storyPage(page, 'order');
  await expect(page.getByRole('table', { name: '예배 순서' })).toContainText('서로를 세우는 한 주');
  await expect(page.getByRole('tab', { name: '주보' })).toHaveAttribute('aria-selected', 'true');
  await page.getByRole('link', { name: '이번 주 주보' }).click();
  await expect(page).toHaveURL(url => url.hash === '#/');
  await expect(page.getByRole('table', { name: '예배 순서' })).toContainText(SERMON_TITLE);
});

test('누구나 보는 주보·말씀·기도 화면의 HTML 에 반 ID 가 없다', async ({ browser }) => {
  await seedFull();
  const { page } = await openVisitor(browser, '#/');
  await expect(page.getByRole('tab')).toHaveText(['주보', '기도']);
  for (const tab of ['주보', '기도']) {
    await page.getByRole('tab', { name: tab }).click();
    await expect(page.getByRole('tab', { name: tab })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByText('불러오는 중이에요')).toHaveCount(0);
    if (tab === '주보') {
      for (const key of ['order', 'attendance', 'roster', 'offerings', 'guide']) await storyPage(page, key);
    }
    const html = await page.content();
    expect(html, `${tab} 화면에 반 ID`).not.toContain(CLASS_ID);
  }
  for (const path of ['sermon', `sermon/${THIS_SUNDAY}`]) {
    await page.goto(`#/${path}`);
    await expect(page.getByText(SERMON_TITLE).first()).toBeVisible();
    expect(await page.content(), `${path} 화면에 반 ID`).not.toContain(CLASS_ID);
  }
});

test('짧은 360px 화면에서 앞표지의 날짜·표어·말씀은 가운데에 맞고 옆으로 넘치지 않는다', async ({ page }) => {
  await seedFull();
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto('#/');
  const cover = await storyPage(page, 'cover');
  for (const part of [cover.getByText(/^\d+월 \d+일 주일예배$/), cover.getByRole('blockquote').locator('p')]) {
    await expect(part).toHaveCSS('text-align', 'center');
    const box = (await part.boundingBox())!;
    expect(box.x + box.width / 2).toBeCloseTo(180, 0);
  }
  // 네 면의 이름표는 한 줄에 모두 들어온다
  const tabs = page.getByRole('navigation', { name: '주보 면' }).getByRole('button');
  for (const tab of await tabs.all()) await expect(tab).toBeInViewport({ ratio: 1 });
  for (const key of ['worship', 'people', 'guide', 'cover']) {
    await storyPage(page, key);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), key).toBe(360);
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
    const { page } = await openVisitor(browser, '#/');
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

test('관리 미리보기는 작성 화면 안에서 네 면을 아래로 이어 보여 주고 누구나 보는 화면과 같은 구역을 담는다', async ({ page }) => {
  await seedFull();
  await loginAsEmu(page, ADMIN, '관리자');
  await page.goto('#/t/admin/bulletin');
  await page.getByRole('button', { name: /좁은 미리보기/ }).click();
  const preview = page.locator('#editor-preview [data-bulletin]');
  await expect(preview).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  // 작성 화면의 제목이 하나뿐이게 미리보기 제목은 한 단계 내린다
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  // 미리보기는 넘기지 않는다: 네 면이 아래로 이어지고 모두 읽힌다
  await expect(preview.getByRole('navigation', { name: '주보 면' })).toHaveCount(0);
  await expect(preview.locator('[data-face]')).toHaveCount(4);
  await expect(preview.locator('[data-face][inert]')).toHaveCount(0);
  await expect(preview.locator('[data-part="roster"]').getByRole('list', { name: '새 친구' })).toContainText('윤새봄');
  await expect(preview.locator('[data-part="roster"]').getByRole('list', { name: '1학년 1반 학생' })).toContainText('김하늘');
  // 보이는 화면이 하나뿐이라 범위를 고르는 칸은 없다
  await expect(page.locator('#editor-preview').getByRole('radio')).toHaveCount(0);
  await expect(preview.locator('[data-part="attendance"]')).toBeVisible();
  await expect(preview.locator('[data-part="contacts"]')).toContainText('고하람 목사님');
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

test('설교를 읽고 뒤로 가면 주보의 읽던 면과 읽던 자리로 돌아온다', async ({ page }) => {
  await seedFull();
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto('#/');
  const tabs = page.getByRole('navigation', { name: '주보 면' }).getByRole('button');
  const link = (await storyPage(page, 'word')).getByRole('link', { name: '말씀 자세히 보기' });
  await link.scrollIntoViewIfNeeded();
  const y = () => page.evaluate(() => scrollY);
  const top = await y();
  expect(top).toBeGreaterThan(0);
  await link.click();
  await expect(page).toHaveURL(/\/sermon\//);
  // 설교는 맨 위에서 시작하고, 주보 탭은 켜진 채로 남는다
  await expect(page.getByRole('heading', { name: SERMON_TITLE })).toBeVisible();
  await expect.poll(y).toBe(0);
  await expect(page.getByRole('tab', { name: '주보' })).toHaveAttribute('aria-selected', 'true');
  await page.goBack();
  // 앞표지가 아니라 읽던 2면으로 돌아온다
  await expect(tabs.nth(1)).toHaveAttribute('aria-current', 'true');
  await faceSettled(page, 'worship');
  await expect(link).toBeInViewport();
  await expect.poll(y).toBe(top);
  // 설교 화면의 「주보」 링크로 돌아오면 앞표지, 맨 위에서 다시 시작한다
  await link.click();
  await page.getByRole('link', { name: '주보', exact: true }).click();
  await expect(page).toHaveURL(url => url.hash === '#/');
  await expect(tabs.nth(0)).toHaveAttribute('aria-current', 'true');
  await expect.poll(y).toBe(0);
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

test('넓은 화면의 주보·말씀·기도는 그림과 내용을 가운데 읽기 폭에 둔다', async ({ page }) => {
  await seedFull();
  await page.setViewportSize({ width: 1280, height: 844 });
  for (const tab of ['', 'sermon', 'sermon/' + THIS_SUNDAY, 'prayer']) {
    await page.goto(`#/${tab}`);
    const art = page.locator('main [data-ink]').first();
    await expect(art).toBeVisible();
    const box = (await art.boundingBox())!;
    expect(box.width).toBeLessThanOrEqual(840);
    expect(box.x + box.width / 2).toBeCloseTo(640, 0);
    expect((await page.getByRole('main').boundingBox())!.width).toBeLessThanOrEqual(840);
  }
});
