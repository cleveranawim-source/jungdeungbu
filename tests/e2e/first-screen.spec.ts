// 첫 화면: 누구나 열자마자 이번 주 주보 한 장. 탭은 누구나 둘(주보·기도), 관리자 셋(주보·출석·관리).
import { expect, test, type Locator } from '@playwright/test';
import { doc, setDoc, Timestamp } from 'firebase/firestore';
import { addDays, formatMonthDay, nearestSunday, toDateId } from '../../src/lib/dates';
import { faceSettled, loginAsEmu, openRoster, storyPage } from './helpers';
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

test('360px 첫 화면은 탭 둘이고 앞표지에서 예배안내까지 네 면을 넘겨 읽는다', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await seed(async db => {
    await setDoc(doc(db, 'bulletins', sunday), bulletin(sunday, '함께 짓는 집'));
    await setDoc(doc(db, 'announcements/a1'), {
      title: '겨울 수련회 신청', body: '반 선생님께 신청해 주세요.', pinned: false, createdAt: Timestamp.now(),
      startDate: toDateId(addDays(nearestSunday(new Date()), -3)), endDate: toDateId(addDays(nearestSunday(new Date()), 3)),
    });
  });
  await page.goto('#/');
  await expect(page.getByRole('tab')).toHaveText(['주보', '기도']);
  await expect(page.getByRole('tab', { name: '주보' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByText('어서 와요, 반가워요')).toBeVisible();

  // 첫 화면 안에 네 면의 이름표와 앞표지의 날짜·표어가 들어오고, 화면 제목은 주보 하나다
  const cover = await storyPage(page, 'cover');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(`${formatMonthDay(sunday)} 주일예배 주보`);
  const faces = page.getByRole('navigation', { name: '주보 면' }).getByRole('button');
  await expect(faces).toHaveCount(4);
  for (const face of await faces.all()) await expect(face).toBeInViewport({ ratio: 1 });
  await expect(cover.getByText(`${formatMonthDay(sunday)} 주일예배`, { exact: true })).toBeInViewport({ ratio: 1 });
  await expect(cover).toContainText(motto.title);
  // 표어 말씀은 접어 두지 않고 앞표지에 그대로 싣는다
  await expect(cover.getByRole('blockquote')).toContainText(verse);
  await expect(cover).toContainText(motto.ref);

  // 「다음 면」만 눌러 끝(예배안내)까지 읽는다
  await expect(page.getByRole('button', { name: /주보 열기|다음 장|이전 장/ })).toHaveCount(0);
  expect(await page.locator('[data-part]').evaluateAll(els => els.map(el => el.getAttribute('data-part'))))
    .toEqual(['order', 'word', 'news', 'place', 'selfcheck']);
  for (const [i, key] of (['worship', 'people', 'guide'] as const).entries()) {
    await page.locator('[data-face]:not([inert])').getByRole('button', { name: /다음 면/ }).click();
    await expect(faces.nth(i + 1)).toHaveAttribute('aria-current', 'true');
    await faceSettled(page, key);
    if (key === 'worship') {
      await expect(page.getByRole('table', { name: '예배 순서' })).toContainText('함께 짓는 집');
      const news = page.locator('[data-part="news"]');
      await expect(news.getByRole('heading', { name: /알려드려요/ })).toContainText('이번 주 소식');
      await expect(news).toContainText('겨울 수련회 신청');
    }
  }
  await expect(page.locator('[data-part="place"]')).toContainText('견본 예배실');
  await expect(page.getByRole('heading', { name: '예배안내', exact: true })).toBeInViewport();
  // 말씀 다시 읽기는 주보 아래에 있다
  await expect(page.getByRole('link', { name: '지난 말씀 다시 읽기' })).toHaveAttribute('href', '#/sermon');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
});

// 주보의 본문 칸을 비우고 설교 문서에만 본문을 적은 주에도 순서표의 성경봉독 줄에 본문이 실린다
test('주보에 본문을 적지 않았으면 그 주 설교의 제목과 본문을 순서표에 싣는다', async ({ page }) => {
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
  // 순서표에 실렸으니 「오늘 말씀」에 되풀이하지 않는다
  await expect(page.locator('[data-part="word"]').getByText('에베소서 2장 19-22절')).toHaveCount(0);
});

test('주보가 없는 주에는 안내와 표어·말씀을 보여 주고 빈 구절은 인용 자리도 생략한다', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto('#/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('어서 와요, 반가워요');
  await expect(page.getByRole('heading', { name: '이번 주 주보가 아직 없어요' })).toBeVisible();
  await expect(page.getByRole('heading', { name: '이번 주 소식' })).toHaveCount(0);
  await expect(page.locator('[data-bulletin]')).toHaveCount(0);
  // 주보가 없어도 표어와 안내는 그대로 보인다
  await expect(page.getByText(motto.title, { exact: true })).toBeVisible();
  await expect(page.getByText('견본 예배실')).toBeVisible();
  await page.getByRole('button', { name: /올해 표어 말씀/ }).click();
  await expect(page.getByText(verse)).toBeVisible();
  await expect(page.getByText(motto.ref)).toBeVisible();
  await seed(db => setDoc(doc(db, 'settings/info'), { motto: { ...motto, verse: '  ' } }));
  await page.reload();
  await expect(page.getByRole('heading', { name: '이번 주 주보가 아직 없어요' })).toBeVisible();
  await expect(page.getByText(motto.title, { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /올해 표어 말씀/ })).toHaveCount(0);
});

test('이번 주 주보가 아직이면 지난 주보를 먼저 보여 주고 그렇다고 알린다', async ({ page }) => {
  await seed(async db => {
    await setDoc(doc(db, 'bulletins', lastSunday), bulletin(lastSunday, '지난 주의 말씀'));
    await setDoc(doc(db, 'bulletins', toDateId(addDays(nearestSunday(new Date()), -14))), bulletin(toDateId(addDays(nearestSunday(new Date()), -14)), '두 주 전의 말씀'));
    await setDoc(doc(db, 'invites', email), { name: '한이솔', role: 'admin', classIds: [] });
  });
  for (const role of ['누구나', '관리자']) {
    if (role === '누구나') await page.goto('#/');
    else await loginAsEmu(page, email, '한이솔');
    const note = page.getByRole('note');
    await expect(note).toContainText('이번 주 주보는 아직 준비 중이에요');
    await expect(note).toContainText(`${formatMonthDay(lastSunday)} 주보`);
    await expect(page.locator('[data-bulletin]')).toHaveAttribute('data-bulletin', lastSunday);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(new RegExp(`${formatMonthDay(lastSunday)} 주일예배`));
    // 지난 주보 목록에는 지금 보여 주는 호가 다시 나오지 않는다
    await page.getByRole('button', { name: /지난 주보/ }).click();
    await expect(page.getByRole('link', { name: /두 주 전의 말씀/ })).toBeVisible();
    await expect(page.getByRole('link', { name: /지난 주의 말씀/ })).toHaveCount(0);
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
  await expect(page.getByRole('table', { name: '예배 순서' })).toContainText('함께 짓는 집');
  // 관리자 화면의 주보에는 「관리자 로그인」 줄이 없다
  await expect(page.getByRole('link', { name: '관리자 로그인' })).toHaveCount(0);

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
  for (const path of ['', '/home', '/bulletin', '/bulletin/read', '/nope']) {
    await open(`#/s/${token}${path}`);
    await selected('주보');
    await expect(page.locator('[data-bulletin]'), path).toHaveAttribute('data-bulletin', sunday);
  }
  await open(`#/bulletin/${lastSunday}`);
  await expect(page.locator('[data-bulletin]')).toHaveAttribute('data-bulletin', lastSunday);
  await expect(page.getByRole('link', { name: '이번 주 주보' })).toBeVisible();
  await open('#/sermon');
  await selected('주보');
  await expect(page.getByRole('link', { name: /함께 짓는 집/ })).toBeVisible();
  await open(`#/sermon/${sunday}`);
  await selected('주보');
  await expect(page.getByText('한 집으로 지어져 가요.')).toBeVisible();
  // 말씀을 보다가 주보 탭을 다시 누르면 주보로 돌아간다
  await page.getByRole('tab', { name: '주보' }).click();
  await expect(page).toHaveURL(url => url.hash === '#/');
  await expect(page.locator('[data-bulletin]')).toBeVisible();
  for (const tab of ['prayer', 'me']) {
    await open(`#/s/${token}/${tab}`);
    await selected(tab === 'prayer' ? '기도' : '주보');
    await expect(page).toHaveURL(url => url.hash === (tab === 'prayer' ? '#/prayer' : '#/'));
  }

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

test('1280px 관리자 화면은 820px, 관리 메뉴는 960px 틀에 제목·본문·로그아웃을 맞춘다', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 844 });
  await seed(async db => {
    await setDoc(doc(db, 'invites', email), { name: '관리자', role: 'admin', classIds: [] });
    for (const date of [sunday, lastSunday]) await setDoc(doc(db, 'bulletins', date), bulletin(date, '함께 짓는 집'));
  });
  await loginAsEmu(page, email, '관리자');
  await page.evaluate(() => document.fonts.ready);

  const frame = (width: number) => ({ left: (1280 - width) / 2, right: (1280 + width) / 2 });
  const teacher = frame(820);
  const menu = frame(960);
  async function startsAtFrame(item: Locator, bounds = teacher, tolerance = 2) {
    await expect(item).toBeVisible();
    expect(Math.abs((await item.boundingBox())!.x - bounds.left), item.toString()).toBeLessThanOrEqual(tolerance);
  }
  async function spansFrame(first: Locator, last = first, bounds = teacher, tolerance = 2) {
    await startsAtFrame(first, bounds, tolerance);
    await expect(last).toBeVisible();
    const box = (await last.boundingBox())!;
    expect(Math.abs(box.x + box.width - bounds.right), last.toString()).toBeLessThanOrEqual(2);
  }

  // 주보: 종이 한 장이 틀을 채우고, 넓은 화면에서도 한 번에 한 면만 펼쳐 둔다
  await spansFrame(page.locator('[data-bulletin]'));
  await spansFrame(page.getByRole('navigation', { name: '지난 주보' }));
  await expect(page.locator('[data-face]:not([inert])')).toHaveCount(1);
  await spansFrame(page.locator('[data-face="cover"]'));
  await page.getByRole('tab', { name: '출석', exact: true }).click();
  await startsAtFrame(page.getByRole('heading', { level: 1, name: '출석', exact: true }));
  await spansFrame(page.getByRole('group', { name: '출석 날짜' }).locator('..'));
  await spansFrame(page.getByRole('button', { name: /학생 자세히/ }));
  await page.getByRole('tab', { name: '관리', exact: true }).click();
  await startsAtFrame(page.getByRole('heading', { level: 1, name: '관리', exact: true }), menu);
  const groups = page.getByRole('navigation', { name: '관리 메뉴' }).locator('section');
  await expect(groups).toHaveCount(3);
  await spansFrame(groups.first(), groups.last(), menu);
  const tops = await groups.evaluateAll(cards => cards.map(card => card.getBoundingClientRect().top));
  expect(Math.max(...tops) - Math.min(...tops)).toBeLessThanOrEqual(2);
  const logout = page.getByRole('button', { name: '로그아웃' });
  await startsAtFrame(logout, menu);
  await startsAtFrame(logout.locator('svg'), menu);
});

test('누구나 보는 첫 화면 HTML에 반 문서 ID와 학생 고유 번호가 없고, 명단을 싣지 않은 주보는 반별 숫자만 보여 준다', async ({ page }) => {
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
  await expect(page.getByText('어서 와요, 반가워요')).toBeVisible();
  const counts = await storyPage(page, 'counts');
  await expect(counts.getByRole('table', { name: '반별 출석' }).getByRole('row', { name: '솔빛반 1명 2명' })).toBeVisible();
  await expect(page.locator('[data-part="roster"]')).toHaveCount(0);
  for (const tab of ['기도', '주보']) {
    await page.getByRole('tab', { name: tab }).click();
    if (tab === '주보') await storyPage(page, 'counts');
    else await expect(page.getByRole('button', { name: '목사님께 보내기' })).toBeVisible();
    const html = await page.locator('html').innerHTML();
    expect(html).not.toContain(id);
    // 게시할 때 주보에 복사하지 않은 이름은 학생 문서에서 따로 읽어 오지 않는다
    expect(html).not.toContain(peer);
    expect(html).not.toContain('은물결');
    expect(html).not.toContain(token);
  }
  expect(await page.evaluate(() => location.href)).not.toContain(token);
});

test('반별 명단을 실은 주보는 누구나 이름을 읽되, 반 문서 ID·학생 고유 번호·금액은 화면 어디에도 없다', async ({ page }) => {
  const id = 'home-roster-scope-B61';
  await seed(async db => {
    await setDoc(doc(db, 'classes', id), { name: '솔빛반', order: 1, grade: 1 });
    await setDoc(doc(db, 'students', token), { classId: id }, { merge: true });
    await setDoc(doc(db, 'bulletins', sunday), {
      ...bulletin(sunday, '함께 짓는 집'),
      attendance: { sunday: lastSunday, classes: [{ name: '솔빛반', present: 1, total: 2 }], students: { present: 1, total: 2 }, teachers: null },
    });
    await setDoc(doc(db, 'bulletins', sunday, 'members', 'main'), {
      newFriends: [], birthdays: [],
      roster: { sunday: lastSunday, classes: [{ name: '솔빛반', teachers: ['한이레'], students: [{ name: '은물결', present: true }, { name: '라온누리', present: false }] }] },
      offerings: { sunday: lastSunday, tithe: [], thanks: ['한이레'], weekly: ['은물결'] },
    });
  });
  await page.goto('#/');
  const roster = await storyPage(page, 'roster');
  await expect(roster.getByRole('list', { name: '솔빛반 학생' }).getByRole('listitem')).toHaveText(['은물결 출석', '라온누리']);
  await expect(page.getByRole('table', { name: '반별 출석' })).toHaveCount(0);
  const gifts = await storyPage(page, 'offerings');
  await expect(gifts).toContainText(`하나님께 드린 예물 ${formatMonthDay(lastSunday)}`);
  await expect(gifts.locator('dl > div')).toHaveText(['십일조—', '감사헌금한이레', '주일헌금은물결']);
  const html = await page.locator('html').innerHTML();
  expect(html).not.toContain(id);
  expect(html).not.toContain(token);
  expect(html).not.toMatch(/\d[\d,]*\s*원/);
});

test('두 첫 화면에서 지난 주일과 다가오는 주일을 구별해 알린다', async ({ page }) => {
  await seed(async db => {
    await setDoc(doc(db, 'invites', email), { name: '한이솔', role: 'admin', classIds: [] });
    await setDoc(doc(db, 'bulletins/2026-12-06'), bulletin('2026-12-06', '함께 짓는 집'));
  });
  const monday = new Date(2026, 11, 7, 12);
  const saturday = new Date(2026, 11, 12, 12);
  for (const role of ['누구나', '관리자']) {
    await page.clock.setFixedTime(monday);
    if (role === '누구나') await page.goto('#/');
    else await loginAsEmu(page, email, '한이솔');
    await expect(page.getByText('지난 주일 12월 6일', { exact: true })).toBeVisible();
    await expect(page.locator('[data-bulletin]')).toHaveAttribute('data-bulletin', '2026-12-06');
    await expect(page.getByRole('note')).toHaveCount(0);
    await page.clock.setFixedTime(saturday);
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await expect(page.getByText(/다가오는 주일 12월 13일/)).toBeVisible();
    // 토요일: 내일 주보가 아직이면 지난 주보를 먼저, 그렇다고 알리며 보여 준다
    await expect(page.getByRole('note')).toContainText('12월 6일 주보');
    await expect(page.locator('[data-bulletin]')).toHaveAttribute('data-bulletin', '2026-12-06');
  }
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
  await page.getByRole('tab', { name: '주보' }).press('End');
  const me = page.getByRole('tab', { name: '기도' });
  await expect(me).toHaveAttribute('aria-selected', 'true');
  await expect(me).toBeFocused();
  await expect.poll(y).toBe(0);
  await page.goBack();
  await expect(page.getByRole('tab', { name: '주보' })).toHaveAttribute('aria-selected', 'true');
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
    await page.getByRole('tab', { name: '기도', exact: true }).click();
    await expect(page.getByRole('tab', { name: '기도', exact: true })).toHaveAttribute('aria-selected', 'true');
    await spacer.evaluate(el => { el.parentNode?.removeChild(el); });
    await page.goBack();
    await expect(ready).toBeVisible();
    if (manual) {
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

test('넓은 화면에서도 좁은 화면에서도 2면은 예배 순서 아래로 소식을 잇고 옆으로 넘치지 않는다', async ({ page }) => {
  await seed(async db => {
    await setDoc(doc(db, 'bulletins', sunday), bulletin(sunday, '함께 짓는 집'));
    await setDoc(doc(db, 'announcements/a1'), {
      title: '겨울 수련회 신청', body: '반 선생님께 신청해 주세요.', pinned: false, createdAt: Timestamp.now(),
      startDate: toDateId(addDays(nearestSunday(new Date()), -3)), endDate: toDateId(addDays(nearestSunday(new Date()), 3)),
    });
  });
  const boxes = async () => ({
    order: (await page.locator('[data-part="order"]').boundingBox())!,
    news: (await page.locator('[data-part="news"]').boundingBox())!,
    sheet: (await page.locator('[data-bulletin]').boundingBox())!,
  });
  const noSideways = () => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('#/');
    await expect(await storyPage(page, 'news')).toContainText('겨울 수련회 신청');
    const box = await boxes();
    expect(box.news.y, `${width}px`).toBeGreaterThanOrEqual(box.order.y + box.order.height - 2);
    expect(Math.abs(box.news.x - box.order.x), `${width}px`).toBeLessThanOrEqual(2);
    // 종이는 가운데 읽기 폭을 넘지 않고, 펼친 면은 종이 안에 있다
    expect(box.sheet.width).toBeLessThanOrEqual(840);
    expect(box.order.x).toBeGreaterThanOrEqual(box.sheet.x);
    expect(box.order.x + box.order.width).toBeLessThanOrEqual(box.sheet.x + box.sheet.width + 1);
    expect(await noSideways()).toBe(true);
  }

  // 폭이 바뀌어도(화면을 돌려도) 읽던 면에 그대로 맞춰진다
  const current = page.getByRole('navigation', { name: '주보 면' }).getByRole('button').nth(1);
  for (const [width, height] of [[844, 390], [320, 568], [1280, 844], [390, 844]]) {
    await page.setViewportSize({ width, height });
    await faceSettled(page, 'worship');
    await expect(current, `${width}px`).toHaveAttribute('aria-current', 'true');
    // 종이 높이도 그 면에 맞는다(다른 면의 높이가 남아 빈 종이가 생기지 않는다)
    await expect.poll(() => page.locator('[data-face="worship"]').evaluate(el =>
      Math.abs(el.getBoundingClientRect().height - el.parentElement!.getBoundingClientRect().height)), { message: `${width}px` }).toBeLessThan(1);
  }
});

test('이번 주 주보를 기다리던 화면을 다시 보면 새로 올라온 주보로 바뀐다', async ({ page }) => {
  await seed(db => setDoc(doc(db, 'bulletins', lastSunday), bulletin(lastSunday, '지난 주의 말씀')));
  await page.goto('#/');
  await expect(page.getByRole('note')).toContainText('이번 주 주보는 아직 준비 중이에요');
  await seed(db => setDoc(doc(db, 'bulletins', sunday), bulletin(sunday, '새로 올라온 말씀')));
  // 화면을 껐다 다시 켠 것처럼(토요일에 열어 둔 화면을 주일 아침에 다시 볼 때)
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(page.locator('[data-bulletin]')).toHaveAttribute('data-bulletin', sunday);
  await expect(page.getByRole('note')).toHaveCount(0);
  await expect(page.getByRole('table', { name: '예배 순서' })).toContainText('새로 올라온 말씀');
});

test('지난 주보 목록을 펼쳐 한 호를 보고 돌아오면 목록이 펼쳐진 채 그 링크에 초점이 돌아온다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 });
  const twoWeeks = toDateId(addDays(nearestSunday(new Date()), -14));
  await seed(async db => {
    await setDoc(doc(db, 'bulletins', sunday), bulletin(sunday, '함께 짓는 집'));
    await setDoc(doc(db, 'bulletins', lastSunday), bulletin(lastSunday, '지난 주의 말씀'));
    await setDoc(doc(db, 'bulletins', twoWeeks), bulletin(twoWeeks, '두 주 전의 말씀'));
  });
  await page.goto('#/');
  const archive = page.getByRole('button', { name: /지난 주보/ });
  await archive.click();
  const link = page.getByRole('link', { name: /두 주 전의 말씀/ });
  await link.focus();
  const y = () => page.evaluate(() => Math.round(window.scrollY));
  const before = await y();
  expect(before).toBeGreaterThan(0);
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-bulletin]')).toHaveAttribute('data-bulletin', twoWeeks);
  await expect.poll(y).toBe(0);
  await page.goBack();
  await expect(archive).toHaveAttribute('aria-expanded', 'true');
  await expect(link).toBeFocused();
  await expect.poll(y).toBe(before);
  // 새로 연 화면은 늘 접힌 채로 시작한다
  await page.goto('#/prayer');
  await page.getByRole('tab', { name: '주보' }).click();
  await expect(archive).toHaveAttribute('aria-expanded', 'false');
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
