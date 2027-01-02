// 종이 주보와 같은 내용을 휴대폰에 맞게 네 탭에 나눠 싣는다: 이번 주(말씀·예배 순서) · 소식(알림·생일·새 친구) ·
// 우리 반(출석·반별 명단·드린 예물·섬기는 분들) · 안내(표어·장소·에티켓·연락처). 지난 주보와 관리자 화면은 한 장에 이어 보인다.
// 반별 명단·드린 예물·새 친구·생일·섬기는 분들·연락처까지 로그인 없이 누구나 읽는다(금액은 어디에도 없다).
import { expect, test } from '@playwright/test';
import { doc, setDoc } from 'firebase/firestore';
import { addDays, formatMonthDay, nearestSunday, toDateId } from '../../src/lib/dates';
import { storyPage, closeVisitors, loginAsEmu, openTab, openVisitor } from './helpers';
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

const parts = (page: import('@playwright/test').Page) =>
  page.locator('main [data-part]').evaluateAll(els => els.map(el => el.getAttribute('data-part')));

test('누구나 보는 화면: 종이 주보의 내용을 네 탭에 나눠 싣는다', async ({ browser }) => {
  await seedFull();
  const { page } = await openVisitor(browser, '#/');
  await expect(page.getByRole('tab')).toHaveText(['이번 주', '소식', '우리 반', '안내', '리조이스']);
  await expect(page.getByRole('tab', { name: '이번 주' })).toHaveAttribute('aria-selected', 'true');
  // 화면 제목은 하나(올해 표어)이고, 머리에 날짜와 호수가 있다
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('함께 지어져 가는 우리');
  const mast = page.locator('[data-mast]');
  await expect(mast).toContainText(`${formatMonthDay(THIS_SUNDAY)} 주일`);
  await expect(mast).toContainText('2026-41호');
  await expect(page.getByRole('dialog')).toBeHidden();

  // ---- 이번 주: 언제·어디서 → 오늘 말씀 → 예배 순서(여는 말씀 포함) → 다음 주 예배위원
  await expect(page.getByRole('table', { name: '예배 순서' })).toBeVisible();
  expect(await parts(page)).toEqual(['when', 'word', 'order', 'opening', 'servers']);
  const when = page.locator('[data-part="when"]');
  await expect(when).toContainText('주일 오전 9:30');
  await expect(when).toContainText('명지대학교교회');

  const word = await storyPage(page, 'word');
  await expect(word.getByRole('heading', { name: '오늘 말씀' })).toBeVisible();
  await expect(word).toContainText(SERMON_TITLE);
  await expect(word).toContainText(SCRIPTURE);
  await expect(word).toContainText('감사는 지금 있는 자리에서 시작돼요.');
  await expect(word).not.toContainText(FULL_BULLETIN.opening.ref);
  await expect(word.getByRole('link', { name: '오늘 말씀 읽기' })).toHaveAttribute('href', `#/sermon/${THIS_SUNDAY}`);

  const orderPart = await storyPage(page, 'order');
  await expect(orderPart.getByRole('heading', { name: '예배 순서', exact: true })).toBeVisible();
  await expect(orderPart).toContainText('인도 정한결 선생님');
  const opening = orderPart.locator('[data-part="opening"]');
  await expect(opening).toContainText(FULL_BULLETIN.opening.text);
  await expect(opening.getByText(FULL_BULLETIN.opening.ref)).toBeVisible();

  // 순서표: 4줄, 둘째 줄은 일어서는 순서
  const order = page.getByRole('table', { name: '예배 순서' });
  const rows = order.locator('tbody').getByRole('row');
  await expect(rows).toHaveCount(4);
  await expect(rows.nth(1)).toContainText('일어서서');
  await expect(rows.nth(1)).toContainText('사도신경');
  await expect(rows.nth(1)).toContainText('다함께');
  await expect(rows.nth(0)).toContainText('리조이스 찬양팀');
  await expect(orderPart.getByText('＊ 표가 있는 순서에는 함께 일어서요.')).toHaveCount(1);
  // 설교 줄 안의 설교 링크, 성경봉독 줄의 본문
  await expect(rows.nth(3).getByRole('link', { name: SERMON_TITLE })).toHaveAttribute('href', `#/sermon/${THIS_SUNDAY}`);
  await expect(rows.nth(3)).toContainText('고하람 목사님');
  await expect(rows.nth(2)).toContainText(SCRIPTURE);
  await expect(order.getByRole('rowgroup')).toHaveCount(2);
  await expect(order.getByRole('columnheader')).toHaveText(['순서', '제목', '담당']);
  await expect(rows.nth(2).getByRole('rowheader')).toHaveAccessibleName('성경봉독');

  const servers = await storyPage(page, 'servers');
  await expect(servers.getByRole('heading', { name: '다음 주 예배위원' })).toBeVisible();
  await expect(servers.getByText('한가람 학생')).toBeVisible();

  // ---- 소식: 이번 달 생일, 새 친구
  const birthdays = await storyPage(page, 'birthdays');
  await expect(page.getByRole('tab', { name: '소식' })).toHaveAttribute('aria-selected', 'true');
  expect(await parts(page)).toEqual(['birthdays', 'newfriends']);
  await expect(birthdays).toContainText('생일을 축하해요');
  await expect(birthdays).toContainText('김하늘');
  await expect(birthdays).toContainText('11월 20일');
  const friends = page.locator('[data-part="newfriends"]');
  await expect(friends).toContainText('푸른열매');
  await expect(friends.getByRole('list', { name: '새 친구' }).getByRole('listitem')).toHaveText(['윤새봄', '문하람']);

  // ---- 우리 반: 지난주 인원, 반별 명단(지난주에 온 학생은 진하게), 하나님께 드린 예물, 섬기는 분들
  const attendance = await storyPage(page, 'attendance');
  expect(await parts(page)).toEqual(['attendance', 'roster', 'offerings', 'servants']);
  await expect(attendance.getByRole('heading', { name: '지난주 함께한 인원' })).toBeVisible();
  await expect(attendance).toContainText(`${formatMonthDay(LAST_SUNDAY)} 주일 · 학생 55명 가운데`);
  await expect(attendance.locator('strong')).toHaveText('33명');
  await expect(attendance).toContainText('교사 13 / 15명');

  const roster = await storyPage(page, 'roster');
  await expect(roster.getByRole('heading', { name: '반별 명단' })).toBeVisible();
  await expect(roster).toContainText('진한 이름: 지난 주 출석');
  await expect(roster.getByRole('group', { name: '반' }).getByRole('button')).toHaveText(['1학년 1반']);
  await expect(roster).toContainText('강다은 · 허예준');
  const students = roster.getByRole('list', { name: '1학년 1반 학생' }).getByRole('listitem');
  await expect(students).toHaveText(['김하늘 출석', '박별']);
  await expect(students.nth(0)).toHaveAttribute('data-present', 'true');
  await expect(students.nth(1)).not.toHaveAttribute('data-present');
  // 눈으로도 구별된다: 온 학생이 더 굵다
  const weight = (i: number) => students.nth(i).evaluate(el => Number(getComputedStyle(el.firstElementChild ?? el).fontWeight));
  expect(await weight(0)).toBeGreaterThan(await weight(1));
  await expect(roster).toContainText('지난주 1명 / 2명');
  // 명단이 실린 주보에는 숫자만 적은 반별 표를 또 그리지 않는다
  await expect(page.getByRole('table', { name: '반별 출석' })).toHaveCount(0);

  const gifts = await storyPage(page, 'offerings');
  await expect(gifts.getByRole('heading', { name: '하나님께 드린 예물' })).toBeVisible();
  await expect(gifts.locator('[data-row]:has(h3)')).toHaveText(['십일조문새봄', '감사헌금—', '주일헌금김하늘, 무명']);
  // 금액은 어디에도 없다
  await expect(gifts).not.toContainText(/\d[\d,]*\s*원/);
  const servants = await storyPage(page, 'servants');
  await expect(servants.getByText('담당', { exact: true })).toBeVisible();
  await expect(servants.getByText('고하람 목사', { exact: true })).toBeVisible();

  // ---- 안내: 표어와 말씀, 예배 시간과 장소, 에티켓, 자기 점검, 연락처, 지난 주보와 말씀
  const motto = await storyPage(page, 'motto');
  expect(await parts(page)).toEqual(['motto', 'place', 'etiquette', 'selfcheck', 'contacts', 'archive']);
  await expect(motto.getByRole('heading', { name: '함께 지어져 가는 우리' })).toBeVisible();
  await expect(motto.getByRole('blockquote')).toContainText('함께 지어져 가느니라');
  await expect(motto).toContainText('에베소서 2:21-22');
  await expect(page.locator('[data-part="etiquette"]')).toContainText('예배시작은 9:30이며');
  const place = page.locator('[data-part="place"]');
  await expect(place).toContainText('명지대학교교회');
  await expect(place).toContainText('서울 서대문구');
  await expect(place.getByRole('link', { name: '지도 열기' })).toHaveAttribute('href', 'https://example.com/map');
  await expect(page.locator('[data-part="selfcheck"]').getByRole('listitem')).toHaveCount(6);
  const contacts = page.locator('[data-part="contacts"]');
  await expect(contacts.getByRole('link', { name: /02-000-0000/ })).toHaveAttribute('href', 'tel:020000000');
  await expect(contacts.getByRole('link', { name: /010-0000-0000/ })).toBeVisible();
  await expect(page.getByRole('link', { name: '관리자 로그인' })).toHaveAttribute('href', '#/t');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
});

test('로그인 서버에 닿지 못하는 기기에서도 네 탭이 모두 보인다', async ({ browser }) => {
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
    await expect((await storyPage(page, 'newfriends')).getByRole('list', { name: '새 친구' })).toContainText('윤새봄');
    const attendance = await storyPage(page, 'attendance');
    await expect(attendance.getByRole('heading', { name: '지난주 함께한 인원' })).toBeVisible();
    const roster = await storyPage(page, 'roster');
    await expect(roster.getByRole('list', { name: '1학년 1반 학생' })).toContainText('김하늘');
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

test('관리자 첫 화면과 지난 주보는 같은 주보를 한 장에 종이 순서로 이어 보인다', async ({ page, browser }) => {
  await seedFull();
  await seed((db) => setDoc(doc(db, 'bulletins', LAST_SUNDAY), { ...FULL_BULLETIN, date: LAST_SUNDAY, sermonTitle: '서로를 세우는 한 주' }));
  await loginAsEmu(page, ADMIN, '관리자');
  await expect(page.getByRole('tab', { name: '주보' })).toHaveAttribute('aria-selected', 'true');
  const sheet = page.locator('[data-bulletin]');
  await expect(sheet).toHaveAttribute('data-bulletin', THIS_SUNDAY);
  await expect(sheet.locator('[data-part="contacts"]')).toBeVisible();
  const all = await sheet.locator('[data-part]').evaluateAll(els => els.map(el => el.getAttribute('data-part')));
  // 표어는 머리에 있고(안내 탭에도 있다), 그 밖의 구역은 모두 한 장에 실린다
  for (const key of ['word', 'order', 'servers', 'birthdays', 'newfriends', 'attendance', 'roster', 'offerings', 'servants', 'place', 'etiquette', 'selfcheck', 'contacts']) {
    expect(all, key).toContain(key);
  }
  // 확인용 화면이라 말씀으로 가는 링크는 없다(읽는 화면은 누구나 보는 쪽)
  const order = page.getByRole('table', { name: '예배 순서' });
  await expect(order).toContainText(SERMON_TITLE);
  await expect(order.getByRole('link')).toHaveCount(0);
  const word = await storyPage(page, 'word');
  await expect(word).toContainText('감사는 지금 있는 자리에서 시작돼요.');
  await expect(word.getByRole('link')).toHaveCount(0);
  await expect((await storyPage(page, 'newfriends')).getByRole('list', { name: '새 친구' })).toContainText('윤새봄');
  // 모든 반을 아래로 이어 보인다(고르는 단추 없이)
  const roster = await storyPage(page, 'roster');
  await expect(roster.getByRole('group', { name: '반' })).toHaveCount(0);
  await expect(roster.getByRole('list', { name: '1학년 1반 학생' })).toContainText('박별');
  await expect((await storyPage(page, 'contacts')).getByText(/010-0000-0000/)).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);

  // 누구나 보는 지난 주보도 한 장에 모두 실린다
  const { page: visitor } = await openVisitor(browser, `#/bulletin/${LAST_SUNDAY}`);
  const past = visitor.locator('[data-bulletin]');
  await expect(past).toHaveAttribute('data-bulletin', LAST_SUNDAY);
  await expect(visitor.getByRole('table', { name: '예배 순서' })).toContainText('서로를 세우는 한 주');
  for (const key of ['order', 'attendance', 'place', 'selfcheck']) await expect(past.locator(`[data-part="${key}"]`)).toHaveCount(1);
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
  await expect(await storyPage(page, 'word')).toContainText(SCRIPTURE);
  expect(await parts(page)).toEqual(['when', 'word', 'order']);
  await expect(page.getByText('다음 주 예배위원')).toHaveCount(0);
  await expect(page.getByText(/^인도/)).toHaveCount(0);
  await expect(page.getByText('＊ 표가 있는 순서에는 함께 일어서요.')).toHaveCount(0);
  // 소식과 명단이 없는 주에는 빈 화면 대신 그렇다고 알린다
  await openTab(page, '소식');
  await expect(page.getByRole('heading', { name: '이번 주 소식이 아직 없어요' })).toBeVisible();
  expect(await parts(page)).toEqual([]);
  await openTab(page, '우리 반');
  await expect(page.getByRole('heading', { name: '이번 주 명단이 아직 없어요' })).toBeVisible();
  expect(await parts(page)).toEqual([]);
  // 안내에는 늘 싣는 예배 시간과 「예배 전 자기 점검」이 남는다
  await openTab(page, '안내');
  await expect(page.locator('[data-part="selfcheck"]')).toBeVisible();
  expect(await parts(page)).toEqual(['place', 'selfcheck', 'archive']);
});

test('360px 어두운 화면에서도 순서·제목·담당 세 칸을 읽고 키보드로 지난 주보를 골라 본다', async ({ browser }) => {
  await seedFull();
  await seed((db) => setDoc(doc(db, 'bulletins', LAST_SUNDAY), { ...FULL_BULLETIN, date: LAST_SUNDAY, sermonTitle: '서로를 세우는 한 주' }));
  const { page } = await openVisitor(browser, '#/');
  await page.setViewportSize({ width: 360, height: 780 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.getByRole('button', { name: /어두운 화면으로 바꾸기/ }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await storyPage(page, 'order');
  const table = page.getByRole('table', { name: '예배 순서' });
  await expect(table).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  for (const width of [360, 390]) {
    await page.setViewportSize({ width, height: 780 });
    for (const row of await table.locator('tbody tr').all()) {
      const cells = await row.locator('th,td').evaluateAll((els) => els.map((el) => {
        const box = el.getBoundingClientRect();
        return { x: box.x, right: box.right, width: box.width, fits: el.scrollWidth <= el.clientWidth + 1 };
      }));
      expect(cells).toHaveLength(3);
      expect(cells[0].width).toBeGreaterThan(0);
      expect(cells[1].x).toBeGreaterThanOrEqual(cells[0].right - 1);
      expect(cells[2].x).toBeGreaterThanOrEqual(cells[1].right - 1);
      expect(cells[2].right).toBeLessThanOrEqual(width);
      expect(cells.every(c => c.fits)).toBe(true);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
  // 글자와 바탕이 함께 바뀐다: 본문 글자가 바탕보다 밝다
  const tone = await table.evaluate((el) => {
    const lum = (c: string) => { const [r, g, b] = c.match(/[\d.]+/g)!.map(Number); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    return { ink: lum(getComputedStyle(el).color), paper: lum(getComputedStyle(document.body).backgroundColor) };
  });
  expect(tone.ink).toBeGreaterThan(tone.paper + 100);

  // 지난 주보는 「안내」의 목록에서 고르고, 띠의 「이번 주 보기」로 돌아온다
  await page.setViewportSize({ width: 360, height: 780 });
  await openTab(page, '안내');
  const last = page.getByRole('list', { name: '지난 주보' }).getByRole('link', { name: /서로를 세우는 한 주/ });
  await last.focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(url => url.hash === `#/bulletin/${LAST_SUNDAY}`);
  await expect(page.locator('[data-bulletin]')).toHaveAttribute('data-bulletin', LAST_SUNDAY);
  await expect(page.getByRole('table', { name: '예배 순서' })).toContainText('서로를 세우는 한 주');
  await expect(page.getByRole('tab', { name: '이번 주' })).toHaveAttribute('aria-selected', 'true');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
  await page.getByRole('note').getByRole('link', { name: '이번 주 보기' }).click();
  await expect(page).toHaveURL(url => url.hash === '#/');
  await expect(page.getByRole('table', { name: '예배 순서' })).toContainText(SERMON_TITLE);
});

test('누구나 보는 다섯 탭·기도 제목·말씀 화면의 HTML 에 반 ID 와 학생 고유 번호가 없다', async ({ browser }) => {
  await seedFull();
  const { page } = await openVisitor(browser, '#/');
  await expect(page.getByRole('tab')).toHaveText(['이번 주', '소식', '우리 반', '안내', '리조이스']);
  for (const tab of ['이번 주', '소식', '우리 반', '안내', '리조이스']) {
    await openTab(page, tab);
    await expect(page.getByText('불러오는 중이에요')).toHaveCount(0);
    // 리조이스는 올린 찬양이 없으면 구역 없이 빈 안내만 선다
    if (tab !== '리조이스') await expect(page.locator('main [data-part]').first()).toBeVisible();
    else await expect(page.getByRole('heading', { name: '이번 주 찬양이 아직 없어요' })).toBeVisible();
    const html = await page.content();
    expect(html, `${tab} 화면에 반 ID`).not.toContain(CLASS_ID);
    expect(html, `${tab} 화면에 학생 고유 번호`).not.toContain(TOKEN);
  }
  await page.getByRole('button', { name: '기도 제목' }).click();
  await expect(page.getByRole('button', { name: '목사님께 보내기' })).toBeVisible();
  expect(await page.content(), '기도 제목 쓰기에 반 ID').not.toContain(CLASS_ID);
  for (const path of ['sermon', `sermon/${THIS_SUNDAY}`, `bulletin/${THIS_SUNDAY}`, 'guide/archive']) {
    await page.goto(`#/${path}`);
    await expect(page.getByRole('main')).toContainText(/지금의 자리에서 감사|지난 주보가 아직 없어요/);
    const html = await page.content();
    expect(html, `${path} 화면에 반 ID`).not.toContain(CLASS_ID);
    expect(html, `${path} 화면에 학생 고유 번호`).not.toContain(TOKEN);
  }
});

test('짧은 360px 화면에서 첫 화면 머리의 표어·날짜·단추는 옆으로 넘치지 않고, 기도 단추는 탭 위에 떠 있다', async ({ page }) => {
  await seedFull();
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto('#/');
  await expect(page.getByRole('table', { name: '예배 순서' })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const mast = page.locator('[data-mast]');
  for (const part of [mast.getByRole('heading', { level: 1 }), mast.getByText(`${formatMonthDay(THIS_SUNDAY)} 주일`), mast.getByRole('button', { name: /화면으로 바꾸기/ })]) {
    const box = (await part.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(360);
  }
  // 탭 다섯은 한 줄에 모두 들어오고, 기도 단추는 그 바로 위에서 탭을 가리지 않는다
  const tabs = page.getByRole('tablist', { name: '메뉴', exact: true });
  for (const tab of await tabs.getByRole('tab').all()) await expect(tab).toBeInViewport({ ratio: 1 });
  const ask = (await page.getByRole('button', { name: '기도 제목' }).boundingBox())!;
  const bar = (await tabs.boundingBox())!;
  expect(ask.y + ask.height).toBeLessThanOrEqual(bar.y);
  expect(ask.height).toBeGreaterThanOrEqual(44);
  for (const name of ['소식', '우리 반', '안내', '이번 주']) {
    await openTab(page, name);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), name).toBe(360);
  }
});

for (const [book, ref] of [
  ['누가복음', '17:37–18:1'],
  ['시편', '119편 105절 - 120편 7절'],
  ['시편', '119편 105절 - 120편 176절'],
]) {
  test(`360px에서 ${book} ${ref} 범위가 옆 칸을 침범하지 않는다`, async ({ browser }) => {
    await seedFull();
    await seed(db => setDoc(doc(db, 'bulletins', THIS_SUNDAY), { scripture: book + ' ' + ref }, { merge: true }));
    const { page } = await openVisitor(browser, '#/');
    await page.setViewportSize({ width: 360, height: 800 });
    await storyPage(page, 'order');
    const row = page.getByRole('table', { name: '예배 순서' }).getByRole('row').filter({ hasText: '성경봉독' });
    await expect(row).toContainText(ref);
    const sizes = await row.evaluate(el => {
      const cells = Array.from(el.children, cell => {
        const box = cell.getBoundingClientRect();
        return { left: box.left, right: box.right, fits: cell.scrollWidth <= cell.clientWidth + 1 };
      });
      return { cells, pageWidth: document.documentElement.scrollWidth };
    });
    expect(sizes.cells.every(c => c.fits)).toBe(true);
    expect(sizes.cells[1].left).toBeGreaterThanOrEqual(sizes.cells[0].right - 1);
    expect(sizes.cells[2].left).toBeGreaterThanOrEqual(sizes.cells[1].right - 1);
    expect(sizes.cells[2].right).toBeLessThanOrEqual(360);
    expect(sizes.pageWidth).toBe(360);
    // 「오늘 말씀」의 본문 줄도 종이 안에 있다
    const word = (await page.locator('[data-part="word"]').getByText(book + ' ' + ref).boundingBox())!;
    expect(word.x).toBeGreaterThanOrEqual(0);
    expect(word.x + word.width).toBeLessThanOrEqual(360);
  });
}

test('관리 미리보기는 작성 화면 안에서 모든 구역을 아래로 이어 보여 주고 누구나 보는 화면과 같은 구역을 담는다', async ({ page }) => {
  await seedFull();
  await loginAsEmu(page, ADMIN, '관리자');
  await page.goto('#/t/admin/bulletin');
  await page.getByRole('button', { name: /좁은 미리보기/ }).click();
  const preview = page.locator('#editor-preview [data-bulletin]');
  await expect(preview).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  // 작성 화면의 제목이 하나뿐이게 미리보기 제목은 한 단계 내린다
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  await expect(preview.getByRole('heading', { level: 2 })).toHaveCount(0);
  await expect(preview.locator('[data-part="newfriends"]').getByRole('list', { name: '새 친구' })).toContainText('윤새봄');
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
  await page.getByLabel('설교 제목').fill('견본 설교 제목');
  await expect(preview).toContainText('견본 설교 제목');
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

test('섬기는 분들의 「이름 호칭」은 줄이 바뀌어도 갈리지 않는다: 줄은 사람 사이에서만 바뀐다', async ({ page }) => {
  await seedFull();
  const team = ['강가온 선생님', '고아름 선생님', '권라온 선생님', '남한결 선생님', '노새봄 선생님'];
  await seed((db) => setDoc(doc(db, 'memberInfo', 'main'), {
    servants: [
      { role: '담당', names: '고하람 목사', group: 'people' },
      { role: '리조이스', names: team.join(', '), group: 'people' },
      { role: '찬양팀장', names: '도다온, 류하람', group: 'teams' },
    ],
    contacts: [],
  }));
  for (const width of [360, 390, 430]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('#/class');
    const row = (await storyPage(page, 'servants')).locator('dl > div', { hasText: '리조이스' }).locator('dd');
    // 글자는 적은 그대로(쉼표로 이어) 읽힌다
    await expect(row).toHaveText(team.join(', '));
    const lines = await row.evaluate((dd) => {
      const range = document.createRange();
      const out: string[] = [];
      let last: number | null = null;
      const walker = document.createTreeWalker(dd, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
        for (let i = 0; i < node.length; i++) {
          range.setStart(node, i);
          range.setEnd(node, i + 1);
          const box = range.getBoundingClientRect();
          if (box.width === 0) continue;
          // 글자마다 상자 높이가 조금씩 다르다: 반 줄 넘게 내려가야 새 줄로 본다
          const top = box.top;
          if (last === null || Math.abs(top - last) > 10) { out.push(''); last = top; }
          out[out.length - 1] += node.data[i];
        }
      }
      return out.map((x) => x.trim());
    });
    // 여러 줄로 나뉘되, 줄마다 온전한 「이름 선생님」들로만 이루어진다
    expect(lines.length).toBeGreaterThan(1);
    for (const line of lines) {
      for (const person of line.split(',').map((x) => x.trim()).filter(Boolean)) expect(team).toContain(person);
    }
    expect(lines.join(' ').replace(/\s+/g, ' ')).toBe(team.join(', '));
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
});

test('말씀을 읽고 뒤로 가면 이번 주의 읽던 자리로 돌아온다', async ({ page }) => {
  await seedFull();
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto('#/');
  const link = page.getByRole('table', { name: '예배 순서' }).getByRole('link', { name: SERMON_TITLE });
  await link.scrollIntoViewIfNeeded();
  const y = () => page.evaluate(() => scrollY);
  const top = await y();
  expect(top).toBeGreaterThan(0);
  await link.click();
  await expect(page).toHaveURL(/\/sermon\//);
  // 말씀은 맨 위에서 시작하고, 「이번 주」 탭은 켜진 채로 남는다
  await expect(page.getByRole('heading', { name: SERMON_TITLE })).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('오늘 말씀');
  await expect(page.getByText('열 명이 나았지만 한 명만 돌아왔어요.')).toBeVisible();
  await expect.poll(y).toBe(0);
  await expect(page.getByRole('tab', { name: '이번 주' })).toHaveAttribute('aria-selected', 'true');
  await page.goBack();
  await expect(link).toBeInViewport();
  await expect.poll(y).toBe(top);
  // 초점은 눌렀던 그 링크로 돌아온다(같은 곳으로 가는 위쪽 「오늘 말씀 읽기」가 아니라)
  await expect(link).toBeFocused();
  // 말씀 화면 머리의 「이번 주」로 돌아오면 맨 위에서 다시 시작한다
  await link.click();
  await expect(page.getByRole('heading', { name: SERMON_TITLE })).toBeVisible();
  await page.locator('[data-mast]').getByRole('link', { name: '이번 주', exact: true }).click();
  await expect(page).toHaveURL(url => url.hash === '#/');
  await expect.poll(y).toBe(0);

  // 읽어 내려가 머리가 접힌 뒤, 접힌 머리줄의 「이번 주」를 눌러도 맨 위에서 시작한다
  await page.getByRole('tab', { name: '이번 주' }).focus();
  await link.scrollIntoViewIfNeeded();
  await link.click();
  await expect(page.getByRole('heading', { name: SERMON_TITLE })).toBeVisible();
  await page.setViewportSize({ width: 360, height: 360 });
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
  const folded = page.locator('[data-compact]');
  await expect(folded).toBeVisible();
  await folded.locator('a', { hasText: '이번 주' }).click();
  await expect(page).toHaveURL(url => url.hash === '#/');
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

test('넓은 화면의 네 탭과 말씀은 머리 그림과 내용을 가운데 휴대폰 한 장 폭에 둔다', async ({ page }) => {
  await seedFull();
  await page.setViewportSize({ width: 1280, height: 844 });
  for (const path of ['', 'news', 'class', 'guide', 'sermon', 'sermon/' + THIS_SUNDAY]) {
    await page.goto(`#/${path}`);
    const mast = page.locator('[data-mast]');
    await expect(mast.locator('img')).toBeVisible();
    const box = (await mast.boundingBox())!;
    expect(box.width, path).toBeLessThanOrEqual(600);
    expect(box.x + box.width / 2, path).toBeCloseTo(640, 0);
    const main = (await page.getByRole('main').boundingBox())!;
    expect(main.width, path).toBeLessThanOrEqual(box.width + 1);
    const bar = (await page.getByRole('tablist', { name: '메뉴', exact: true }).boundingBox())!;
    expect(bar.x, path).toBeGreaterThanOrEqual(box.x - 1);
    expect(bar.x + bar.width, path).toBeLessThanOrEqual(box.x + box.width + 1);
  }
});
