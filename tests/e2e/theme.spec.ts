import { expect, test, type Page } from '@playwright/test';
import { doc, setDoc } from 'firebase/firestore';
import { nearestSunday, toDateId } from '../../src/lib/dates';
import { loginAsEmu, storyPage } from './helpers';
import { clear, seed, seedAdmin } from './seed';

const token = 'themeTestStudent000001';
const darken = '어두운 화면으로 바꾸기. 지금은 밝은 화면이에요.';
const lighten = '밝은 화면으로 바꾸기. 지금은 어두운 화면이에요.';
const toggle = (page: Page) => page.getByRole('button', { name: /화면으로 바꾸기/ });

async function expectAnnouncement(page: Page, message: string) {
  const status = page.getByRole('status').filter({ hasText: message });
  await expect(status).toHaveText(message);
  await expect(status).toHaveClass(/\bsr-only\b/);
  // 토스트가 저절로 사라질 때까지 재시도하지 않고 전환 직후에 확인한다.
  expect(await page.getByRole('button', { name: '알림 닫기' }).count()).toBe(0);
  expect(await page.getByText(message, { exact: true }).count()).toBe(1);
}

async function expectTheme(page: Page, theme: 'light' | 'dark') {
  await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
  await expect(page.locator('html')).toHaveCSS('color-scheme', theme);
  await expect(page.locator('meta[name=color-scheme]')).toHaveAttribute('content', theme);
  // 주소창 색은 머리 그림 면의 색: 그림이 밝아서 밤에도 그대로다
  await expect(page.locator('meta[name=theme-color]')).toHaveAttribute('content', '#E3EEFF');
  await expect(toggle(page)).toHaveAccessibleName(theme === 'dark' ? lighten : darken);
  await expect(toggle(page)).toHaveAccessibleDescription('');
}

async function expectOneButton(page: Page) {
  const button = toggle(page);
  await expect(button).toHaveCount(1);
  await expect(button).toBeInViewport({ ratio: 1 });
  await expect(button).toHaveCSS('width', '44px');
  await expect(button).toHaveCSS('height', '44px');
  await expect(button.locator('svg')).toHaveCSS('width', '22px');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
}

test('기기가 어두워도 밝게 시작하고 키보드로 고른 화면을 새로고침 뒤에도 기억해요', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
  await page.goto('#/');
  await expectOneButton(page);
  await expectTheme(page, 'light');
  await page.keyboard.press('Tab');
  await expect(toggle(page)).toBeFocused();
  await page.keyboard.press('Enter');
  await expectTheme(page, 'dark');
  await expect(toggle(page)).toBeFocused();
  await expectAnnouncement(page, '어두운 화면으로 바뀌었어요');
  expect(await toggle(page).evaluate(el => el.getAnimations({ subtree: true }).length)).toBe(0);
  expect(await page.evaluate(() => localStorage.getItem('jd-theme'))).toBe('dark');
  await page.emulateMedia({ colorScheme: 'light' });
  await page.reload();
  await expectTheme(page, 'dark');
  await toggle(page).press('Space');
  await expectTheme(page, 'light');
  await expectAnnouncement(page, '밝은 화면으로 바뀌었어요');
  await page.reload();
  await expectTheme(page, 'light');
});

test('넓은 화면에서도 화면 버튼은 종이 기둥의 머리 안 오른쪽 위에 있어요', async ({ page }) => {
  await page.goto('#/');
  for (const width of [720, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    await expectOneButton(page);
    const mast = (await page.locator('[data-mast]').boundingBox())!;
    const button = (await toggle(page).boundingBox())!;
    expect(button.x, `${width}px`).toBeGreaterThan(mast.x + mast.width / 2);
    expect(button.x + button.width, `${width}px`).toBeLessThanOrEqual(mast.x + mast.width);
    expect(button.y + button.height, `${width}px`).toBeLessThanOrEqual(mast.y + 80);
  }
});

test('화면 폭이 바뀌어도 초점은 화면 버튼에 남아요', async ({ page }) => {
  await clear();
  await seedAdmin('theme-resize@example.com');
  await page.setViewportSize({ width: 860, height: 844 });
  await loginAsEmu(page, 'theme-resize@example.com', '관리자');
  for (const name of ['주보', '관리']) {
    await page.getByRole('tab', { name, exact: true }).click();
    const button = page.locator('[data-mast]').getByRole('button', { name: darken });
    await button.focus();
    await expect(button).toBeFocused();
    for (const width of [1000, 390, 860]) {
      await page.setViewportSize({ width, height: 844 });
      await expect(button).toBeFocused();
      await expectOneButton(page);
    }
  }
});

test('저장소 접근이 막혀도 같은 탭에서 화면을 오가며 바꿀 수 있어요', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('저장소 차단', 'SecurityError'); } });
  });
  await page.goto('#/');
  await expectTheme(page, 'light');
  await toggle(page).click();
  await expectTheme(page, 'dark');
  await page.goto('#/t');
  await expect(page.getByRole('heading', { name: '관리자 로그인' })).toBeVisible();
  await expectTheme(page, 'dark');
  await toggle(page).click();
  await expectTheme(page, 'light');
  await expectAnnouncement(page, '밝은 화면으로 바뀌었어요');
});

test('390×844 첫 화면에서 화면을 바꾸면 종이도 함께 바뀌고 바로 이어 누를 수 있어요', async ({ page }) => {
  await clear();
  const sunday = toDateId(nearestSunday(new Date()));
  await seed(async db => {
    await setDoc(doc(db, 'settings/info'), {
      motto: { title: '함께 지어져 가는 우리', subtitle: '하나님이 우리를 한 집으로 지어 가세요.' },
    });
    await setDoc(doc(db, 'students', token), {
      name: '서가온', active: true, classId: 'themeSample', streak: 8, lastPresent: sunday, birthday: null,
    });
    await setDoc(doc(db, 'bulletins', sunday), { date: sunday, published: true, sermonTitle: '함께 지어 가는 우리' });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('#/');
  // 종이 한 장(머리 아래 본문이 놓이는 면)
  const sheet = page.locator('[data-view]').locator('..');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('함께 지어져 가는 우리');
  await expect(page.getByRole('main')).toContainText('함께 지어 가는 우리');
  await page.evaluate(() => document.fonts.ready);
  const paper = () => sheet.evaluate(el => getComputedStyle(el).backgroundColor);
  const light = await paper();
  await toggle(page).click();
  await expectTheme(page, 'dark');
  await expect.poll(paper).not.toBe(light);
  // 자동 스크롤이나 재시도 없이 지금 보이는 탭 한가운데를 누른다.
  const news = page.getByRole('tab', { name: '소식' });
  const box = await news.boundingBox();
  await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2);
  await expect(page).toHaveURL('#/news');
});

test('누구나 보는 다섯 탭과 말씀 화면에 버튼이 하나씩 있고 주보를 읽다 바꿔도 읽던 자리가 유지돼요', async ({ page }) => {
  await clear();
  const sunday = toDateId(nearestSunday(new Date()));
  await seed(async db => {
    await setDoc(doc(db, 'students', token), {
      name: '서가온', active: true, classId: 'themeSample', streak: 0, lastPresent: null, birthday: null,
    });
    await setDoc(doc(db, 'bulletins', sunday), {
      date: sunday, published: true, sermonTitle: '함께 지어 가는 우리',
      order: Array.from({ length: 12 }, () => ({ type: '찬송', title: '다 함께 일어서서 마음을 모아 부르는 찬송', detail: '다함께' })),
      nextServers: [{ role: '인도', name: '담당 선생님' }],
    });
  });
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto('#/');
  await expect(page.getByRole('tab')).toHaveText(['이번 주', '소식', '우리 반', '안내', '리조이스']);
  for (const name of ['소식', '우리 반', '안내', '리조이스', '이번 주']) {
    await page.getByRole('tab', { name, exact: true }).click();
    await expect(page.getByRole('tab', { name, exact: true })).toHaveAttribute('aria-selected', 'true');
    await expectOneButton(page);
  }
  await page.goto('#/sermon');
  await expectOneButton(page);
  await page.goto('#/');
  await storyPage(page, 'order');
  await expect(page.getByRole('dialog')).toBeHidden();
  // 읽어 내려가 머리가 접혀도 화면 읽기와 키보드에는 버튼이 하나(머리의 것)뿐이다. 접힌 머리줄의 것은 눈과 손가락 전용이다
  await expect(toggle(page)).toHaveCount(1);
  await page.evaluate(() => document.fonts.ready);
  // 키보드로 바꾼 뒤에도 내용과 길이가 그대로다
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  await toggle(page).focus();
  await page.keyboard.press('Enter');
  await expectTheme(page, 'dark');
  await expectAnnouncement(page, '어두운 화면으로 바뀌었어요');
  await expect(toggle(page)).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(height);
  const last = page.getByRole('table', { name: '예배 순서' }).getByRole('row').last();
  await last.scrollIntoViewIfNeeded();
  expect(await last.evaluate(row => {
    const box = row.getBoundingClientRect();
    return row.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2));
  })).toBe(true);

  // 접힌 머리줄의 단추는 손가락으로 눌리지만, 화면 읽기에서 숨긴 그 줄 안으로 초점이 들어가지는 않는다
  const folded = page.locator('[data-compact]');
  await expect(folded).toBeVisible();
  await folded.locator('button').click();
  await expectTheme(page, 'light');
  expect(await page.evaluate(() => document.activeElement?.closest('[data-compact]') === null)).toBe(true);
});

test('관리자 화면과 관리 메뉴, 넓은 편집기에서 화면 버튼이 한 번만 보여요', async ({ page }) => {
  await clear();
  await seedAdmin('theme-admin@example.com');
  await page.setViewportSize({ width: 360, height: 740 });
  await loginAsEmu(page, 'theme-admin@example.com', '관리자');
  await expect(page.getByRole('tab')).toHaveText(['주보', '출석', '관리']);
  for (const name of ['출석', '주보', '관리']) {
    await page.getByRole('tab', { name, exact: true }).click();
    await expect(page.getByRole('tab', { name, exact: true })).toHaveAttribute('aria-selected', 'true');
    await expectOneButton(page);
  }
  await expect(page.locator('[data-mast] img')).toBeVisible();
  await page.setViewportSize({ width: 1280, height: 844 });
  await page.goto('#/t/admin/bulletin');
  const issue = page.getByLabel('호수', { exact: true });
  await issue.fill('견본 호수');
  // 일하는 화면의 머리는 그림 없이 낮다
  await expect(page.locator('[data-mast] img')).toHaveCount(0);
  await expectOneButton(page);
  const preview = page.locator('#editor-preview [data-bulletin]');
  await expect(preview).toBeVisible();
  await expect(preview.getByRole('button', { name: /화면으로 바꾸기/ })).toHaveCount(0);
  await toggle(page).click();
  await expectTheme(page, 'dark');
  await expect(issue).toHaveValue('견본 호수');
});
