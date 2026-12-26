import { expect, test, type Locator } from '@playwright/test';
import { doc, setDoc, Timestamp } from 'firebase/firestore';
import { addDays, formatMonthDay, nearestSunday, toDateId } from '../../src/lib/dates';
import { loginAsEmu } from './helpers';
import { clear, seed } from './seed';

const token = 'homeScreenStudent00001';
const email = 'home-teacher@example.com';
const sunday = toDateId(nearestSunday(new Date()));
const verse = '그의 안에서 건물마다 서로 연결하여 주 안에서 성전이 되어 가고 너희도 성령 안에서 하나님이 거하실 처소가 되기 위하여 그리스도 예수 안에서 함께 지어져 가느니라';
const motto = { title: '함께 지어져 가는 우리', subtitle: '하나님이 우리를 한 집으로 지어 가세요.', verse, ref: '에베소서 2:21-22' };

test.beforeEach(async () => {
  await clear();
  await seed(async db => {
    await setDoc(doc(db, 'settings/info'), { motto });
    await setDoc(doc(db, 'students', token), { name: '은물결', classId: 'classA', active: true, birthday: null, streak: 0, lastPresent: null });
  });
});

test('360px 첫 화면에 표어·말씀 전체와 장절이 있고 이번 주가 이어진다', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto(`#/s/${token}`);
  const face = page.getByRole('region', { name: motto.title, exact: true });
  await expect(face.getByRole('heading', { name: motto.title })).toBeInViewport({ ratio: 1 });
  await expect(face.getByText(verse)).toBeInViewport({ ratio: 1 });
  await expect(face.getByText(motto.ref)).toBeInViewport({ ratio: 1 });
  const next = page.getByRole('heading', { name: '이번 주 주보가 아직 없어요' });
  await expect(next).toBeVisible();
  await expect(page.getByRole('button', { name: '이번 주 소식' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: '이번 주 소식' })).toHaveCount(0);
  const nav = await page.getByRole('tablist').boundingBox();
  const citation = await face.getByText(motto.ref).boundingBox();
  expect(citation!.y + citation!.height).toBeLessThan(nav!.y);
  expect((await next.boundingBox())!.y).toBeLessThan(nav!.y);
});

test('빈 구절은 인용 자리와 장절도 생략하고 제목이 비면 중등부 이름을 쓴다', async ({ page }) => {
  await seed(db => setDoc(doc(db, 'settings/info'), { motto: { ...motto, verse: '  ' } }));
  await page.goto(`#/s/${token}`);
  const face = page.getByRole('region', { name: motto.title, exact: true });
  await expect(face.getByRole('heading', { name: motto.title })).toBeVisible();
  await expect(face.locator('figure')).toHaveCount(0);
  await expect(face.getByText(motto.ref)).toHaveCount(0);
  await seed(db => setDoc(doc(db, 'settings/info'), { motto: { ...motto, title: '', subtitle: '' } }));
  await page.reload();
  const fallback = page.getByRole('region', { name: '명지대학교교회 중등부', exact: true });
  await expect(fallback.getByText(motto.ref)).toBeVisible();
  await expect(fallback.getByRole('heading', { name: '명지대학교교회 중등부' })).toBeVisible();
});

test('교사 홈의 세 카드는 담당 반 합계로 열리고 출석을 찍어 돌아오면 갱신된다', async ({ page }) => {
  await seed(async db => {
    await setDoc(doc(db, 'invites', email), { name: '한이솔', role: 'teacher', classIds: ['classA','classB'] });
    for (const [id, name, order] of [['classA','새싹반',1],['classB','햇살반',2],['otherClass','다른반',3]] as const)
      await setDoc(doc(db, 'classes', id), { name, order, grade: 1 });
    await setDoc(doc(db, 'bulletins', sunday), { date: sunday, published: true, sermonTitle: '함께 짓는 집' });
    const prayer = { createdAt: Timestamp.now(), text: '예시 기도', studentName: '은물결', authorUid: 'seed' };
    await setDoc(doc(db, 'classes/classB/prayers/new'), prayer);
    await setDoc(doc(db, 'prayers/private'), { ...prayer, classId: 'classA' });
    await setDoc(doc(db, 'prayers/other'), { ...prayer, classId: 'otherClass' });
    await setDoc(doc(db, 'classes/classA/prayers/old'), { ...prayer, createdAt: Timestamp.fromMillis(Date.now() - 8*86400000) });
  });
  await loginAsEmu(page, email, '한이솔');
  const home = page.getByRole('tab', { name: '홈' });
  await expect(page.getByRole('tab').first()).toHaveText('홈');
  await expect(home).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('한이솔 선생님, 반가워요');
  await expect(page.getByRole('blockquote')).toHaveText(verse);
  const attendance = page.getByRole('link', { name: /우리 반 출석/ });
  await expect(attendance).toContainText('새싹반아직 출석 전 · 전체 1명');
  await expect(attendance).toContainText('햇살반학생 없음');
  await expect(attendance).not.toContainText('0 / 1명');
  await expect(attendance).toHaveAccessibleName('우리 반 출석');
  await expect(attendance).toHaveAccessibleDescription(/새싹반.*전체 1명.*햇살반.*학생 없음/);
  await expect(attendance).not.toContainText('다른반');
  const html = await page.locator('html').innerHTML();
  for (const id of ['classA', 'classB', 'otherClass']) expect(html).not.toContain(id);
  const bulletin = page.getByRole('link', { name: /이번 주 주보/ });
  await expect(bulletin).toContainText('게시됨');
  await expect(bulletin).toHaveAccessibleName('이번 주 주보');
  await expect(bulletin).toHaveAccessibleDescription('게시됨');
  await bulletin.click();
  await expect(page).toHaveURL(/#\/t\/bulletin$/);
  await home.click();
  const prayers = page.getByRole('link', { name: /새 기도 제목/ });
  await expect(prayers).toContainText('최근 7일 새 기도 2개');
  await expect(prayers).toHaveAccessibleName('새 기도 제목');
  await expect(prayers).toHaveAccessibleDescription('최근 7일 새 기도 2개');
  await prayers.click();
  await expect(page).toHaveURL(/#\/t\/prayer$/);
  await home.click();
  await attendance.click();
  await expect(page).toHaveURL(/#\/t\/attendance$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('출석');
  const student = page.getByRole('button', { name: /은물결/ });
  await student.click();
  await expect(student).toHaveAttribute('aria-pressed', 'true');
  await expect(student).not.toHaveAttribute('aria-busy', 'true');
  await home.click();
  await expect(attendance).toContainText('새싹반1 / 전체 1명');
});

test('세 반을 보는 관리자는 첫 화면에서 전체 출석·입력한 반·주보·기도를 확인한다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await seed(async db => {
    await setDoc(doc(db, 'invites', email), { name: '한이솔', role: 'admin', classIds: [] });
    const classIds = ['classA', 'classB', 'classC'];
    for (const [index, id] of classIds.entries()) {
      await setDoc(doc(db, 'classes', id), { name: `새봄 ${index + 1}반`, order: index, grade: 1 });
    }
    const students = [
      { id: token, name: '은물결', classId: 'classA', active: true, present: true },
      { id: 'homeScreenStudent00002', name: '소나린', classId: 'classB', active: true, present: false },
      { id: 'homeScreenStudent00003', name: '온여울', classId: 'classC', active: false, present: true },
    ];
    for (const { id, name, classId, active, present } of students) {
      await setDoc(doc(db, 'students', id), { name, classId, active, birthday: null, streak: 0, lastPresent: null });
      await setDoc(doc(db, 'students', id, 'attendance', sunday), { date: sunday, present });
    }
  });
  await loginAsEmu(page, email, '한이솔');
  const attendance = page.getByRole('link', { name: /전체 출석/ });
  await expect(attendance).toContainText('출석 기록 / 등록 학생 1 / 2명');
  await expect(attendance).toContainText('학생 있는 2개 반 중 2개 반에 출석 기록이 있어요.');
  await expect(attendance).not.toContainText('새봄');
  const prayer = page.getByRole('link', { name: /새 기도 제목/ });
  await expect(prayer).toContainText('새 기도 없음');
  await expect(page.getByRole('link', { name: /이번 주 주보/ })).toContainText('아직 게시 전');
  await expect(page.getByRole('blockquote')).toHaveText(verse);
  await page.evaluate(() => document.fonts.ready);
  const card = await prayer.boundingBox();
  const menu = await page.getByRole('tablist').boundingBox();
  expect(card!.y + card!.height).toBeLessThanOrEqual(menu!.y);

  await page.setViewportSize({ width: 360, height: 640 });
  const tabs = page.getByRole('tablist', { name: '교사 메뉴' }).getByRole('tab');
  await expect(tabs).toHaveText(['홈', '출석', '우리 반', '기도', '주보', '관리']);
  for (const tab of await tabs.all()) {
    await expect(tab).toBeInViewport({ ratio: 1 });
    const box = await tab.boundingBox();
    expect(box!.width).toBeGreaterThanOrEqual(44);
    expect(box!.height).toBeGreaterThanOrEqual(44);
  }
});

test('1280px 교사 탭은 820px, 관리 메뉴는 960px 틀에 제목·본문·로그아웃을 맞춘다', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 844 });
  await seed(async db => {
    await setDoc(doc(db, 'invites', email), { name: '관리자', role: 'admin', classIds: [] });
    await setDoc(doc(db, 'classes/classA'), { name: '새싹반', order: 1, grade: 1 });
    for (const date of [sunday, toDateId(addDays(nearestSunday(new Date()), -7))]) {
      await setDoc(doc(db, 'bulletins', date), { date, published: true });
    }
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
  async function openTab(name: string, bounds = teacher) {
    await page.getByRole('tab', { name, exact: true }).click();
    await startsAtFrame(page.getByRole('heading', { level: 1, name, exact: true }), bounds);
  }

  await startsAtFrame(page.getByRole('heading', { level: 1 }));
  // 홈은 종이가 1도 기울어 왼쪽 위 모서리만 약 4px 더 나온다.
  await spansFrame(
    page.getByRole('link', { name: '전체 출석' }).locator('..'),
    page.getByRole('link', { name: '이번 주 주보' }).locator('..'),
    teacher,
    6,
  );
  await openTab('출석');
  await spansFrame(page.getByRole('group', { name: '출석 날짜' }).locator('..'), page.getByRole('button', { name: /은물결/ }));
  await openTab('우리 반');
  await spansFrame(page.locator('main [data-ink]'));
  await spansFrame(page.locator('section').filter({ has: page.getByRole('list', { name: '학생 목록' }) }));
  await openTab('기도');
  await spansFrame(page.locator('main [data-ink]'));
  const prayers = page.locator('main section');
  await spansFrame(prayers.first(), prayers.last());
  await openTab('주보');
  await spansFrame(page.getByRole('button', { name: /주일 주보 열기$/ }));
  await spansFrame(page.getByRole('button', { name: '지난 주보' }));
  await openTab('관리', menu);
  const groups = page.getByRole('navigation', { name: '관리 메뉴' }).locator('section');
  await expect(groups).toHaveCount(3);
  await spansFrame(groups.first(), groups.last(), menu);
  const tops = await groups.evaluateAll(cards => cards.map(card => card.getBoundingClientRect().top));
  expect(Math.max(...tops) - Math.min(...tops)).toBeLessThanOrEqual(2);
  const logout = page.getByRole('button', { name: '로그아웃' });
  await startsAtFrame(logout, menu);
  await startsAtFrame(logout.locator('svg'), menu);
});

test('학생 홈 HTML에 반 문서 ID와 같은 반 친구 이름이 없다', async ({ page }) => {
  const id = 'home-roster-scope-A52';
  const peer = '라온누리';
  await seed(async db => {
    await setDoc(doc(db, 'classes', id), { name: '솔빛반', order: 1, grade: 1 });
    await setDoc(doc(db, 'students', token), { classId: id }, { merge: true });
    await setDoc(doc(db, 'students', 'homeScreenPeer000001'), { name: peer, classId: id, active: true });
  });
  await page.goto(`#/s/${token}`);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('은물결');
  await expect(page.getByText(verse)).toBeVisible();
  await expect(page.getByRole('heading', { name: '이번 주 주보가 아직 없어요' })).toBeVisible();
  const html = await page.locator('html').innerHTML();
  expect(html).not.toContain(id);
  expect(html).not.toContain(peer);
});

test('다음 주 날짜가 그려진 순간부터 지난 출석과 주보 상태를 쓰지 않는다', async ({ page }) => {
  const next = addDays(nearestSunday(new Date()), 7);
  const nextHeading = formatMonthDay(toDateId(next)) + ' 주일';
  await seed(async db => {
    await setDoc(doc(db, 'invites', email), { name: '한이솔', role: 'teacher', classIds: ['classA'] });
    await setDoc(doc(db, 'classes/classA'), { name: '새싹반', order: 1, grade: 1 });
    await setDoc(doc(db, 'bulletins', sunday), { date: sunday, published: true, sermonTitle: '함께 짓는 집' });
    await setDoc(doc(db, 'students', token, 'attendance', sunday), { date: sunday, present: true });
  });
  await loginAsEmu(page, email, '한이솔');
  const previous = '1 / 전체 1명';
  const roll = page.getByRole('link', { name: '우리 반 출석', exact: true });
  const bulletin = page.getByRole('link', { name: '이번 주 주보', exact: true });
  await expect(roll).toContainText(previous);
  await expect(bulletin).toHaveAccessibleDescription('게시됨');
  await page.clock.setFixedTime(next);
  const firstUpdate = await page.evaluate(heading => new Promise<string>(resolve => {
    const overview = document.querySelector('main')!;
    const observer = new MutationObserver(() => {
      if (!overview.textContent?.includes(heading)) return;
      observer.disconnect();
      resolve(overview.innerText);
    });
    observer.observe(overview, { childList: true, characterData: true, subtree: true });
    document.dispatchEvent(new Event('visibilitychange'));
  }), nextHeading);
  expect(firstUpdate).not.toContain('게시됨');
  expect(firstUpdate).not.toContain(previous);
  await expect(bulletin).toHaveAccessibleDescription('아직 게시 전');
  await expect(roll).toHaveAccessibleDescription(/아직 출석 전/);
});

test('홈을 다시 열 때 기도 합계만 2분 재사용하고 기간이 지나면 새 기도를 센다', async ({ page }) => {
  await seed(async db => {
    await setDoc(doc(db, 'invites', email), { name: '한이솔', role: 'teacher', classIds: ['classA'] });
    await setDoc(doc(db, 'classes/classA'), { name: '새싹반', order: 1, grade: 1 });
  });
  await loginAsEmu(page, email, '한이솔');
  const prayer = page.getByRole('link', { name: '새 기도 제목', exact: true });
  const home = page.getByRole('tab', { name: '홈', exact: true });
  const bulletin = page.getByRole('tab', { name: '주보', exact: true });
  await expect(prayer).toHaveAccessibleDescription('새 기도 없음');
  await bulletin.click();
  await seed(db => setDoc(doc(db, 'classes/classA/prayers/new'), {
    createdAt: Timestamp.now(), text: '새 학기를 위해 기도해요', studentName: '은물결', authorUid: 'seed',
  }));
  await home.click();
  await expect(prayer).toHaveAccessibleDescription('새 기도 없음');
  await bulletin.click();
  await page.clock.setFixedTime(new Date(Date.now() + 121000));
  await home.click();
  await expect(prayer).toHaveAccessibleDescription('최근 7일 새 기도 1개');
});

test('두 홈에서 다가올 주일 인사와 실제 조회한 주일을 구별한다', async ({ page }) => {
  await seed(async db => {
    await setDoc(doc(db, 'invites', email), { name: '한이솔', role: 'teacher', classIds: [] });
    await setDoc(doc(db, 'bulletins/2026-12-06'), { date: '2026-12-06', published: true, sermonTitle: '함께 짓는 집' });
  });
  const monday = new Date(2026, 11, 7, 12);
  const saturday = new Date(2026, 11, 12, 12);
  const checkGreeting = () => expect(page.getByText('다음 주일은 12월 13일이에요.', { exact: true })).toBeVisible();
  for (const role of ['학생', '선생님']) {
    await page.clock.setFixedTime(monday);
    if (role === '학생') await page.goto(`#/s/${token}`);
    else await loginAsEmu(page, email, '한이솔');
    await checkGreeting();
    await expect(page.getByText('지난 주일 12월 6일', { exact: true })).toBeVisible();
    if (role === '학생') await expect(page.getByRole('heading', { name: '함께 짓는 집' })).toBeVisible();
    await page.clock.setFixedTime(saturday);
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await checkGreeting();
    await expect(page.getByText(/다가오는 주일 12월 13일/)).toBeVisible();
    if (role === '학생') await expect(page.getByRole('heading', { name: '함께 짓는 집' })).toHaveCount(0);
  }
});

test('손끝이 흔들린 탭은 주보를 열고 의도적으로 짧게 밀면 제자리로 돌아온다', async ({ page }) => {
  await seed(db => setDoc(doc(db, 'bulletins', sunday), { date: sunday, published: true, sermonTitle: '함께 짓는 집' }));
  await page.goto(`#/s/${token}`);
  const paper = page.getByRole('link', { name: '이번 주 주보 보기' });
  const dialog = page.getByRole('dialog', { name: '주보 읽기' });
  await expect(paper).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const box = (await paper.boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  const touch = await page.context().newCDPSession(page);
  async function move(dx: number) {
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x - dx, y }] });
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }
  const clip = () => paper.locator('[style*="clip-path"]').first().evaluate(el => getComputedStyle(el).clipPath);
  const resting = await clip();
  await move(32);
  await expect.poll(clip).toEqual(resting);
  await expect(dialog).toHaveCount(0);
  await move(8);
  await touch.detach();
  await expect(dialog).toBeVisible();
});

test('360px 첫 화면에서 주보가 가리지 않고 짧은 접기는 되돌아오며 밀기와 Enter로 열린다', async ({ page }) => {
  await seed(db => setDoc(doc(db, 'bulletins', sunday), { date: sunday, published: true, sermonTitle: '함께 짓는 집' }));
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto(`#/s/${token}`);
  const paper = page.getByRole('link', { name: '이번 주 주보 보기' });
  const dialog = page.getByRole('dialog', { name: '주보 읽기' });
  await expect(paper).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const box = (await paper.boundingBox())!;
  const heading = (await page.getByRole('heading', { name: motto.title }).boundingBox())!;
  const subtitle = (await page.getByText(motto.subtitle).boundingBox())!;
  const quote = (await page.getByRole('blockquote').boundingBox())!;
  expect(heading.y + heading.height).toBeLessThan(box.y);
  expect(subtitle.y + subtitle.height).toBeLessThan(box.y);
  expect(box.y + box.height).toBeLessThan(quote.y);
  expect(box.y + box.height).toBeLessThan((await page.getByRole('tablist').boundingBox())!.y);
  const x = box.x + box.width - 36;
  const y = box.y + box.height - 40;
  const fold = () => paper.locator('[style*="clip-path"]').first().evaluate(el => getComputedStyle(el).clipPath);
  const resting = await fold();
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 30, y, { steps: 4 });
  expect(await fold()).not.toEqual(resting);
  await page.mouse.up();
  await expect.poll(fold).toEqual(resting);
  await expect(dialog).toHaveCount(0);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 150, y, { steps: 6 });
  await page.mouse.up();
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(paper).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(dialog).toBeVisible();
});

test('다른 탭을 고르면 맨 위에서 시작하고 탭 초점과 뒤로 가기 위치는 유지한다', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await seed(async db => {
    await setDoc(doc(db, 'bulletins', sunday), { date: sunday, published: true, sermonTitle: '함께 걷기' });
    await setDoc(doc(db, 'students', token), { streak: 8, lastPresent: sunday }, { merge: true });
    await setDoc(doc(db, 'invites', email), { name: '관리자', role: 'admin', classIds: [] });
  });
  const y = () => page.evaluate(() => scrollY);
  await page.goto(`#/s/${token}`);
  await expect(page.getByRole('link', { name: '이번 주 주보 보기' })).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 180));
  expect(await y()).toBe(180);
  await page.getByRole('tab', { name: '홈' }).press('End');
  const me = page.getByRole('tab', { name: '나' });
  await expect(me).toHaveAttribute('aria-selected', 'true');
  await expect(me).toBeFocused();
  await expect.poll(y).toBe(0);
  await page.goBack();
  await expect(page.getByRole('tab', { name: '홈' })).toHaveAttribute('aria-selected', 'true');
  await expect.poll(y).toBe(180);
  await loginAsEmu(page, email, '관리자');
  await page.getByRole('tab', { name: '관리' }).click();
  await page.getByRole('button', { name: '로그아웃' }).scrollIntoViewIfNeeded();
  expect(await y()).toBeGreaterThan(0);
  await page.getByRole('tab', { name: '홈' }).click();
  await expect(page.getByRole('tab', { name: '홈' })).toHaveAttribute('aria-selected', 'true');
  await expect.poll(y).toBe(0);
});

for (const manual of [false, true]) {
  test(`뒤로 온 내용이 짧아도 ${manual ? '직접 스크롤한 뒤' : '1.5초 뒤'} 다시 끌려가지 않는다`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    await page.goto(`#/s/${token}`);
    await expect(page.getByRole('blockquote')).toBeVisible();
    // 긴 홈을 떠난 사이 내용이 짧아졌다가 나중에 다시 늘어나는 상황.
    const spacer = await page.addStyleTag({ content: 'body::after { content: ""; display: block; height: 3500px; }' });
    await page.evaluate(() => window.scrollTo(0, 2800));
    await page.getByRole('tab', { name: '나', exact: true }).click();
    await expect(page.getByRole('tab', { name: '나', exact: true })).toHaveAttribute('aria-selected', 'true');
    await spacer.evaluate(el => { el.parentNode?.removeChild(el); });
    await page.goBack();
    await expect(page.getByRole('blockquote')).toBeVisible();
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

test('세 반에 등록한 학생이 없으면 출석 요약에 빈 상자를 남기지 않는다', async ({ page }) => {
  await seed(async db => {
    await setDoc(doc(db, 'invites', email), { name: '관리자', role: 'admin', classIds: [] });
    for (let i = 1; i <= 3; i++) {
      await setDoc(doc(db, 'classes', 'empty' + i), { name: i + '반', order: i, grade: 1 });
    }
  });
  await loginAsEmu(page, email, '관리자');
  const attendance = page.getByRole('link', { name: '전체 출석' });
  await expect(attendance).toContainText('학생 없음');
  await expect(attendance.locator('div:empty')).toHaveCount(0);
  await expect(attendance).not.toContainText('출석 기록이 있어요');
});
