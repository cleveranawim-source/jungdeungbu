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
  await expect(page.locator('meta[name=theme-color]')).toHaveAttribute('content', theme === 'dark' ? '#202120' : '#F0FAFF');
  await expect(toggle(page)).toHaveAccessibleName(theme === 'dark' ? lighten : darken);
  await expect(toggle(page)).toHaveAccessibleDescription('');
}

async function expectOneButton(page: Page) {
  const button = toggle(page);
  await expect(button).toHaveCount(1);
  await expect(button).toBeInViewport({ ratio: 1 });
  await expect(button).toHaveCSS('width', '44px');
  await expect(button).toHaveCSS('height', '44px');
  await expect(button.locator('svg')).toHaveCSS('width', '30px');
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

test('넓은 입구에서 그림과 화면 버튼이 겹치지 않아요', async ({ page }) => {
  await page.goto('#/');
  for (const width of [720, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    await expectOneButton(page);
    const art = await page.locator('[data-ink="home"]').boundingBox();
    const button = await toggle(page).boundingBox();
    expect(art!.x + art!.width).toBeLessThan(button!.x);
  }
});

test('폭이 900px 경계를 오가면 초점이 화면 버튼을 따라가요', async ({ page }) => {
  await clear();
  await seedAdmin('theme-resize@example.com');
  await page.setViewportSize({ width: 860, height: 844 });
  await loginAsEmu(page, 'theme-resize@example.com', '관리자');
  for (const name of ['홈', '관리']) {
    await page.getByRole('tab', { name, exact: true }).click();
    const header = page.locator('header').getByRole('button', { name: darken });
    await header.focus();
    await expect(header).toBeFocused();
    await page.setViewportSize({ width: 1000, height: 844 });
    await expect(page.locator('nav').getByRole('button', { name: darken })).toBeFocused();
    await page.setViewportSize({ width: 860, height: 844 });
    await expect(header).toBeFocused();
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
  await expect(page.getByRole('heading', { name: '선생님 로그인' })).toBeVisible();
  await expectTheme(page, 'dark');
  await toggle(page).click();
  await expectTheme(page, 'light');
  await expectAnnouncement(page, '밝은 화면으로 바뀌었어요');
});

test('390×844 학생 홈에서 화면을 바꾼 직후 연속 출석 스티커를 누를 수 있어요', async ({ page }) => {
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
  await page.goto(`#/s/${token}/home`);
  await expect(page.getByRole('heading', { name: '함께 지어져 가는 우리' })).toBeVisible();
  const sticker = page.getByRole('link', { name: '8주 연속' });
  await expect(sticker).toBeInViewport({ ratio: 1 });
  await page.evaluate(() => document.fonts.ready);
  await toggle(page).click();
  await expectTheme(page, 'dark');
  // 자동 스크롤이나 재시도 없이 지금 보이는 스티커 한가운데를 누른다.
  const box = await sticker.boundingBox();
  await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2);
  await expect(page).toHaveURL(`#/s/${token}/me`);
});

test('학생 다섯 탭에 버튼이 하나씩 있고 스토리에서도 장과 스크롤, 자동 넘김, 초점이 유지돼요', async ({ page }) => {
  await clear();
  const sunday = toDateId(nearestSunday(new Date()));
  await seed(async db => {
    await setDoc(doc(db, 'students', token), {
      name: '서가온', active: true, classId: 'themeSample', streak: 0, lastPresent: null, birthday: null,
    });
    await setDoc(doc(db, 'bulletins', sunday), {
      date: sunday, published: true, sermonTitle: '함께 지어 가는 우리',
      // 본문이 실제로 스크롤되도록 각 행에 두 줄 이상의 제목을 둔다.
      order: Array.from({ length: 12 }, () => ({ type: '찬송', title: '다 함께 일어서서 마음을 모아 부르는 찬송', detail: '다함께' })),
      nextServers: [{ role: '인도', name: '담당 선생님' }],
    });
  });
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto(`#/s/${token}/home`);
  for (const name of ['홈', '말씀', '기도', '나', '주보']) {
    await page.getByRole('tab', { name, exact: true }).click();
    await expect(page.getByRole('tab', { name, exact: true })).toHaveAttribute('aria-selected', 'true');
    await expectOneButton(page);
  }
  await storyPage(page, 'order');
  const dialog = page.getByRole('dialog');
  await expectOneButton(page);
  await expect(dialog.getByRole('button', { name: darken })).toBeVisible();
  await expect(page.locator('#root')).toHaveJSProperty('inert', true);
  await dialog.getByRole('button', { name: '자동 넘김 재생' }).click();
  const article = dialog.getByRole('article', { name: '예배 순서' });
  await page.evaluate(() => document.fonts.ready);
  const offset = await article.evaluate(el => {
    const scroller = el.parentElement!;
    scroller.scrollTop = scroller.scrollHeight;
    return scroller.scrollTop;
  });
  expect(offset).toBeGreaterThan(0);
  await toggle(page).click();
  await expectTheme(page, 'dark');
  await expectAnnouncement(page, '어두운 화면으로 바뀌었어요');
  await expect(dialog.getByRole('status').filter({ hasText: '어두운 화면으로 바뀌었어요' })).toHaveCount(1);
  await expect(toggle(page)).toBeFocused();
  await expect(dialog.getByRole('button', { name: '자동 넘김 멈춤' })).toHaveAttribute('aria-pressed', 'true');
  expect(await article.evaluate(el => el.parentElement!.scrollTop)).toBe(offset);
  expect(await article.getByRole('row').last().evaluate(row => {
    const box = row.getBoundingClientRect();
    return row.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2));
  })).toBe(true);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expectTheme(page, 'dark');
});

test('선생님과 관리 메뉴, 넓은 편집기에서 화면 버튼이 한 번만 보여요', async ({ page }) => {
  await clear();
  await seedAdmin('theme-admin@example.com');
  await page.setViewportSize({ width: 360, height: 740 });
  await loginAsEmu(page, 'theme-admin@example.com', '관리자');
  for (const name of ['홈', '출석', '우리 반', '기도', '주보', '관리']) {
    await page.getByRole('tab', { name, exact: true }).click();
    await expect(page.getByRole('tab', { name, exact: true })).toHaveAttribute('aria-selected', 'true');
    await expectOneButton(page);
  }
  await expect(page.locator('[data-ink]').first()).toBeVisible();
  await page.setViewportSize({ width: 1280, height: 844 });
  await page.goto('#/t/admin/bulletin');
  const issue = page.getByLabel('호수', { exact: true });
  await issue.fill('견본 호수');
  await expect(page.locator('header:has(h1) [data-ink]')).toHaveCount(0);
  await expectOneButton(page);
  await expect(page.locator('nav').getByRole('button', { name: darken })).toBeVisible();
  await expect(page.locator('[data-story]')).toBeVisible();
  await expect(page.locator('[data-story]').getByRole('button', { name: /화면으로 바꾸기/ })).toHaveCount(0);
  await toggle(page).click();
  await expectTheme(page, 'dark');
  await expect(issue).toHaveValue('견본 호수');
});
