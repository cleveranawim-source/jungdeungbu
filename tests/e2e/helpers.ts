import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';

/**
 * `#/t` 의 에뮬레이터 로그인 폼으로 로그인한다. 기본은 관리자 탭 바가 보일 때까지 기다린다
 * (초대 없는 계정·권한 없는 계정처럼 탭 바가 없는 화면을 볼 때는 `expectTabBar: false`).
 */
export async function loginAsEmu(
  page: Page,
  email: string,
  name: string,
  { expectTabBar = true }: { expectTabBar?: boolean } = {},
): Promise<void> {
  await page.goto('#/t');
  await page.getByLabel('이메일').fill(email);
  await page.getByLabel('이름').fill(name);
  await page.getByRole('button', { name: '에뮬레이터 로그인' }).click();
  if (expectTabBar) await expect(page.getByRole('tablist', { name: '관리자 메뉴' })).toBeVisible();
}

/**
 * 토스트 문구. 보이는 토스트와 화면 읽기용 알림 영역(status/alert)에 같은 글이 들어가므로
 * 화면 읽기에 읽히는 쪽(역할이 있는 영역)으로 확인한다.
 */
export async function expectToast(page: Page, message: string, kind: 'info' | 'error' = 'info'): Promise<void> {
  await expect(page.getByRole(kind === 'info' ? 'status' : 'alert').filter({ hasText: message })).toHaveCount(1);
}

// ---------- 로그인하지 않은 기기 ----------

const visitorContexts: BrowserContext[] = [];

/**
 * 누구나 보는 화면을 **새 브라우저 컨텍스트**(로그인한 적 없는 다른 기기)에서 연다. 같은 컨텍스트의 새 탭은
 * Firebase Auth 의 IndexedDB 를 함께 써서 관리자 로그인이 그대로 붙으므로, 로그인 없는 사람의 경험은 이걸로 본다.
 * 시험이 끝나면 `test.afterEach(closeVisitors)` 로 닫는다.
 */
export async function openVisitor(browser: Browser, href = '#/'): Promise<{ page: Page; context: BrowserContext }> {
  const context = await browser.newContext({
    baseURL: test.info().project.use.baseURL,
    viewport: { width: 390, height: 844 },
  });
  visitorContexts.push(context);
  const page = await context.newPage();
  await page.goto(href);
  return { page, context };
}

/** openVisitor 로 연 컨텍스트를 모두 닫는다(afterEach 에서). */
export async function closeVisitors(): Promise<void> {
  await Promise.all(visitorContexts.splice(0).map((c) => c.close()));
}

/** 「출석」의 접어 둔 학생 목록을 편다(이미 펴져 있으면 그대로). */
export async function openRoster(page: Page): Promise<void> {
  const toggle = page.getByRole('button', { name: /학생 자세히/ });
  await expect(toggle).toBeVisible();
  if (await toggle.getAttribute('aria-expanded') !== 'true') await toggle.click();
}

/** 누구나 보는 화면에서 주보의 구역이 놓인 탭. 관리자 화면과 지난 주보는 모든 구역을 한 장에 이어 보인다. */
const PART_TAB: Record<string, string> = {
  when: '이번 주', word: '이번 주', order: '이번 주', opening: '이번 주', 'news-preview': '이번 주', servers: '이번 주',
  news: '소식', birthdays: '소식', newfriends: '소식',
  attendance: '우리 반', roster: '우리 반', counts: '우리 반', offerings: '우리 반', servants: '우리 반', teams: '우리 반',
  motto: '안내', place: '안내', etiquette: '안내', selfcheck: '안내', contacts: '안내',
  rejoice: '리조이스', 'rejoice-past': '리조이스',
};

/** 누구나 보는 화면의 탭으로 간다(이번 주·소식·우리 반·안내·리조이스). */
export async function openTab(page: Page, name: string): Promise<void> {
  const tab = page.getByRole('tablist', { name: '메뉴', exact: true }).getByRole('tab', { name, exact: true });
  await tab.click();
  await expect(tab).toHaveAttribute('aria-selected', 'true');
}

/**
 * 주보의 구역(order·word·news·servers·attendance·birthdays·roster·offerings·contacts·servants 등)을 돌려준다.
 * 누구나 보는 화면에서는 그 구역이 놓인 탭으로 먼저 간다. 관리자 화면·미리보기·지난 주보처럼
 * 모든 구역이 한 장에 이어진 곳에서는 그대로 찾는다.
 */
export async function storyPage(page: Page, target: string) {
  const part = page.locator(`[data-part="${target}"]:visible`);
  await expect(page.getByRole('tablist').first()).toBeVisible();
  const tabs = page.getByRole('tablist', { name: '메뉴', exact: true });
  const name = PART_TAB[target];
  if (name && await tabs.count() && !(await part.count())) {
    const tab = tabs.getByRole('tab', { name, exact: true });
    if (await tab.getAttribute('aria-selected') !== 'true') await tab.click();
  }
  await expect(part).toBeVisible();
  await part.scrollIntoViewIfNeeded();
  return part;
}

/** 주보에는 닫을 것이 없다: 맨 위로 돌아간다. */
export async function closeStory(page: Page) {
  await page.evaluate(() => window.scrollTo(0, 0));
}
