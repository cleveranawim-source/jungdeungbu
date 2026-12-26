import { expect, test, type Page } from '@playwright/test';
import { doc, writeBatch } from 'firebase/firestore';
import { encode } from 'uqr';
import { clear, seed, seedAdmin } from './seed';
import { closeStudents, loginAsEmu, openRoster, openStudent } from './helpers';

const teacher = 'qr-teacher@example.com';
const admin = 'qr-admin@example.com';
const token = (i: number) => 'qrSampleStudent_' + String(i).padStart(6, '0');
const group = (i: number) => 'qrSampleClass' + i;
const names = ['고하늘', '김나리', '나여울', '마하루', '윤보리', '한새봄', '강산들', '노구름', '유이슬',
  '이한결', '차한빛', '추바다', '라아침', '문솔빛', '서다솜', '안별빛', '정다온'];

test.beforeEach(async () => {
  await clear();
  await seedAdmin(admin);
  await seed(async (db) => {
    const batch = writeBatch(db);
    ['1-1', '1-2', '2-1', '2-2', '3-1'].forEach((name, i) => {
      batch.set(doc(db, 'classes', group(i)), { name, order: i, grade: Number(name[0]) });
    });
    batch.set(doc(db, 'invites', teacher), { name: '라봄', role: 'teacher', classIds: [group(0)] });
    [...names, '비활성'].forEach((name, i) => {
      batch.set(doc(db, 'students', token(i)), {
        name, classId: group(i < 6 ? 0 : i < 12 ? 1 : i < 15 ? 2 : 3), active: i < 17,
        streak: 0, lastPresent: null, birthday: null,
      });
    });
    await batch.commit();
  });
});
test.afterEach(closeStudents);

async function roster(page: Page) {
  await loginAsEmu(page, admin, '관리자');
  await page.goto('#/t/admin/roster');
  await expect(page.getByRole('button', { name: 'QR 카드 인쇄' })).toBeVisible();
}

test('우리 반을 차례로 보여 주고 QR과 같은 주소로 학생이 입장한다', async ({ page, browser }) => {
  await loginAsEmu(page, teacher, '라봄');
  await page.getByRole('tab', { name: '우리 반' }).click();
  await openRoster(page);
  await page.getByRole('link', { name: names[0] }).click();
  const trigger = page.getByRole('button', { name: 'QR 보여 주기' });
  const href = await page.getByLabel('학생 링크', { exact: true }).inputValue();
  expect(href).toBe(new URL('#/s/' + token(0), page.url()).href);
  await expect(page.getByText('QR 카드 인쇄')).toHaveCount(0);
  const original = page.url();
  await trigger.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading')).toHaveText(names[0]);
  await expect(dialog.getByText('1-1')).toBeVisible();
  const svg = dialog.getByRole('img', { name: names[0] + '의 개인 링크 QR' });
  const { data, size } = encode(href, { border: 4, ecc: 'M' });
  await expect(svg).toHaveAttribute('viewBox', `0 0 ${size} ${size}`);
  const path = await svg.locator('path').getAttribute('d');
  const matrix = Array.from({ length: size }, () => Array<boolean>(size).fill(false));
  for (const [, x, y] of path!.matchAll(/M(\d+),(\d+)h1v1h-1z/g)) matrix[+y][+x] = true;
  expect(matrix).toEqual(data);
  await dialog.getByRole('button', { name: '다음 학생' }).click();
  await expect(dialog.getByRole('heading')).toHaveText(names[1]);
  await expect(dialog.getByText('2 / 6')).toBeVisible();
  expect(await dialog.locator('path').getAttribute('d')).not.toBe(path);
  expect(await dialog.innerHTML()).not.toMatch(/qrSampleStudent_|qrSampleClass/);
  expect(page.url()).toBe(original);
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
  await page.reload();
  await trigger.click();
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText('다음 학생')).toHaveCount(0);
  const student = (await openStudent(browser, href)).page;
  await expect(student.getByRole('heading', { level: 1 })).toContainText(names[0]);
  await expect(student.getByText(/QR 보여 주기|QR 카드 인쇄/)).toHaveCount(0);
  await expect(student.locator('svg[aria-label$="개인 링크 QR"]')).toHaveCount(0);
});

async function printPages(page: Page, count: number) {
  const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true });
  const source = pdf.toString('latin1');
  expect(source.match(/\/Type\s*\/Page\b/g)).toHaveLength(count);
  const sizes = [...source.matchAll(/\/MediaBox\s*\[0 0 ([\d.]+) ([\d.]+)\]/g)];
  expect(sizes).toHaveLength(count);
  for (const [, w, h] of sizes) {
    expect(Math.abs(+w - 210 * 72 / 25.4)).toBeLessThan(1);
    expect(Math.abs(+h - 297 * 72 / 25.4)).toBeLessThan(1);
  }
}

test('관리자는 한 명씩 보여 주거나 활성 학생 17명의 카드를 반별 또는 연속으로 인쇄한다', async ({ page }) => {
  await roster(page);
  await page.getByRole('button', { name: /^고하늘/ }).click();
  await page.getByRole('button', { name: 'QR 보여 주기' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText('1 / 6')).toBeVisible();
  await dialog.getByRole('button', { name: '닫기' }).click();
  await page.getByRole('button', { name: 'QR 카드 인쇄' }).click();
  await expect(dialog.getByRole('article')).toHaveCount(17);
  expect(await dialog.innerHTML()).not.toMatch(/qrSampleStudent_|qrSampleClass/);
  const separate = dialog.getByLabel('반마다 새 쪽에서 시작');
  await expect(separate).toBeChecked();
  await expect(dialog.getByRole('region')).toHaveCount(4);
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('header:visible, [role="tablist"]:visible, button:visible')).toHaveCount(0);
  await expect(dialog.getByRole('img')).toHaveCount(17);
  await printPages(page, 4);
  // 강제 매체를 해제해야 다음 page.pdf()도 실제 인쇄 CSS를 적용한다.
  await page.emulateMedia({ media: null });
  await separate.uncheck();
  await expect(dialog.getByRole('region')).toHaveCount(3);
  await printPages(page, 3);
  await dialog.getByLabel('인쇄할 반').selectOption({ label: '1-2' });
  await expect(dialog.getByRole('article')).toHaveCount(6);
  await dialog.getByLabel('인쇄할 반').selectOption({ label: '3-1' });
  await expect(dialog.getByText('인쇄할 학생이 없어요.')).toBeVisible();
  await expect(dialog.getByRole('button', { name: '인쇄하기' })).toBeDisabled();
});
