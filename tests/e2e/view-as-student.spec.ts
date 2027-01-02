// 관리에서 「학생 화면에서 보기」(docs/intent/view-as-student.md): 관리에서 올리거나 고친 것을 로그아웃하지 않고
// 학생들이 보는 탭에서 바로 확인하고, 「관리로 돌아가기」로 방금 있던 관리 화면에 한 번에 돌아온다.
// 아래 탭은 양쪽 다 그대로다(학생: 이번 주·소식·우리 반·안내·리조이스 / 로그인: 주보·출석·관리).
import { expect, test, type Page } from '@playwright/test';
import { doc, setDoc } from 'firebase/firestore';
import { ADMIN_SECTIONS } from '../../src/admin/sections';
import { closeVisitors, loginAsEmu, openTab, openVisitor } from './helpers';
import { clear, seed, seedAdmin } from './seed';

const ADMIN = 'view-admin@example.com';
const OLD_TEACHER = 'view-teacher@example.com';

const studentTabs = (page: Page) => page.getByRole('tablist', { name: '메뉴', exact: true });
const adminTabs = (page: Page) => page.getByRole('tablist', { name: '관리자 메뉴' });
/** 관리 화면 머리의 길(접힌 머리줄의 것은 읽기에서 숨겨져 있어 잡히지 않는다) */
const see = (page: Page) => page.getByRole('link', { name: '학생 화면에서 보기' });
const goBack = (page: Page) => page.getByRole('link', { name: '관리로 돌아가기' });
const hash = (page: Page) => new URL(page.url()).hash;

test.afterEach(closeVisitors);
test.beforeEach(async () => {
  await clear();
  await seedAdmin(ADMIN);
});

test('리조이스를 올린 자리에서 학생 화면으로 건너갔다가, 한 번에 그 관리 화면으로 돌아온다', async ({ page }) => {
  await loginAsEmu(page, ADMIN, '관리자');
  await page.getByRole('tab', { name: '관리' }).click();
  await page.getByRole('link', { name: /^리조이스/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: '리조이스' })).toBeVisible();

  // 머리의 제목 옆에 있다: 화면을 내리지 않고 닿는다
  await expect(see(page)).toBeInViewport({ ratio: 1 });
  await see(page).click();

  // 학생들이 보는 리조이스 탭 그대로: 아래 탭은 학생 것 다섯
  await expect(page.getByRole('heading', { level: 1, name: '리조이스' })).toBeVisible();
  expect(hash(page)).toBe('#/rejoice');
  await expect(studentTabs(page).getByRole('tab')).toHaveText(['이번 주', '소식', '우리 반', '안내', '리조이스']);
  await expect(studentTabs(page).getByRole('tab', { name: '리조이스' })).toHaveAttribute('aria-selected', 'true');
  await expect(adminTabs(page)).toHaveCount(0);
  await expect(goBack(page)).toBeInViewport({ ratio: 1 });
  // 기도 제목 단추와 겹치지 않는다
  const a = await goBack(page).boundingBox();
  const b = await page.getByRole('button', { name: '기도 제목' }).boundingBox();
  expect(a!.x + a!.width).toBeLessThan(b!.x);

  // 다른 탭을 둘러본 뒤에도 돌아갈 곳은 방금 있던 관리 화면이다. 로그인은 풀리지 않는다
  await openTab(page, '소식');
  await goBack(page).click();
  await expect(page.getByRole('heading', { level: 1, name: '리조이스' })).toBeVisible();
  expect(hash(page)).toBe('#/t/admin/rejoice');
  await expect(adminTabs(page).getByRole('tab')).toHaveText(['주보', '출석', '관리']);
  await expect(page.getByRole('group', { name: '찬양을 부를 주일' })).toBeVisible();
});

test('짝이 있는 관리 화면은 그 내용이 실리는 학생 탭으로 가고, 짝이 없는 화면에는 길이 없다', async ({ page }) => {
  await loginAsEmu(page, ADMIN, '관리자');
  const pairs: Record<string, string> = {
    bulletin: '이번 주', sermon: '이번 주', announcements: '소식', info: '안내',
    roster: '우리 반', classes: '우리 반', offerings: '우리 반', rejoice: '리조이스',
  };
  for (const section of ADMIN_SECTIONS) {
    await page.goto(`#/t/admin/${section.key}`);
    await expect(page.getByRole('heading', { level: 1, name: section.label })).toBeVisible();
    const tab = pairs[section.key];
    if (!tab) {
      await expect(see(page), section.label).toHaveCount(0);
      continue;
    }
    await see(page).click();
    await expect(studentTabs(page).getByRole('tab', { name: tab, exact: true }), section.label).toHaveAttribute('aria-selected', 'true');
    // 돌아오면 같은 관리 화면
    await goBack(page).click();
    await expect(page.getByRole('heading', { level: 1, name: section.label })).toBeVisible();
    expect(hash(page), section.label).toBe(`#/t/admin/${section.key}`);
  }
  // 관리 메뉴와 주보·출석 탭에는 없다
  for (const href of ['#/t/admin', '#/t', '#/t/class']) {
    await page.goto(href);
    await expect(adminTabs(page)).toBeVisible();
    await expect(see(page), href).toHaveCount(0);
  }
});

test('읽어 내려가 머리가 접힌 뒤에도 위 줄의 「학생 화면」으로 건너간다', async ({ page }) => {
  await loginAsEmu(page, ADMIN, '관리자');
  await page.goto('#/t/admin/bulletin');
  await expect(page.getByRole('heading', { level: 1, name: '주보 작성' })).toBeVisible();
  // 편집 칸이 그려져 화면이 길어진 뒤에 내린다(자료를 기다리는 동안에는 내릴 곳이 없다)
  await expect(page.getByLabel('성경 본문')).toBeVisible();
  await page.mouse.wheel(0, 900);
  const short = page.locator('[data-compact] a', { hasText: '학생 화면' });
  await expect(short).toBeInViewport({ ratio: 1 });
  // 돌아가는 길·화면 이름·화면 단추와 한 줄에 겹치지 않고 들어간다
  const bar = await page.locator('[data-compact]').boundingBox();
  const box = await short.boundingBox();
  expect(box!.x).toBeGreaterThan(bar!.x);
  expect(box!.x + box!.width).toBeLessThan(bar!.x + bar!.width - 40);
  await short.click();
  await expect(studentTabs(page).getByRole('tab', { name: '이번 주' })).toHaveAttribute('aria-selected', 'true');
  expect(hash(page)).toBe('#/');
  // 새 화면은 맨 위에서 시작한다
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await goBack(page).click();
  expect(hash(page)).toBe('#/t/admin/bulletin');
});

test('저장 안 한 내용이 있으면 건너가기 전에 묻는다', async ({ page }) => {
  await loginAsEmu(page, ADMIN, '관리자');
  await page.goto('#/t/admin/rejoice');
  await page.getByLabel('1번 곡 제목').fill('아직 저장하지 않은 곡');
  await see(page).click();
  const ask = page.getByRole('group', { name: '저장하지 않은 내용' });
  await expect(ask).toBeVisible();
  expect(hash(page)).toBe('#/t/admin/rejoice');
  await ask.getByRole('button', { name: '계속 쓰기' }).click();
  await expect(page.getByLabel('1번 곡 제목')).toHaveValue('아직 저장하지 않은 곡');

  await see(page).click();
  await page.getByRole('group', { name: '저장하지 않은 내용' }).getByRole('button', { name: '저장하지 않고 이동' }).click();
  await expect(studentTabs(page).getByRole('tab', { name: '리조이스' })).toHaveAttribute('aria-selected', 'true');
});

test('「관리로 돌아가기」는 관리자로 로그인한 사람에게만 보인다', async ({ page, browser }) => {
  // 로그인하지 않은 사람(다른 기기)
  const visitor = await openVisitor(browser);
  await expect(studentTabs(visitor.page)).toBeVisible();
  await expect(goBack(visitor.page)).toHaveCount(0);

  // 예전 반 선생님 계정으로 로그인해 둔 사람: 권한이 없으니 길도 없다
  await seed(async (db) => {
    await setDoc(doc(db, 'invites', OLD_TEACHER), { name: '김선생', role: 'teacher', classIds: ['classA'] });
    await setDoc(doc(db, 'classes', 'classA'), { name: '1반', grade: 1, order: 1 });
  });
  const teacher = await openVisitor(browser, '#/t');
  await loginAsEmu(teacher.page, OLD_TEACHER, '김선생', { expectTabBar: false });
  await expect(teacher.page.getByRole('heading', { name: '이제 로그인하지 않아도 돼요' })).toBeVisible();
  await teacher.page.goto('#/');
  await expect(studentTabs(teacher.page)).toBeVisible();
  await expect(goBack(teacher.page)).toHaveCount(0);

  // 관리자: 주소로 바로 학생 화면을 열어도(건너온 적이 없어도) 보이고, 그때는 관리 메뉴로 간다
  await loginAsEmu(page, ADMIN, '관리자');
  await page.goto('#/news');
  await expect(goBack(page)).toBeVisible();
  await expect(goBack(page)).toHaveAttribute('href', '#/t/admin');
  // 안쪽 화면(지난 주보 목록)에서도 떠 있다
  await page.goto('#/guide/archive');
  await expect(goBack(page)).toBeVisible();
  await goBack(page).click();
  await expect(page.getByRole('navigation', { name: '관리 메뉴' })).toBeVisible();

  // 관리 화면에 있다가 주소로 학생 화면을 열면 그 관리 화면으로, 관리 메뉴로 옮긴 뒤에는 관리 메뉴로 돌아간다
  await page.goto('#/t/admin/songs');
  await expect(page.getByRole('heading', { level: 1, name: '곡 보관함' })).toBeVisible();
  await page.goto('#/news');
  await expect(goBack(page)).toHaveAttribute('href', '#/t/admin/songs');
  await goBack(page).click();
  await expect(page.getByRole('heading', { level: 1, name: '곡 보관함' })).toBeVisible();
  await page.goto('#/t/admin');
  await expect(page.getByRole('navigation', { name: '관리 메뉴' })).toBeVisible();
  await page.goto('#/news');
  await expect(goBack(page)).toHaveAttribute('href', '#/t/admin');
  await goBack(page).click();
  await expect(page.getByRole('navigation', { name: '관리 메뉴' })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('jdb:adminUid'))).toBeTruthy();

  // 로그아웃하면 이 기기에서 사라진다: 길도, 기기에 적어 둔 표시도
  await Promise.all([page.waitForEvent('load'), page.getByRole('button', { name: '로그아웃' }).click()]);
  await page.goto('#/');
  await expect(studentTabs(page)).toBeVisible();
  await expect(goBack(page)).toHaveCount(0);
  expect(await page.evaluate(() => [localStorage.getItem('jdb:adminUid'), sessionStorage.getItem('jdb:adminPlace')])).toEqual([null, null]);
});

test('로그아웃 단추를 거치지 않고 로그인이 풀려도 기기에 표시가 남지 않는다', async ({ page }) => {
  await loginAsEmu(page, ADMIN, '관리자');
  await page.goto('#/t/admin/rejoice');
  await expect(see(page)).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('jdb:adminUid'))).toBeTruthy();
  // 로그인 정보만 사라진 경우(계정이 꺼지거나 만료): 브라우저에 남은 로그인 기록을 지우고 다시 연다
  await page.evaluate(() => new Promise<void>((done, fail) => {
    const open = indexedDB.open('firebaseLocalStorageDb');
    open.onerror = () => fail(open.error);
    open.onsuccess = () => {
      const tx = open.result.transaction('firebaseLocalStorage', 'readwrite');
      tx.objectStore('firebaseLocalStorage').clear();
      tx.oncomplete = () => { open.result.close(); done(); };
      tx.onerror = () => fail(tx.error);
    };
  }));
  await page.goto('#/');
  await page.reload();
  await expect(studentTabs(page)).toBeVisible();
  await expect(goBack(page)).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => localStorage.getItem('jdb:adminUid'))).toBeNull();
});

test('주보 작성에서 건너갔다가 브라우저 「뒤로」로 오면 초점이 「학생 화면에서 보기」로 돌아온다', async ({ page }) => {
  await loginAsEmu(page, ADMIN, '관리자');
  await page.goto('#/t/admin/bulletin');
  await expect(page.getByLabel('성경 본문')).toBeVisible();
  await see(page).click();
  await expect(studentTabs(page)).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('heading', { level: 1, name: '주보 작성' })).toBeVisible();
  // 로그인을 확인하는 동안 잠깐 뜨는 화면의 「주보 보기」(같은 주소)가 아니라, 눌렀던 그 링크다
  await expect(see(page)).toBeFocused();
});

test('320px 좁은 화면에서도 돌아가는 길과 기도 제목 단추가 겹치지 않는다', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await loginAsEmu(page, ADMIN, '관리자');
  await page.goto('#/t/admin/info');
  // 좁으면 제목 아래 줄로 내려가도 화면 안에 다 들어온다
  await expect(see(page)).toBeInViewport({ ratio: 1 });
  await see(page).click();
  await expect(goBack(page)).toBeInViewport({ ratio: 1 });
  const a = await goBack(page).boundingBox();
  const b = await page.getByRole('button', { name: '기도 제목' }).boundingBox();
  expect(a!.x + a!.width).toBeLessThan(b!.x);
  // 보이는 알약은 38px 이고, 누르는 자리는 위아래로 넓혀 44px 을 넘긴다
  expect(a!.height).toBeGreaterThanOrEqual(38);
  const hit = (dy: number) => page.evaluate(([x, y]) => !!document.elementFromPoint(x, y)?.closest('a[aria-label="관리로 돌아가기"]'),
    [a!.x + a!.width / 2, a!.y + a!.height / 2 + dy] as const);
  expect(await hit(-21.5)).toBe(true);
  expect(await hit(21.5)).toBe(true);
});
