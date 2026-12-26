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
  // 「우리 반」에서 고를 수 있는 반은 초대 때 정한 두 반뿐이다
  await page.getByRole('tab', { name: '우리 반' }).click();
  await expect(page.getByRole('radio')).toHaveCount(2);
  await expect(page.getByRole('radio', { name: /1-1/ })).toBeVisible();
  await expect(page.getByRole('radio', { name: /1-2/ })).toBeVisible();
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

test('초대 전에 적어 둔 담임과 부담임을 명단에 연결하고 주보에는 담임을 먼저 싣는다', async ({ page }) => {
  await seed((db) => setDoc(doc(db, 'classes', first), { order: 0 }, { merge: true }));
  const input = await openForm(page);
  const pending = page.getByRole('list', { name: '대기 중인 초대' });
  await expect(pending).toHaveCount(0);
  const classes = page.getByRole('list', { name: '반 목록' });
  const edit = classes.getByRole('button', { name: /^1-1/ });
  await edit.click();
  await classes.getByLabel('담임', { exact: true }).fill('윤새봄');
  await classes.getByLabel('부담임', { exact: true }).fill('고하늘');
  await classes.getByRole('button', { name: '반 고치기' }).click();
  await expect(edit).toContainText('순서 0 · 담임 윤새봄 · 부담임 고하늘');
  expect(await readRaw('classes/' + first)).toMatchObject({ homeroom: '윤새봄', assistant: '고하늘', order: 0 });

  await input.fill('이름\t이메일\n윤새봄\tspring@example.com\n고하늘\tsky@example.com');
  const preview = page.getByRole('table', { name: '초대 미리보기' });
  await expect(preview.locator('tbody tr').filter({ hasText: '윤새봄' })).toContainText('1-1 (담임)');
  await expect(preview.locator('tbody tr').filter({ hasText: '고하늘' })).toContainText('1-1 (부담임)');
  await expect(page.getByText('반 설정의 이름과 맞아 자동으로 연결한 선생님 2명')).toBeVisible();
  expect(await page.content()).not.toMatch(/privateClassOne|privateClassTwo/);
  await page.getByRole('button', { name: '2명 초대하기' }).click();
  await expectToast(page, '2명을 초대했어요');
  await expect(pending.getByRole('listitem')).toHaveCount(2);
  for (const email of ['spring@example.com', 'sky@example.com']) {
    const row = pending.getByRole('listitem').filter({ hasText: email });
    await row.getByRole('button').click();
    await expect(row.getByRole('checkbox', { name: '1-1', exact: true })).toBeChecked();
    expect(await readRaw('invites/' + email)).toMatchObject({ classIds: [first], role: 'teacher' });
  }

  await page.getByRole('link', { name: '관리 메뉴', exact: true }).click();
  await page.getByRole('link', { name: /^주보 작성/ }).click();
  await page.getByRole('button', { name: '인쇄용 PDF 받기' }).click();
  const roster = page.getByRole('dialog').getByRole('table', { name: '반별명단' });
  const row = roster.locator('tbody tr').filter({ hasText: '1-1' });
  await expect(row.locator('td').nth(1)).toContainText(/윤새봄[\s·]*고하늘/);
  expect(await page.content()).not.toMatch(/privateClassOne|privateClassTwo/);
});

test('한 분 초대에서는 새 반에 적은 이름으로 미리 고르고 직접 해제하면 그 선택을 지킨다', async ({ page }) => {
  await openForm(page);
  const create = page.getByRole('form', { name: '새 반' });
  await create.getByLabel('반 이름').fill('1-3');
  await create.getByLabel('담임', { exact: true }).fill('고하늘');
  await create.getByLabel('부담임', { exact: true }).fill('윤 새봄 선생님');
  await create.getByRole('button', { name: '반 추가' }).click();
  const classes = page.getByRole('list', { name: '반 목록' });
  const edit = classes.getByRole('button', { name: /^1-3/ });
  await expect(edit).toContainText('담임 고하늘 · 부담임 윤 새봄 선생님');
  await expect(create.getByLabel('담임', { exact: true })).toHaveValue('');

  const form = page.getByRole('form', { name: '선생님 초대' });
  const name = form.getByLabel('선생님 이름');
  const chip = form.getByRole('checkbox', { name: '1-3', exact: true });
  await form.getByLabel('선생님 이메일').fill('sky@example.com');
  await name.fill('윤새봄');
  await expect(chip).toBeChecked();
  await expect(form.locator('[aria-live="polite"]')).toContainText('반 설정에 적힌 이름과 같아 1-3 반을 골랐어요.');
  await chip.uncheck();
  await name.fill('고하늘');
  await form.getByRole('button', { name: '초대하기' }).click();
  await expectToast(page, '초대했어요');
  expect(await readRaw('invites/sky@example.com')).toMatchObject({ name: '고하늘', classIds: [] });

  await expect(page.getByRole('list', { name: '대기 중인 초대' })).toContainText('고하늘');
  await name.fill('고 하늘쌤');
  await expect(form.getByText('같은 이름이 있어요. 담당 반을 직접 골라 주세요.')).toBeVisible();
  await expect(chip).not.toBeChecked();
  await name.fill('윤새봄');
  await expect(chip).toBeChecked();
  await edit.click();
  await classes.getByLabel('담임', { exact: true }).clear();
  await classes.getByLabel('부담임', { exact: true }).clear();
  await classes.getByRole('button', { name: '반 고치기' }).click();
  await expect(edit).not.toContainText('담임');
  await expect(chip).not.toBeChecked();
});

test('한 분 초대 직전에 자동으로 고른 반이 바뀌면 다시 확인한 반만 저장한다', async ({ page }) => {
  await seed((db) => setDoc(doc(db, 'classes', first), { homeroom: '고하늘' }, { merge: true }));
  await openForm(page);
  const form = page.getByRole('form', { name: '선생님 초대' });
  await form.getByLabel('선생님 이메일').fill('sky@example.com');
  await form.getByLabel('선생님 이름').fill('고하늘');
  const submit = form.getByRole('button', { name: '초대하기' });
  await expect(form.getByRole('checkbox', { name: '1-1' })).toBeChecked();
  await seed(async (db) => {
    await setDoc(doc(db, 'classes', first), { homeroom: '' }, { merge: true });
    await setDoc(doc(db, 'classes', second), { assistant: '고하늘' }, { merge: true });
  });
  await submit.click();
  await expect(form.getByRole('checkbox', { name: '1-2' })).toBeChecked();
  await expect(form.getByRole('checkbox', { name: '1-1' })).not.toBeChecked();
  expect(await readRaw('invites/sky@example.com')).toBeUndefined();
  await submit.click();
  await expectToast(page, '초대했어요');
  expect(await readRaw('invites/sky@example.com')).toMatchObject({ role: 'teacher', classIds: [second] });
});
