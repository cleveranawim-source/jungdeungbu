// 관리 메뉴의 「학생 화면 보기」(docs/intent/view-as-student.md): 관리에서 올리거나 고친 것을 로그아웃하지 않고
// 학생들이 보는 화면에서 확인한다. 돌아올 때는 안내 맨 아래의 「관리자 로그인」: 로그인이 풀리지 않아 바로 들어온다.
// 학생 화면에는 아무것도 더하지 않는다. 아래 탭도 양쪽 다 그대로다(학생: 이번 주·소식·우리 반·안내·리조이스 / 로그인: 주보·출석·관리).
import { expect, test, type Page } from '@playwright/test';
import { ADMIN_SECTIONS } from '../../src/admin/sections';
import { closeVisitors, loginAsEmu, openVisitor } from './helpers';
import { clear, seedAdmin } from './seed';

const ADMIN = 'view-admin@example.com';

const studentTabs = (page: Page) => page.getByRole('tablist', { name: '메뉴', exact: true });
const adminTabs = (page: Page) => page.getByRole('tablist', { name: '관리자 메뉴' });
const menu = (page: Page) => page.getByRole('navigation', { name: '관리 메뉴' });
const see = (page: Page) => menu(page).getByRole('link', { name: /^학생 화면 보기/ });
const hash = (page: Page) => new URL(page.url()).hash;

test.afterEach(closeVisitors);
test.beforeEach(async () => {
  await clear();
  await seedAdmin(ADMIN);
});

test('관리 메뉴의 「학생 화면 보기」로 학생 화면에 들어가고, 안내 맨 아래 「관리자 로그인」으로 다시 로그인 없이 돌아온다', async ({ page }) => {
  await loginAsEmu(page, ADMIN, '관리자');
  await page.getByRole('tab', { name: '관리' }).click();
  // 메뉴 맨 위에 있다: 화면을 내리지 않고 닿는다
  await expect(see(page)).toBeInViewport({ ratio: 1 });
  await expect(menu(page).getByRole('link').first()).toHaveAccessibleName(/^학생 화면 보기/);
  await see(page).click();

  // 학생들이 보는 화면 그대로: 이번 주부터, 아래 탭은 학생 것 다섯
  expect(hash(page)).toBe('#/');
  await expect(studentTabs(page).getByRole('tab')).toHaveText(['이번 주', '소식', '우리 반', '안내', '리조이스']);
  await expect(studentTabs(page).getByRole('tab', { name: '이번 주' })).toHaveAttribute('aria-selected', 'true');
  await expect(adminTabs(page)).toHaveCount(0);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);

  // 둘러본 뒤 안내 맨 아래의 「관리자 로그인」: 로그인 화면을 거치지 않고 주보·출석·관리가 보인다
  await studentTabs(page).getByRole('tab', { name: '리조이스' }).click();
  await studentTabs(page).getByRole('tab', { name: '안내' }).click();
  await page.getByRole('link', { name: '관리자 로그인' }).click();
  await expect(adminTabs(page).getByRole('tab')).toHaveText(['주보', '출석', '관리']);
  await expect(page.getByRole('button', { name: '에뮬레이터 로그인' })).toHaveCount(0);
  await page.getByRole('tab', { name: '관리' }).click();
  await expect(see(page)).toBeVisible();
});

test('학생 화면과 관리 안쪽 화면에는 아무것도 더하지 않았다', async ({ page, browser }) => {
  // 로그인하지 않은 사람
  const visitor = await openVisitor(browser);
  await expect(studentTabs(visitor.page).getByRole('tab')).toHaveCount(5);
  await expect(visitor.page.getByRole('link', { name: /관리로 돌아가기|학생 화면/ })).toHaveCount(0);

  // 관리자: 학생 화면에 떠 있는 돌아가는 길도, 탭도 더 없다
  await loginAsEmu(page, ADMIN, '관리자');
  for (const href of ['#/', '#/news', '#/class', '#/guide', '#/rejoice']) {
    await page.goto(href);
    await expect(studentTabs(page).getByRole('tab'), href).toHaveCount(5);
    await expect(page.getByRole('link', { name: '관리로 돌아가기' }), href).toHaveCount(0);
  }
  // 관리 안쪽 화면의 머리에도 없다(길은 관리 메뉴의 한 줄뿐이다)
  for (const x of ADMIN_SECTIONS) {
    await page.goto(`#/t/admin/${x.key}`);
    await expect(page.getByRole('heading', { level: 1, name: x.label }), x.key).toBeVisible();
    await expect(page.locator('a', { hasText: '학생 화면' }), x.key).toHaveCount(0);
  }
});

test('학생 화면에서 브라우저 「뒤로」로 오면 관리 메뉴의 그 줄로 초점이 돌아온다', async ({ page }) => {
  await loginAsEmu(page, ADMIN, '관리자');
  await page.goto('#/t/admin');
  await see(page).click();
  await expect(studentTabs(page)).toBeVisible();
  await page.goBack();
  await expect(menu(page)).toBeVisible();
  // 로그인을 확인하는 동안 잠깐 뜨는 화면의 「주보 보기」(같은 주소)가 아니라, 눌렀던 그 줄이다
  await expect(see(page)).toBeFocused();
});

test('「관리로 돌아가기」가 있던 동안 기기에 적어 둔 표시는 화면이 열릴 때 지운다', async ({ page }) => {
  await page.goto('#/');
  await page.evaluate(() => {
    localStorage.setItem('jdb:adminUid', 'someone');
    sessionStorage.setItem('jdb:adminPlace', 'rejoice');
  });
  await page.reload();
  await expect(studentTabs(page)).toBeVisible();
  await expect.poll(() => page.evaluate(() => [localStorage.getItem('jdb:adminUid'), sessionStorage.getItem('jdb:adminPlace')]))
    .toEqual([null, null]);
});

test('320px 좁은 화면에서도 「학생 화면 보기」 줄이 넘치지 않는다', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await loginAsEmu(page, ADMIN, '관리자');
  await page.goto('#/t/admin');
  await expect(see(page)).toBeInViewport({ ratio: 1 });
  const box = await see(page).boundingBox();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(320);
  expect(box!.height).toBeGreaterThanOrEqual(44);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});
