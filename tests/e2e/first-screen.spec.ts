// 첫 화면: 누구나 열자마자 이번 주. 탭은 누구나 넷(이번 주·소식·우리 반·안내), 관리자 셋(주보·출석·관리).
// 기도 제목은 탭이 아니라 어느 화면에서나 떠 있는 단추로 연다.
import { expect, test } from '@playwright/test';
import { doc, setDoc, Timestamp } from 'firebase/firestore';
import { addDays, formatMonthDay, nearestSunday, toDateId } from '../../src/lib/dates';
import { loginAsEmu, openRoster, openTab, storyPage } from './helpers';
import { clear, seed } from './seed';

const token = 'homeScreenStudent00001';
const email = 'home-admin@example.com';
const sunday = toDateId(nearestSunday(new Date()));
const lastSunday = toDateId(addDays(nearestSunday(new Date()), -7));
const verse = '그의 안에서 건물마다 서로 연결하여 주 안에서 성전이 되어 가고 너희도 성령 안에서 하나님이 거하실 처소가 되기 위하여 그리스도 예수 안에서 함께 지어져 가느니라';
const motto = { title: '함께 지어져 가는 우리', subtitle: '하나님이 우리를 한 집으로 지어 가세요.', verse, ref: '에베소서 2:21-22' };
const bulletin = (date: string, sermonTitle: string) => ({
  date, published: true, sermonTitle, scripture: '에베소서 2장 19-22절', hymns: [],
  order: [{ type: '기도', title: '', detail: '다함께' }, { type: '설교', title: '', detail: '고하람 목사님' }],
});

test.beforeEach(async () => {
  await clear();
  await seed(async db => {
    await setDoc(doc(db, 'settings/info'), { motto, place: { name: '견본 예배실', address: '', mapUrl: '' } });
    await setDoc(doc(db, 'classes/classA'), { name: '새싹반', order: 1, grade: 1 });
    await setDoc(doc(db, 'students', token), { name: '은물결', classId: 'classA', active: true, birthday: null, streak: 0, lastPresent: null });
  });
});

test('360px 첫 화면은 탭 다섯이고 이번 주에서 리조이스까지 탭으로 읽는다', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await seed(async db => {
    await setDoc(doc(db, 'bulletins', sunday), bulletin(sunday, '함께 짓는 집'));
    await setDoc(doc(db, 'announcements/a1'), {
      title: '겨울 수련회 신청', body: '반 선생님께 신청해 주세요.', pinned: false, createdAt: Timestamp.now(),
      startDate: toDateId(addDays(nearestSunday(new Date()), -3)), endDate: toDateId(addDays(nearestSunday(new Date()), 3)),
    });
  });
  await page.goto('#/');
  await expect(page.getByRole('tab')).toHaveText(['이번 주', '소식', '우리 반', '안내', '리조이스']);
  await expect(page.getByRole('tab', { name: '이번 주' })).toHaveAttribute('aria-selected', 'true');
  for (const tab of await page.getByRole('tab').all()) await expect(tab).toBeInViewport({ ratio: 1 });

  // 화면 제목은 올해 표어 하나이고, 그 아래에 이번 주일 날짜가 온다
  const mast = page.locator('[data-mast]');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(motto.title);
  await expect(mast).toContainText(`${formatMonthDay(sunday)} 주일`);
  await expect(mast.getByRole('heading', { level: 1 })).toBeInViewport({ ratio: 1 });

  // 이번 주: 언제·어디서 → 오늘 말씀 → 예배 순서 → 소식 제목. 넘기는 단추는 없다
  await expect(page.getByRole('button', { name: /다음 면|앞 면|주보 열기/ })).toHaveCount(0);
  expect(await page.locator('main [data-part]').evaluateAll(els => els.map(el => el.getAttribute('data-part'))))
    .toEqual(['when', 'word', 'order', 'news-preview']);
  await expect(page.locator('[data-part="when"]')).toContainText('견본 예배실');
  await expect(page.getByRole('table', { name: '예배 순서' })).toContainText('함께 짓는 집');
  const preview = page.locator('[data-part="news-preview"]');
  await expect(preview).toContainText('겨울 수련회 신청');
  await expect(preview).not.toContainText('반 선생님께 신청해 주세요.');

  // 소식 제목 아래 길을 누르면 「소식」 탭으로: 자세한 글이 있다
  await preview.getByRole('link', { name: '소식 자세히 보기' }).click();
  await expect(page.getByRole('tab', { name: '소식' })).toHaveAttribute('aria-selected', 'true');
  const news = page.locator('[data-part="news"]');
  await expect(news.getByRole('heading', { name: '알려드려요' })).toBeVisible();
  await expect(news).toContainText('반 선생님께 신청해 주세요.');

  // 안내: 표어와 말씀은 접어 두지 않고 그대로 싣는다. 말씀 다시 읽기도 여기에 있다
  await openTab(page, '안내');
  const guide = page.locator('[data-part="motto"]');
  await expect(guide.getByRole('blockquote')).toContainText(verse);
  await expect(guide).toContainText(motto.ref);
  await expect(page.locator('[data-part="place"]')).toContainText('견본 예배실');
  await expect(page.getByRole('link', { name: '지난 말씀 다시 읽기' })).toHaveAttribute('href', '#/sermon');
  for (const name of ['이번 주', '소식', '우리 반', '안내', '리조이스']) {
    await openTab(page, name);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), name).toBe(360);
  }
});

// 주보의 본문 칸을 비우고 설교 문서에만 본문을 적은 주에도 순서표의 성경봉독 줄에 본문이 실린다
test('주보에 본문을 적지 않았으면 그 주 설교의 제목과 본문을 순서표와 오늘 말씀에 싣는다', async ({ page }) => {
  await seed(async db => {
    await setDoc(doc(db, 'bulletins', sunday), {
      date: sunday, published: true, sermonTitle: '', scripture: '', hymns: [],
      order: [{ type: '성경봉독', title: '', detail: '다함께' }, { type: '설교', title: '', detail: '고하람 목사님' }],
    });
    await setDoc(doc(db, 'sermons', sunday), { date: sunday, title: '함께 짓는 집', scripture: '에베소서 2장 19-22절', summary: '', body: '', questions: [] });
  });
  await page.goto('#/');
  await storyPage(page, 'order');
  const rows = page.getByRole('table', { name: '예배 순서' }).getByRole('row');
  await expect(rows.filter({ hasText: '성경봉독' })).toContainText('에베소서 2장 19-22절');
  await expect(rows.filter({ hasText: '설교' })).toContainText('함께 짓는 집');
  const word = page.locator('[data-part="word"]');
  await expect(word).toContainText('함께 짓는 집');
  await expect(word).toContainText('에베소서 2장 19-22절');
});

test('주보가 없는 주에는 그렇다고 알리고 표어·예배 장소는 그대로 보여 준다. 빈 구절은 인용 자리도 생략한다', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto('#/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(motto.title);
  await expect(page.getByRole('heading', { name: '이번 주 주보가 아직 없어요' })).toBeVisible();
  await expect(page.getByRole('heading', { name: '이번 주 소식' })).toHaveCount(0);
  await expect(page.getByRole('table', { name: '예배 순서' })).toHaveCount(0);
  // 주보가 없어도 언제·어디서와 안내는 그대로 보인다
  await expect(page.locator('[data-part="when"]')).toContainText('견본 예배실');
  await openTab(page, '안내');
  const guide = page.locator('[data-part="motto"]');
  await expect(guide).toContainText(verse);
  await expect(guide).toContainText(motto.ref);
  await seed(db => setDoc(doc(db, 'settings/info'), { motto: { ...motto, verse: '  ', ref: '' } }));
  await page.reload();
  await expect(guide.getByRole('heading', { name: motto.title })).toBeVisible();
  await expect(guide.getByRole('blockquote')).toHaveCount(0);
});

test('이번 주 주보가 아직이면 지난 주보를 먼저 보여 주고 그렇다고 알린다', async ({ page }) => {
  const twoWeeks = toDateId(addDays(nearestSunday(new Date()), -14));
  await seed(async db => {
    await setDoc(doc(db, 'bulletins', lastSunday), bulletin(lastSunday, '지난 주의 말씀'));
    await setDoc(doc(db, 'bulletins', twoWeeks), bulletin(twoWeeks, '두 주 전의 말씀'));
    await setDoc(doc(db, 'invites', email), { name: '한이솔', role: 'admin', classIds: [] });
  });
  for (const role of ['누구나', '관리자']) {
    if (role === '누구나') await page.goto('#/');
    else await loginAsEmu(page, email, '한이솔');
    const note = page.getByRole('note');
    await expect(note).toContainText('이번 주 주보는 아직 준비 중이에요');
    await expect(note).toContainText(`${formatMonthDay(lastSunday)} 주보`);
    await expect(page.getByRole('table', { name: '예배 순서' })).toContainText('지난 주의 말씀');
    // 누구나 보는 머리의 날짜는 지금 보여 주는 주보의 날짜다
    if (role === '누구나') await expect(page.locator('[data-mast]')).toContainText(`${formatMonthDay(lastSunday)}`);
    // 지난 주보 목록에는 지금 보여 주는 호가 다시 나오지 않는다
    if (role === '누구나') await openTab(page, '안내');
    const olds = page.getByRole('list', { name: '지난 주보' });
    await expect(olds.getByRole('link', { name: /두 주 전의 말씀/ })).toBeVisible();
    await expect(olds.getByRole('link', { name: /지난 주의 말씀/ })).toHaveCount(0);
  }
});

test('관리자 첫 화면도 주보이고 「출석」 한 번으로 출석과 학생이 한 화면에 있다', async ({ page }) => {
  await seed(async db => {
    await setDoc(doc(db, 'invites', email), { name: '한이솔', role: 'admin', classIds: [] });
    await setDoc(doc(db, 'bulletins', sunday), bulletin(sunday, '함께 짓는 집'));
    const prayer = { createdAt: Timestamp.now(), text: '예시 기도', studentName: '은물결', authorUid: 'seed' };
    await setDoc(doc(db, 'classes/classA/prayers/new'), prayer);
  });
  await loginAsEmu(page, email, '한이솔');
  await expect(page.getByRole('tab')).toHaveText(['주보', '출석', '관리']);
  await expect(page.getByRole('tab', { name: '주보' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByText('한이솔 선생님, 반가워요')).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('주보');
  await expect(page.locator('[data-bulletin]')).toHaveAttribute('data-bulletin', sunday);
  await expect(page.getByRole('table', { name: '예배 순서' })).toContainText('함께 짓는 집');
  // 주보를 고치러 가는 길이 맨 위에 있다. 관리자 화면에는 「관리자 로그인」 줄도 기도 단추도 없다
  await expect(page.getByRole('link', { name: '이번 주 주보 고치기' })).toHaveAttribute('href', '#/t/admin/bulletin');
  await expect(page.getByRole('link', { name: '관리자 로그인' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '기도 제목' })).toHaveCount(0);

  // 탭 한 번 → 바로 출석
  await page.getByRole('tab', { name: '출석' }).click();
  const pupil = page.getByRole('button', { name: /은물결/ });
  await expect(pupil).toHaveAttribute('aria-pressed', 'false');
  await pupil.click();
  await expect(page.getByText('출석 1 / 1')).toBeVisible();
  await expect(pupil).not.toHaveAttribute('aria-busy', 'true');
  // 같은 화면 아래: 학생(접어 둠). 기도 제목은 출석 화면에 없다(읽는 한 사람만, 관리 메뉴에서)
  await expect(page.getByRole('link', { name: /은물결/ })).toBeHidden();
  await openRoster(page);
  await expect(page.getByRole('link', { name: /은물결/ })).toBeVisible();
  await expect(page.getByText(/기도/)).toHaveCount(0);
  // 로그아웃은 관리 메뉴 맨 아래에만 있다
  await expect(page.getByRole('button', { name: '로그아웃' })).toHaveCount(0);
  await page.getByRole('tab', { name: '관리' }).click();
  await expect(page.getByRole('button', { name: '로그아웃' })).toBeVisible();
});

test('예전 주소(개인 링크·옛 탭)는 그대로 새 화면으로 이어진다', async ({ page }) => {
  await seed(async db => {
    await setDoc(doc(db, 'invites', email), { name: '관리자', role: 'admin', classIds: [] });
    await setDoc(doc(db, 'bulletins', sunday), bulletin(sunday, '함께 짓는 집'));
    await setDoc(doc(db, 'bulletins', lastSunday), bulletin(lastSunday, '지난 주의 말씀'));
    await setDoc(doc(db, 'sermons', sunday), { date: sunday, title: '함께 짓는 집', scripture: '에베소서 2장 19-22절', summary: '한 집으로 지어져 가요.', body: '', questions: [] });
  });
  const selected = (name: string) => expect(page.getByRole('tab', { name, exact: true })).toHaveAttribute('aria-selected', 'true');
  const open = async (hash: string) => {
    await page.goto('about:blank');
    await page.goto(hash);
  };
  const order = page.getByRole('table', { name: '예배 순서' });
  for (const path of ['', '/home', '/bulletin', '/bulletin/read', '/me', '/nope']) {
    await open(`#/s/${token}${path}`);
    await selected('이번 주');
    await expect(order, path).toContainText('함께 짓는 집');
    await expect(page, path).toHaveURL(url => url.hash === '#/');
  }
  await open(`#/bulletin/${lastSunday}`);
  await expect(page.locator('[data-bulletin]')).toHaveAttribute('data-bulletin', lastSunday);
  await expect(page.getByRole('note')).toContainText('지난 주보예요');
  await expect(page.getByRole('link', { name: '이번 주 보기' })).toHaveAttribute('href', '#/');
  await open('#/sermon');
  await selected('이번 주');
  await expect(page.getByRole('link', { name: /함께 짓는 집/ })).toBeVisible();
  await open(`#/sermon/${sunday}`);
  await selected('이번 주');
  await expect(page.getByText('한 집으로 지어져 가요.')).toBeVisible();
  // 말씀을 보다가 「이번 주」 탭을 다시 누르면 이번 주로 돌아간다
  await page.getByRole('tab', { name: '이번 주' }).click();
  await expect(page).toHaveURL(url => url.hash === '#/');
  await expect(order).toBeVisible();
  // 예전 기도 탭 주소는 이번 주 화면 위에 기도 제목 쓰기를 연다. 닫으면 이번 주 주소로 바뀐다
  await open(`#/s/${token}/prayer`);
  await expect(page).toHaveURL(url => url.hash === '#/prayer');
  const sheet = page.getByRole('dialog', { name: '기도 제목' });
  await expect(sheet.getByRole('button', { name: '목사님께 보내기' })).toBeVisible();
  await sheet.getByRole('button', { name: '닫기' }).click();
  await expect(sheet).toBeHidden();
  await expect(page).toHaveURL(url => url.hash === '#/');
  await selected('이번 주');
  expect(await page.evaluate(() => location.href)).not.toContain(token);

  await loginAsEmu(page, email, '관리자');
  await expect(page.getByRole('tab')).toHaveText(['주보', '출석', '관리']);
  for (const tab of ['home', 'nope']) {
    await open(`#/t/${tab}`);
    await selected('주보');
    await expect(page.locator('[data-bulletin]')).toHaveAttribute('data-bulletin', sunday);
  }
  await open(`#/t/bulletin/${lastSunday}`);
  await selected('주보');
  await expect(page.locator('[data-bulletin]')).toHaveAttribute('data-bulletin', lastSunday);
  await open('#/t/attendance');
  await selected('출석');
  await expect(page.getByRole('button', { name: /은물결/ })).toBeVisible();
  // 예전 기도 탭 주소는 관리 → 기도 제목으로
  await open('#/t/prayer');
  await selected('관리');
  await expect(page.getByRole('heading', { level: 1, name: '기도 제목', exact: true })).toBeVisible();
  await open(`#/t/class/${token}`);
  await selected('출석');
  await expect(page.getByRole('heading', { name: '은물결', exact: true })).toBeVisible();
  // 학생 상세에서 「출석」을 다시 누르면 목록(출석)으로 돌아간다
  await page.getByRole('tab', { name: '출석' }).click();
  await expect(page.getByRole('button', { name: /은물결/ })).toBeVisible();
});

test('1280px에서 읽는 화면은 휴대폰 한 장 폭의 가운데 기둥, 편집 화면은 넓은 기둥에 머리·본문·탭을 맞춘다', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 844 });
  await seed(async db => {
    await setDoc(doc(db, 'invites', email), { name: '관리자', role: 'admin', classIds: [] });
    for (const date of [sunday, lastSunday]) await setDoc(doc(db, 'bulletins', date), bulletin(date, '함께 짓는 집'));
  });
  await loginAsEmu(page, email, '관리자');
  await page.evaluate(() => document.fonts.ready);

  const mast = page.locator('[data-mast]');
  const tabs = page.getByRole('tablist', { name: '관리자 메뉴' });
  /** 머리·본문·탭이 같은 기둥에 놓이고 그 기둥이 화면 가운데에 있다. 기둥 폭을 돌려준다. */
  async function column(label: string): Promise<number> {
    await expect(mast).toBeVisible();
    const head = (await mast.boundingBox())!;
    const body = (await page.getByRole('main').boundingBox())!;
    const bar = (await tabs.boundingBox())!;
    expect(Math.abs(head.x + head.width / 2 - 640), label).toBeLessThanOrEqual(1);
    expect(body.x, label).toBeGreaterThanOrEqual(head.x - 1);
    expect(body.x + body.width, label).toBeLessThanOrEqual(head.x + head.width + 1);
    expect(bar.x, label).toBeGreaterThanOrEqual(head.x - 1);
    expect(bar.x + bar.width, label).toBeLessThanOrEqual(head.x + head.width + 1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), label).toBeLessThanOrEqual(1280);
    return head.width;
  }

  await expect(page.locator('[data-bulletin]')).toBeVisible();
  const reading = await column('주보');
  expect(reading).toBeLessThanOrEqual(600);
  await page.getByRole('tab', { name: '출석', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: '출석', exact: true })).toBeVisible();
  expect(await column('출석')).toBe(reading);
  await page.getByRole('tab', { name: '관리', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: '관리', exact: true })).toBeVisible();
  expect(await column('관리')).toBe(reading);
  // 관리 메뉴는 두 묶음: 매주 하는 일 / 가끔 하는 일
  const menu = page.getByRole('navigation', { name: '관리 메뉴' });
  await expect(menu.getByRole('heading')).toHaveText(['매주 하는 일', '가끔 하는 일']);
  await expect(page.getByRole('button', { name: '로그아웃' })).toBeVisible();
  // 편집 화면은 넓게 쓴다
  await menu.getByRole('link', { name: /^주보 작성/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: '주보 작성' })).toBeVisible();
  expect(await column('주보 작성')).toBeGreaterThan(900);
});

test('누구나 보는 화면 HTML에 반 문서 ID와 학생 고유 번호가 없고, 명단을 싣지 않은 주보는 반별 숫자만 보여 준다', async ({ page }) => {
  const id = 'home-roster-scope-A52';
  const peer = '라온누리';
  await seed(async db => {
    await setDoc(doc(db, 'classes', id), { name: '솔빛반', order: 1, grade: 1 });
    await setDoc(doc(db, 'students', token), { classId: id }, { merge: true });
    await setDoc(doc(db, 'students', 'homeScreenPeer000001'), { name: peer, classId: id, active: true });
    // 예전에 게시한 주보: 반별 명단 없이 출석 숫자만 있다
    await setDoc(doc(db, 'bulletins', sunday), {
      ...bulletin(sunday, '함께 짓는 집'),
      attendance: { sunday: lastSunday, classes: [{ name: '솔빛반', present: 1, total: 2 }], students: { present: 1, total: 2 }, teachers: null },
    });
  });
  // 예전 개인 링크로 들어와도 같은 화면이다
  await page.goto(`#/s/${token}`);
  await expect(page.getByRole('table', { name: '예배 순서' })).toBeVisible();
  const counts = await storyPage(page, 'counts');
  await expect(counts.getByRole('table', { name: '반별 출석' }).getByRole('row', { name: '솔빛반 1명 2명' })).toBeVisible();
  await expect(page.locator('[data-part="roster"]')).toHaveCount(0);
  for (const tab of ['이번 주', '소식', '우리 반', '안내', '기도 제목']) {
    if (tab === '기도 제목') {
      await page.getByRole('button', { name: '기도 제목' }).click();
      await expect(page.getByRole('button', { name: '목사님께 보내기' })).toBeVisible();
    } else {
      await openTab(page, tab);
      await expect(page.getByText('불러오는 중이에요')).toHaveCount(0);
    }
    const html = await page.locator('html').innerHTML();
    expect(html, tab).not.toContain(id);
    // 게시할 때 주보에 복사하지 않은 이름은 학생 문서에서 따로 읽어 오지 않는다
    expect(html, tab).not.toContain(peer);
    expect(html, tab).not.toContain('은물결');
    expect(html, tab).not.toContain(token);
  }
  expect(await page.evaluate(() => location.href)).not.toContain(token);
  // 고른 반을 기억하는 값에도 반 문서 ID는 없다(반 이름만)
  expect(await page.evaluate(() => JSON.stringify({ ...localStorage }))).not.toContain(id);
});

test('반별 명단을 실은 주보는 누구나 이름을 읽되, 반 문서 ID·학생 고유 번호·금액은 화면 어디에도 없다', async ({ page }) => {
  const id = 'home-roster-scope-B61';
  await seed(async db => {
    await setDoc(doc(db, 'classes', id), { name: '솔빛반', order: 1, grade: 1 });
    await setDoc(doc(db, 'classes', 'home-roster-scope-B62'), { name: '달빛반', order: 2, grade: 1 });
    await setDoc(doc(db, 'students', token), { classId: id }, { merge: true });
    await setDoc(doc(db, 'bulletins', sunday), {
      ...bulletin(sunday, '함께 짓는 집'),
      attendance: { sunday: lastSunday, classes: [{ name: '솔빛반', present: 1, total: 2 }, { name: '달빛반', present: 1, total: 1 }], students: { present: 2, total: 3 }, teachers: null },
    });
    await setDoc(doc(db, 'bulletins', sunday, 'members', 'main'), {
      newFriends: [], birthdays: [],
      roster: { sunday: lastSunday, classes: [
        { name: '솔빛반', teachers: ['한이레'], students: [{ name: '은물결', present: true }, { name: '라온누리', present: false }] },
        { name: '달빛반', teachers: [], students: [{ name: '새하늘', present: true }] },
      ] },
      offerings: { sunday: lastSunday, tithe: [], thanks: ['한이레'], weekly: ['은물결'] },
    });
  });
  await page.goto('#/');
  const roster = await storyPage(page, 'roster');
  // 한 번에 한 반: 첫 반이 먼저 보이고, 반을 고르면 그 반 친구들로 바뀐다
  const rooms = roster.getByRole('group', { name: '반' }).getByRole('button');
  await expect(rooms).toHaveText(['솔빛반', '달빛반']);
  await expect(rooms.nth(0)).toHaveAttribute('aria-pressed', 'true');
  await expect(roster.getByRole('list', { name: '솔빛반 학생' }).getByRole('listitem')).toHaveText(['은물결 출석', '라온누리']);
  await expect(roster).toContainText('선생님 한이레');
  await rooms.nth(1).click();
  await expect(roster.getByRole('list', { name: '달빛반 학생' }).getByRole('listitem')).toHaveText(['새하늘 출석']);
  await expect(roster.getByRole('list', { name: '솔빛반 학생' })).toHaveCount(0);
  // 고른 반은 이 기기가 기억한다(반 이름만): 다시 열어도 그 반이다
  await page.reload();
  await expect(page.locator('[data-part="roster"]').getByRole('list', { name: '달빛반 학생' })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('jd-class'))).toBe('달빛반');
  await expect(page.getByRole('table', { name: '반별 출석' })).toHaveCount(0);
  const gifts = await storyPage(page, 'offerings');
  await expect(gifts).toContainText(`하나님께 드린 예물${formatMonthDay(lastSunday)}`);
  await expect(gifts.locator('[data-row]:has(h3)')).toHaveText(['십일조—', '감사헌금한이레', '주일헌금은물결']);
  const html = await page.locator('html').innerHTML();
  expect(html).not.toContain(id);
  expect(html).not.toContain(token);
  expect(html).not.toMatch(/\d[\d,]*\s*원/);
});

test('주중(월~목)에는 지난 주일, 금요일부터는 다가오는 주일이 「이번 주」가 된다', async ({ page }) => {
  await seed(async db => {
    await setDoc(doc(db, 'invites', email), { name: '한이솔', role: 'admin', classIds: [] });
    await setDoc(doc(db, 'bulletins/2026-12-06'), bulletin('2026-12-06', '함께 짓는 집'));
  });
  const monday = new Date(2026, 11, 10, 23, 50); // 목요일 밤까지는 지난 주일
  const saturday = new Date(2026, 11, 11, 0, 10); // 금요일 0시부터 다가오는 주일
  for (const role of ['누구나', '관리자']) {
    await page.clock.setFixedTime(monday);
    if (role === '누구나') await page.goto('#/');
    else await loginAsEmu(page, email, '한이솔');
    const mast = page.locator('[data-mast]');
    await expect(mast).toContainText('12월 6일');
    await expect(page.getByRole('table', { name: '예배 순서' })).toContainText('함께 짓는 집');
    await expect(page.getByRole('note')).toHaveCount(0);
    await page.clock.setFixedTime(saturday);
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    // 금요일: 이번 주 주보가 아직이면 지난 주보를 먼저, 그렇다고 알리며 보여 준다
    await expect(page.getByRole('note')).toContainText('12월 6일 주보');
    await expect(page.getByRole('table', { name: '예배 순서' })).toContainText('함께 짓는 집');
  }
});

test('미리 게시한 새 주보는 목요일까지 보이지 않고 금요일부터 보인다', async ({ page }) => {
  await seed(async db => {
    await setDoc(doc(db, 'bulletins/2026-12-06'), bulletin('2026-12-06', '함께 짓는 집'));
    await setDoc(doc(db, 'bulletins/2026-12-13'), bulletin('2026-12-13', '새로 올린 말씀'));
  });
  const order = page.getByRole('table', { name: '예배 순서' });
  // 목요일: 첫 화면도, 지난 주보 목록도, 주소를 직접 쳐도 새 주보는 아직이다
  await page.clock.setFixedTime(new Date(2026, 11, 10, 20));
  await page.goto('#/');
  await expect(page.locator('[data-mast]')).toContainText('12월 6일');
  await expect(order).toContainText('함께 짓는 집');
  await page.goto('#/guide/archive');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByText('12월 13일 주보')).toHaveCount(0);
  await page.goto('#/bulletin/2026-12-13');
  await expect(page.getByText('12월 13일 주보는 아직이에요')).toBeVisible();
  await expect(page.getByText('새 주보는 그 주 금요일부터 볼 수 있어요.')).toBeVisible();
  await expect(page.getByText('새로 올린 말씀')).toHaveCount(0);
  // 금요일: 새 주보가 「이번 주」로, 지난 것은 지난 주보 목록으로
  await page.clock.setFixedTime(new Date(2026, 11, 11, 7));
  // 열어 둔 화면도 다시 볼 때 날짜를 새로 센다
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await page.goto('#/');
  await expect(page.locator('[data-mast]')).toContainText('12월 13일');
  await expect(order).toContainText('새로 올린 말씀');
  await expect(page.getByRole('note')).toHaveCount(0);
  await page.goto('#/guide/archive');
  await expect(page.getByText('12월 6일 주보')).toBeVisible();
});

test('다른 탭을 고르면 맨 위에서 시작하고 탭 초점과 뒤로 가기 위치는 유지한다', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await seed(async db => {
    await setDoc(doc(db, 'bulletins', sunday), bulletin(sunday, '함께 걷기'));
    await setDoc(doc(db, 'students', token), { streak: 8, lastPresent: sunday }, { merge: true });
    await setDoc(doc(db, 'invites', email), { name: '관리자', role: 'admin', classIds: [] });
  });
  const y = () => page.evaluate(() => scrollY);
  await page.goto('#/');
  await expect(page.getByRole('table', { name: '예배 순서' })).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 180));
  expect(await y()).toBe(180);
  await page.getByRole('tab', { name: '이번 주' }).press('End');
  const last = page.getByRole('tab', { name: '리조이스' });
  await expect(last).toHaveAttribute('aria-selected', 'true');
  await expect(last).toBeFocused();
  await expect.poll(y).toBe(0);
  await page.goBack();
  await expect(page.getByRole('tab', { name: '이번 주' })).toHaveAttribute('aria-selected', 'true');
  await expect.poll(y).toBe(180);
  await loginAsEmu(page, email, '관리자');
  await page.getByRole('tab', { name: '관리' }).click();
  await page.getByRole('button', { name: '로그아웃' }).scrollIntoViewIfNeeded();
  expect(await y()).toBeGreaterThan(0);
  await page.getByRole('tab', { name: '주보' }).click();
  await expect(page.getByRole('tab', { name: '주보' })).toHaveAttribute('aria-selected', 'true');
  await expect.poll(y).toBe(0);
});

for (const manual of [false, true]) {
  test(`뒤로 온 내용이 짧아도 ${manual ? '직접 스크롤한 뒤' : '1.5초 뒤'} 다시 끌려가지 않는다`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    await page.goto('#/');
    const ready = page.getByRole('heading', { name: '이번 주 주보가 아직 없어요' });
    await expect(ready).toBeVisible();
    // 긴 첫 화면을 떠난 사이 내용이 짧아졌다가 나중에 다시 늘어나는 상황.
    const spacer = await page.addStyleTag({ content: 'body::after { content: ""; display: block; height: 3500px; }' });
    await page.evaluate(() => window.scrollTo(0, 2800));
    await page.getByRole('tab', { name: '안내', exact: true }).click();
    await expect(page.getByRole('tab', { name: '안내', exact: true })).toHaveAttribute('aria-selected', 'true');
    await spacer.evaluate(el => { el.parentNode?.removeChild(el); });
    await page.goBack();
    await expect(ready).toBeVisible();
    if (manual) {
      // 사람 손은 화면이 바뀐 바로 그 순간(두 프레임 안)에 움직이지 않는다
      await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
      await page.evaluate(() => new Promise<void>(resolve => {
        window.addEventListener('scroll', () => resolve(), { once: true });
        window.scrollTo(0, window.scrollY ? 0 : 64);
      }));
    } else {
      await page.waitForTimeout(1600);
    }
    const y = await page.evaluate(() => window.scrollY);
    expect(y).toBeLessThan(2800);
    await page.addStyleTag({ content: 'body::after { content: ""; display: block; height: 3500px; }' });
    await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    expect(await page.evaluate(() => window.scrollY)).toBe(y);
  });
}

test('넓은 화면에서도 좁은 화면에서도 구역은 한 줄로 아래로 이어지고 옆으로 넘치지 않는다', async ({ page }) => {
  await seed(async db => {
    await setDoc(doc(db, 'bulletins', sunday), bulletin(sunday, '함께 짓는 집'));
    await setDoc(doc(db, 'announcements/a1'), {
      title: '겨울 수련회 신청', body: '반 선생님께 신청해 주세요.', pinned: false, createdAt: Timestamp.now(),
      startDate: toDateId(addDays(nearestSunday(new Date()), -3)), endDate: toDateId(addDays(nearestSunday(new Date()), 3)),
    });
  });
  const noSideways = () => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
  for (const [width, height] of [[1280, 844], [844, 390], [390, 844], [320, 568]]) {
    await page.setViewportSize({ width, height });
    await page.goto('#/');
    await expect(page.locator('[data-part="news-preview"]')).toContainText('겨울 수련회 신청');
    const order = (await page.locator('[data-part="order"]').boundingBox())!;
    const news = (await page.locator('[data-part="news-preview"]').boundingBox())!;
    const paper = (await page.getByRole('main').boundingBox())!;
    expect(news.y, `${width}px`).toBeGreaterThanOrEqual(order.y + order.height - 2);
    expect(Math.abs(news.x - order.x), `${width}px`).toBeLessThanOrEqual(2);
    // 종이는 휴대폰 한 장 폭을 넘지 않고, 구역은 종이 안에 있다
    expect(paper.width, `${width}px`).toBeLessThanOrEqual(600);
    expect(order.x, `${width}px`).toBeGreaterThanOrEqual(paper.x);
    expect(order.x + order.width, `${width}px`).toBeLessThanOrEqual(paper.x + paper.width + 1);
    expect(await noSideways(), `${width}px`).toBe(true);
  }
});

test('이번 주 주보를 기다리던 화면을 다시 보면 새로 올라온 주보로 바뀐다', async ({ page }) => {
  await seed(db => setDoc(doc(db, 'bulletins', lastSunday), bulletin(lastSunday, '지난 주의 말씀')));
  await page.goto('#/');
  await expect(page.getByRole('note')).toContainText('이번 주 주보는 아직 준비 중이에요');
  await seed(db => setDoc(doc(db, 'bulletins', sunday), bulletin(sunday, '새로 올라온 말씀')));
  // 화면을 껐다 다시 켠 것처럼(토요일에 열어 둔 화면을 주일 아침에 다시 볼 때)
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(page.getByRole('table', { name: '예배 순서' })).toContainText('새로 올라온 말씀');
  await expect(page.getByRole('note')).toHaveCount(0);
  await expect(page.locator('[data-mast]')).toContainText(`${formatMonthDay(sunday)} 주일`);
});

test('지난 주보 한 호를 보고 돌아오면 읽던 자리와 그 링크의 초점이 돌아온다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 });
  const twoWeeks = toDateId(addDays(nearestSunday(new Date()), -14));
  await seed(async db => {
    await setDoc(doc(db, 'bulletins', sunday), bulletin(sunday, '함께 짓는 집'));
    await setDoc(doc(db, 'bulletins', lastSunday), bulletin(lastSunday, '지난 주의 말씀'));
    await setDoc(doc(db, 'bulletins', twoWeeks), bulletin(twoWeeks, '두 주 전의 말씀'));
  });
  await page.goto('#/guide');
  const link = page.getByRole('list', { name: '지난 주보' }).getByRole('link', { name: /두 주 전의 말씀/ });
  await link.focus();
  const y = () => page.evaluate(() => Math.round(window.scrollY));
  const before = await y();
  expect(before).toBeGreaterThan(0);
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-bulletin]')).toHaveAttribute('data-bulletin', twoWeeks);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(formatMonthDay(twoWeeks));
  await expect.poll(y).toBe(0);
  // 지난 주보는 「이번 주」 아래의 화면이다: 모든 구역이 한 장에 이어진다
  await expect(page.getByRole('tab', { name: '이번 주' })).toHaveAttribute('aria-selected', 'true');
  await page.goBack();
  await expect(page.getByRole('tab', { name: '안내' })).toHaveAttribute('aria-selected', 'true');
  await expect(link).toBeFocused();
  await expect.poll(y).toBe(before);
  // 첫 화면 아래의 「지난 주보 보기」는 목록 화면으로 간다
  await page.goto('#/');
  await page.getByRole('link', { name: '지난 주보 보기' }).click();
  await expect(page).toHaveURL(url => url.hash === '#/guide/archive');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('지난 주보');
  await expect(page.getByRole('list', { name: '지난 주보' }).getByRole('link')).toHaveCount(2);
});

test('관리 화면에서 쓰던 중에 「관리」 탭을 다시 눌러도 그 화면을 떠나지 않는다', async ({ page }) => {
  await seed(async db => {
    await setDoc(doc(db, 'invites', email), { name: '관리자', role: 'admin', classIds: [] });
    await setDoc(doc(db, 'bulletins', lastSunday), bulletin(lastSunday, '지난 주의 말씀'));
  });
  await loginAsEmu(page, email, '관리자');
  await page.goto('#/t/admin/announcements');
  await expect(page).toHaveURL(/#\/t\/admin\/announcements$/);
  await page.getByRole('tab', { name: '관리' }).click();
  await expect(page).toHaveURL(/#\/t\/admin\/announcements$/);
  // 지난 주보에서는 「주보」를 다시 누르면 이번 주로 돌아간다
  await page.goto(`#/t/bulletin/${lastSunday}`);
  await expect(page.locator('[data-bulletin]')).toHaveAttribute('data-bulletin', lastSunday);
  await page.getByRole('tab', { name: '주보' }).click();
  await expect(page).toHaveURL(/#\/t$/);
});

// 첫 진입을 빠르게: 다시 들어온 기기는 서버 답을 기다리는 동안 지난번에 받아 둔 주보를 먼저 본다
test('다시 들어오면 지난번에 받은 주보를 먼저 보여 주고, 서버 답이 오면 새 내용으로 바꾼다', async ({ page }) => {
  await seed(async db => {
    await setDoc(doc(db, 'bulletins', sunday), bulletin(sunday, '함께 짓는 집'));
  });
  await page.goto('#/');
  const order = page.getByRole('table', { name: '예배 순서' });
  await expect(order).toContainText('함께 짓는 집');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(motto.title);

  // 그 사이 관리자가 주보를 고쳤고, 이번에는 서버 답이 늦다
  await seed(async db => {
    await setDoc(doc(db, 'bulletins', sunday), bulletin(sunday, '새로 고친 제목'));
  });
  let release!: () => void;
  const held = new Promise<void>(resolve => { release = resolve; });
  await page.route(/127\.0\.0\.1:8080/, async route => {
    await held;
    await route.continue();
  });
  await page.reload();
  // 서버 답을 기다리지 않고 지난 내용과 표어가 보인다(「불러오는 중」에 머물지 않는다)
  await expect(order).toContainText('함께 짓는 집');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(motto.title);
  await expect(page.getByText('불러오는 중이에요')).toHaveCount(0);

  // 서버 답이 오면 고친 내용으로 바뀐다
  release();
  await expect(order).toContainText('새로 고친 제목');
  await expect(order).not.toContainText('함께 짓는 집');
});

// 이름이 든 명단은 기기에 남은 옛 주보만 보고 그리지 않는다: 서버가 이 주보가 게시돼 있다고 답한 뒤에 보인다
test('다시 들어왔을 때 반별 명단은 서버가 주보를 확인해 준 뒤에만 보인다', async ({ page }) => {
  await seed(async db => {
    await setDoc(doc(db, 'classes', 'stale-roster-C71'), { name: '솔빛반', order: 1, grade: 1 });
    await setDoc(doc(db, 'bulletins', sunday), bulletin(sunday, '함께 짓는 집'));
    await setDoc(doc(db, 'bulletins', sunday, 'members', 'main'), {
      newFriends: [], birthdays: [],
      roster: { sunday: lastSunday, classes: [
        { name: '솔빛반', teachers: [], students: [{ name: '은물결', present: true }] },
      ] },
      offerings: { sunday: lastSunday, tithe: [], thanks: [], weekly: [] },
    });
  });
  await page.goto('#/');
  const first = await storyPage(page, 'roster');
  await expect(first.getByRole('list', { name: '솔빛반 학생' })).toContainText('은물결');

  let release!: () => void;
  const held = new Promise<void>(resolve => { release = resolve; });
  await page.route(/127\.0\.0\.1:8080/, async route => {
    await held;
    await route.continue();
  });
  await page.reload();
  // 「우리 반」 탭 그대로 다시 열린다. 지난번에 받은 주보로 화면은 바로 뜨지만(「불러오는 중」 없음) 명단은 아직 없다
  await expect(page.getByRole('tab', { name: '우리 반' })).toHaveAttribute('aria-selected', 'true');
  await page.waitForTimeout(500);
  await expect(page.getByText('불러오는 중이에요')).toHaveCount(0);
  await expect(page.getByText('은물결')).toHaveCount(0);

  release();
  const again = await storyPage(page, 'roster');
  await expect(again.getByRole('list', { name: '솔빛반 학생' })).toContainText('은물결');
});

// 게시를 내린 주보는 이 기기에 옛 사본이 남아 있어도 다시 먼저 보여 주지 않는다(내린 것을 서버에서 한 번 확인한 뒤로는)
test('게시를 내린 주보는 서버에서 확인한 뒤로는 옛 사본으로 다시 보이지 않는다', async ({ page }) => {
  await seed(async db => {
    await setDoc(doc(db, 'bulletins', sunday), bulletin(sunday, '함께 짓는 집'));
  });
  await page.goto('#/');
  const order = page.getByRole('table', { name: '예배 순서' });
  await expect(order).toContainText('함께 짓는 집');

  // 관리자가 게시를 내렸다. 다음에 열면 서버 답으로 「아직 없어요」가 된다
  await seed(async db => {
    await setDoc(doc(db, 'bulletins', sunday), { ...bulletin(sunday, '함께 짓는 집'), published: false });
  });
  await page.reload();
  await expect(page.getByRole('heading', { name: '이번 주 주보가 아직 없어요' })).toBeVisible();
  await expect(order).toHaveCount(0);

  // 화면을 가렸다 다시 보아도(주보를 기다리는 동안 다시 확인한다) 옛 사본이 덮지 않는다
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await page.waitForTimeout(300);
  await expect(order).toHaveCount(0);

  // 그 뒤로는 서버 답이 늦어도 옛 사본을 먼저 보여 주지 않는다
  let release!: () => void;
  const held = new Promise<void>(resolve => { release = resolve; });
  await page.route(/127\.0\.0\.1:8080/, async route => {
    await held;
    await route.continue();
  });
  await page.reload();
  await expect(page.getByRole('tab', { name: '이번 주' })).toBeVisible();
  await page.waitForTimeout(700);
  await expect(order).toHaveCount(0);
  release();
  await expect(page.getByRole('heading', { name: '이번 주 주보가 아직 없어요' })).toBeVisible();
});
