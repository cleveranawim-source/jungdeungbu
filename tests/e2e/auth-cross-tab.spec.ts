import { expect, test, type Page } from '@playwright/test';
import { doc, setDoc } from 'firebase/firestore';
import { clear, seed, seedAdmin } from './seed';
import { loginAsEmu } from './helpers';
const TOKEN = 'testStudentToken_00091'; // 출석 화면에 보일 학생
const EMAIL = 'cross-tab-admin@example.com';
/** 첫 화면(주보)과 「출석」의 보호된 명단을 재시도 없이 읽는다. */
async function expectFirstScreen(teacher: Page): Promise<void> {
  await expect(teacher.getByText(/반가워요/)).toBeVisible();
  await expect(teacher.getByText('불러오지 못했어요')).toHaveCount(0);
  await teacher.getByRole('tab', { name: '출석' }).click();
  await expect(teacher.getByRole('button', { name: /서로운/ })).toBeVisible();
  await expect(teacher.getByText('불러오지 못했어요')).toHaveCount(0);
}
test.beforeEach(async () => {
  await clear(); await seedAdmin(EMAIL);
  await seed(async db => {
    await setDoc(doc(db, 'classes', 'crossClass'), { name: '1-1', grade: 1, order: 1 });
    await setDoc(doc(db, 'students', TOKEN), { name: '서로운', classId: 'crossClass', birthday: null, active: true, streak: 0, lastPresent: null });
  });
});
/** 로그인 없이 보는 탭에서 기도 제목을 보낸다(쓰기가 서버에 닿는지). */
async function sendPrayer(visitor: Page, text: string): Promise<void> {
  await visitor.goto('#/prayer');
  await visitor.getByRole('textbox', { name: '기도 제목' }).fill(text);
  await visitor.getByRole('button', { name: '목사님께 보내기' }).click();
  await expect(visitor.getByRole('heading', { name: '함께 기도할게요' })).toBeVisible();
}

test('주보를 보던 탭을 둔 채 다른 탭에서 관리자가 로그인해도 두 탭 모두 그대로 동작한다', async ({ page: visitor, context }) => {
  await visitor.goto('#/');
  await expect(visitor.getByText('이번 주 주보가 아직 없어요')).toBeVisible();
  // 로그인 없는 화면은 익명 계정을 만들지 않는다
  let anonymousSignIns = 0;
  context.on('request', request => { if (request.url().includes('accounts:signUp')) anonymousSignIns++; });
  const admin = await context.newPage();
  await loginAsEmu(admin, EMAIL, '담당');
  await expect(admin.getByText('로그인을 확인하지 못했어요')).toHaveCount(0);
  await expectFirstScreen(admin);
  // 공개 화면 탭: 같은 기기라 관리자 계정이 붙지만 읽기·보내기는 그대로 된다
  await sendPrayer(visitor, '로그인한 기기에서 보낸 글');
  await visitor.reload();
  await expect(visitor.getByRole('button', { name: '목사님께 보내기' })).toBeVisible();
  await expect(admin.getByRole('tablist', { name: '관리자 메뉴' })).toBeVisible();
  // 가짜 emu 로그인은 signUp 을 한 번 쓴다(관리자 계정 만들기). 그 밖의 익명 가입은 없다
  expect(anonymousSignIns).toBeLessThanOrEqual(1);
  await admin.close();
});

test('이미 등록된 관리자가 공개 화면 탭을 둔 채 다른 탭에서 로그인해도 첫 화면이 열린다', async ({ page: visitor, context, browser }) => {
  // 다른 기기(컨텍스트)에서 한 번 로그인해 teachers/{uid} 를 먼저 만들어 둔다.
  const other = await browser.newContext({ baseURL: test.info().project.use.baseURL });
  await loginAsEmu(await other.newPage(), EMAIL, '담당');
  await other.close();
  await visitor.goto('#/prayer');
  await expect(visitor.getByRole('button', { name: '목사님께 보내기' })).toBeVisible();
  const admin = await context.newPage();
  await loginAsEmu(admin, EMAIL, '담당');
  await expectFirstScreen(admin);
  await sendPrayer(visitor, '두 번째 로그인 뒤에 보낸 글');
  await admin.close();
});

test('이미 확인한 교사는 연결이 끊겨도 캐시로 다시 들어온다', async ({page}) => {
  test.setTimeout(45000);
  await loginAsEmu(page, EMAIL, '담당');
  // A second read of the registered document populates the normal Firestore cache.
  await page.reload();
  await expect(page.getByRole('tablist', {name:'관리자 메뉴'})).toBeVisible();
  await page.route('**/google.firestore.v1.Firestore/**', route => route.abort());
  await page.route('**/v1/projects/**', route => route.abort());
  await page.reload();
  await expect(page.getByRole('tablist', {name:'관리자 메뉴'})).toBeVisible({timeout:20000});
  await expect(page.getByText('로그인을 확인하지 못했어요')).toHaveCount(0);
});

// 로그아웃한 탭이 Firestore 캐시를 지우면(clearIndexedDbPersistence) SDK 가 같은 기기 다른 탭의 Firestore 도 끝낸다.
// 그 탭들은 스스로 새로 불러와야 다시 동작한다.
test('다른 탭에서 관리자가 로그아웃해도 공개 화면 탭이 손대지 않고 다시 동작한다', async ({ page: visitor, context }) => {
  test.setTimeout(45000);
  // 주보를 한 번 읽어 이 탭의 Firestore(오프라인 캐시)가 열려 있게 한다 — 로그아웃이 지우는 것이 바로 이 캐시다
  await visitor.goto('#/');
  await expect(visitor.getByText('이번 주 주보가 아직 없어요')).toBeVisible();
  await visitor.getByRole('tab', { name: '안내' }).click();
  const admin = await context.newPage();
  await loginAsEmu(admin, EMAIL, '담당');
  await admin.getByRole('tab', { name: '관리', exact: true }).click();
  // 공개 화면 탭은 로그인이 사라진 것을 보고 스스로 새로 불러온다(이미 읽어 둔 화면은 그 전에도 보이므로, 불러오기를 기다린다)
  const reloaded = visitor.waitForEvent('load', { timeout: 15000 });
  await Promise.all([admin.waitForEvent('load'), admin.getByRole('button', { name: '로그아웃' }).click()]);
  await expect(admin.getByRole('button', { name: '에뮬레이터 로그인' })).toBeVisible();
  await reloaded;
  // 공개 화면 탭은 손대지 않는다: 주보가 열리고(끝없는 "불러오는 중이에요"가 아니라) 기도 제목도 보내진다.
  await expect(async () => {
    await visitor.getByRole('tab', { name: '이번 주' }).click();
    await expect(visitor.getByText('이번 주 주보가 아직 없어요')).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 15000 });
  await expect(visitor.getByText('불러오는 중이에요')).toHaveCount(0);
  await sendPrayer(visitor, '로그아웃 뒤에 보낸 글');
});

test('한 탭에서 로그아웃하면 다른 관리자 탭도 다시 로그인할 수 있다', async ({ page: first, context }) => {
  test.setTimeout(45000);
  await loginAsEmu(first, EMAIL, '담당');
  const second = await context.newPage();
  await second.goto('#/t');
  await expectFirstScreen(second);
  await first.getByRole('tab', { name: '관리', exact: true }).click();
  await Promise.all([first.waitForEvent('load'), first.getByRole('button', { name: '로그아웃' }).click()]);
  await expect(second.getByRole('button', { name: '에뮬레이터 로그인' })).toBeVisible();
  // 손대지 않은 두 번째 탭에서 바로 다시 로그인해도 교사 확인과 첫 화면이 된다.
  await loginAsEmu(second, EMAIL, '담당', { expectTabBar: false });
  await expect(second.getByText('로그인을 확인하지 못했어요')).toHaveCount(0);
  await expectFirstScreen(second);
});
