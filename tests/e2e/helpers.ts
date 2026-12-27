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

const FACE_KEYS = ['cover', 'worship', 'people', 'guide'];

/**
 * 넘기는 움직임이 끝나 그 면이 종이에 딱 맞을 때까지 기다린다. 움직이는 도중에 면 안의 것을 누르면
 * Playwright 가 그 요소를 화면에 들이려고 종이를 옆으로 밀어 다른 면으로 넘어가 버린다.
 */
export async function faceSettled(page: Page, face: string): Promise<void> {
  const sheet = page.locator('[data-bulletin]:visible');
  const target = sheet.locator(`[data-face="${face}"]`);
  await expect(target).not.toHaveAttribute('inert');
  await expect.poll(() => target.evaluate((el) =>
    Math.abs(el.getBoundingClientRect().left - el.parentElement!.getBoundingClientRect().left))).toBeLessThan(1);
}

/**
 * 주보는 네 면(cover·worship·people·guide)을 옆으로 넘겨 본다. 보려는 면, 또는 그 안의 구역
 * (order·word·news·servers·attendance·birthdays·roster·offerings·contacts·servants 등)이 든 면으로 넘긴 뒤
 * 그 면(구역)을 돌려준다. 다른 면의 내용은 넘기기 전에는 누를 수 없다(inert).
 */
export async function storyPage(page: Page, target: string) {
  const sheet = page.locator('[data-bulletin]:visible');
  await expect(sheet).toBeVisible();
  const key = target;
  const isFace = FACE_KEYS.includes(key);
  const part = isFace ? sheet.locator(`[data-face="${key}"]`) : sheet.locator(`[data-part="${key}"]`);
  await expect(part).toHaveCount(1);
  const face = isFace ? key : await part.evaluate((el) => el.closest<HTMLElement>('[data-face]')!.dataset.face!);
  const tabs = sheet.getByRole('navigation', { name: '주보 면' });
  // 미리보기(네 면을 아래로 이어 보이는 곳)에는 이름표가 없다
  if (await tabs.count()) {
    await tabs.getByRole('button').nth(FACE_KEYS.indexOf(face)).click();
    await faceSettled(page, face);
  }
  await expect(part).toBeVisible();
  await part.scrollIntoViewIfNeeded();
  return part;
}

/** 주보에는 닫을 것이 없다: 맨 위로 돌아간다. */
export async function closeStory(page: Page) {
  await page.evaluate(() => window.scrollTo(0, 0));
}
