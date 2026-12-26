import { expect, test, type Page } from '@playwright/test';
import { doc, setDoc } from 'firebase/firestore';
import { expectToast, loginAsEmu } from './helpers';
import { clear, readRaw, seed, seedAdmin } from './seed';

const admin = 'admin@example.com';
const first = 'privateClassOne';
const second = 'privateClassTwo';
const sheet = [
  '이름\t이메일\t반\t직책',
  '고하늘\tSky@Example.com\t1-1/1-2\t부장님',
  'spring@example.com\t윤새봄\t1-1\t',
  '안구름\t sky@example.com \t1-2\t',
  '김노을\tsunset@example.com\t2-3\t',
].join('\n');

test.beforeEach(async () => {
  await clear();
  await seedAdmin(admin);
  await seed(async (db) => {
    await setDoc(doc(db, 'classes', first), { name: '1-1', grade: 1, order: 1 });
    await setDoc(doc(db, 'classes', second), { name: '1-2', grade: 1, order: 2 });
  });
});

async function openForm(page: Page) {
  await loginAsEmu(page, admin, '관리자');
  await page.goto('#/t/admin/classes');
  await page.getByRole('button', { name: '명단 붙여 넣기' }).click();
  return page.getByLabel('선생님 명단', { exact: true });
}

test('네 줄 중 두 분만 초대하고 다시 붙이면 건너뛰며 로그인하면 일반 교사로 담당 반만 본다', async ({ page }) => {
  const input = await openForm(page);
  await page.evaluate((value) => navigator.clipboard.writeText(value), sheet);
  await input.press('ControlOrMeta+v');
  const preview = page.getByRole('table', { name: '초대 미리보기' });
  await expect(preview.getByText('등록할 줄')).toHaveCount(2);
  await expect(preview.getByText('고칠 줄')).toHaveCount(2);
  await expect(preview).toContainText('같은 이메일');
  await expect(preview).toContainText('2-3 반이 없어요');
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await preview.evaluate((table) => table.scrollWidth <= table.clientWidth)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  expect(await page.content()).not.toMatch(/privateClassOne|privateClassTwo/);
  await page.getByRole('button', { name: '2명 초대하기' }).click();
  await expectToast(page, '2명을 초대했어요');
  await expect(input).toHaveValue('');
  const pending = page.getByRole('list', { name: '대기 중인 초대' });
  await expect(pending.getByRole('listitem')).toHaveCount(2);
  await expect(pending).toContainText('고하늘 부장님');
  await expect(pending).toContainText('윤새봄 선생님');
  expect(await readRaw('invites/sky@example.com')).toEqual({ name: '고하늘', title: '부장님', role: 'teacher', classIds: [first, second] });
  expect(await readRaw('invites/spring@example.com')).toEqual({ name: '윤새봄', role: 'teacher', classIds: [first] });
  expect(await readRaw('invites/sunset@example.com')).toBeUndefined();

  await input.fill(sheet);
  await expect(preview.getByText('건너뛸 줄')).toHaveCount(2);
  await expect(preview.getByText('이미 등록되어 있어요')).toHaveCount(2);
  await expect(page.getByRole('button', { name: '0명 초대하기' })).toBeDisabled();
  expect(await page.evaluate(() => JSON.stringify([localStorage, sessionStorage, location.href]))).not.toMatch(/(sky|spring|sunset)@example\.com/i);
  await input.clear();
  await page.getByRole('link', { name: '관리 메뉴', exact: true }).click();
  await page.getByRole('button', { name: '로그아웃' }).click();
  await expect(page.getByRole('button', { name: '에뮬레이터 로그인' })).toBeVisible();
  await loginAsEmu(page, 'sky@example.com', '고하늘');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('고하늘 부장님, 반가워요');
  await expect(page.getByRole('tab', { name: '관리' })).toHaveCount(0);
  const attendance = page.getByRole('link', { name: '우리 반 출석' });
  await expect(attendance).toContainText('1-1');
  await expect(attendance).toContainText('1-2');
});

test('미리보기 다음에 다른 관리자가 초대했다면 최신 초대를 보존한다', async ({ page }) => {
  const input = await openForm(page);
  await input.fill('윤새봄, spring@example.com, 1-1, 부장님');
  const original = { name: '봄이', role: 'admin', classIds: [] };
  await seed((db) => setDoc(doc(db, 'invites', 'spring@example.com'), original));
  await page.getByRole('button', { name: '1명 초대하기' }).click();
  await expect(page.getByText('이미 등록되어 있어요')).toBeVisible();
  expect(await readRaw('invites/spring@example.com')).toEqual(original);
});
