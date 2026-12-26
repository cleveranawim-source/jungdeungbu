// 학생 기기의 익명 세션이 늦거나 실패할 때 기도 올리기 안내. (기도 기능 전체 시험은 Task 12 의 prayer.spec)
import { expect, test, type Route } from '@playwright/test';
import { doc, setDoc } from 'firebase/firestore';
import { expectAnonymousStudent, expectToast, loginAsEmu } from './helpers';
import { clear, seed, seedAdmin } from './seed';

const TOKEN = 'testStudentToken_00002'; // 22자

test.beforeEach(async () => {
  await clear();
  await seed(async (db) => {
    await setDoc(doc(db, 'classes', 'classA'), { name: '1학년 1반', grade: 1, order: 1 });
    await setDoc(doc(db, 'students', TOKEN), {
      name: '김하늘', classId: 'classA', birthday: null, active: true, streak: 0, lastPresent: null,
    });
  });
});

const SIGN_UP = '**/accounts:signUp**'; // 익명 로그인(Auth 에뮬레이터)

test('연결이 늦으면 안내하고, 시간이 지나면 다시 시도할 수 있다', async ({ page }) => {
  test.setTimeout(45000);
  // 익명 로그인 요청을 붙잡아 둔다(응답 없음 = 느린 연결)
  const held: Route[] = [];
  await page.route(SIGN_UP, (route) => { held.push(route); });

  await page.goto(`#/s/${TOKEN}/prayer`);
  await page.getByLabel('기도 제목').fill('수련회에 같이 갈 수 있게');
  const submit = page.getByRole('button', { name: '우리 반에 올리기' });
  await expect(submit).toBeDisabled();
  await expect(page.getByRole('status').filter({ hasText: '연결되면 올릴 수 있어요' })).toHaveCount(1);

  // 8초가 지나면 failed: 버튼이 다시 눌리고, 누르면 안내 + 다시 시도
  await expect(submit).toBeEnabled({ timeout: 12000 });
  // 붙잡은 요청을 먼저 끊고(실패) 나서 가로채기를 푼다. 순서가 반대면 풀리는 순간 붙잡힌 요청이 그대로 나가
  // 늦게 성공할 수 있다 → 누르기 전에 ready 가 되어 이 시험이 보려는 '실패 뒤 다시 시도' 가 사라진다(간헐 실패의 원인)
  for (const r of held.splice(0)) await r.abort().catch(() => {});
  await page.unroute(SIGN_UP);
  await submit.click();
  await expectToast(page, '잠시 뒤 다시 시도해 주세요', 'error');

  // 다시 시도가 성공하면 알려 주고, 적어 둔 글은 그대로
  await expectToast(page, '이제 올릴 수 있어요');
  await expect(page.getByLabel('기도 제목')).toHaveValue('수련회에 같이 갈 수 있게');
  await submit.click();
  await expectToast(page, '올렸어요');
  await expect(page.getByText('내 글')).toBeVisible();
});

test('로그인이 실패하면 올리기를 눌렀을 때 안내, 다시 되면 알림', async ({ page }) => {
  await page.route(SIGN_UP, (route) => route.abort());
  await page.goto(`#/s/${TOKEN}/prayer`);
  const submit = page.getByRole('button', { name: '우리 반에 올리기' });
  await expect(submit).toBeEnabled(); // failed 는 누를 수 있다
  await page.getByLabel('기도 제목').fill('시험 잘 보게');
  await page.unroute(SIGN_UP);
  await submit.click();
  await expectToast(page, '잠시 뒤 다시 시도해 주세요', 'error');
  await expectToast(page, '이제 올릴 수 있어요');
  await expect(page.getByLabel('기도 제목')).toHaveValue('시험 잘 보게');
});

test('올리기가 서버에 늦게 닿으면 "연결되면 올라가요"', async ({ page }) => {
  await page.goto(`#/s/${TOKEN}/prayer`);
  const submit = page.getByRole('button', { name: '우리 반에 올리기' });
  await expect(submit).toBeEnabled(); // 세션 ready
  // 이제부터 Firestore 쓰기 요청을 붙잡는다
  const held: Route[] = [];
  await page.route('**/google.firestore.v1.Firestore/Write/**', (route) => { held.push(route); });
  await page.getByLabel('기도 제목').fill('할머니 수술');
  await submit.click();
  await expect(page.getByRole('status').filter({ hasText: '연결되면 올라가요' })).toHaveCount(1, { timeout: 8000 });
  await page.unroute('**/google.firestore.v1.Firestore/Write/**');
  for (const r of held) await r.continue().catch(() => {});
});

test('초대 없는 Google 계정이 남은 기기에서 학생 링크를 열면 그 계정을 로그아웃하고 익명으로', async ({ page }) => {
  // 같은 브라우저(같은 기기)에서 초대 없는 계정으로 선생님 로그인을 해 본 뒤
  await loginAsEmu(page, 'nobody@example.com', '아무개', { expectTabBar: false });
  await expect(page.getByText('아직 초대되지 않은 계정이에요')).toBeVisible();

  await page.goto(`#/s/${TOKEN}`);
  await expect(page.getByText('김하늘')).toBeVisible();
  await expectAnonymousStudent(page);
  await page.getByLabel('기도 제목').fill('친구랑 화해하게');
  await page.getByRole('button', { name: '우리 반에 올리기' }).click();
  await expectToast(page, '올렸어요');
  await expect(page.getByText('내 글')).toBeVisible();

  // 선생님 화면으로 가면 로그인 화면(초대 없는 계정은 남지 않았고, 익명 학생은 교사 기준 '로그인 안 함')
  await page.goto('#/t');
  await expect(page.getByRole('button', { name: '에뮬레이터 로그인' })).toBeVisible();
});

test('등록된 선생님 기기에서 학생 링크를 열면 선생님 로그인은 그대로 두고 올리기만 잠근다', async ({ page }) => {
  await seedAdmin('admin@example.com');
  await loginAsEmu(page, 'admin@example.com', '관리자');
  await page.goto(`#/s/${TOKEN}/prayer`);
  await expect(page.getByText('선생님 계정으로 로그인된 기기예요')).toBeVisible();
  await expect(page.getByRole('button', { name: '우리 반에 올리기' })).toBeDisabled();
  // 공용 기기에 학생 링크를 남기지 않는다: 첫 화면에 "내 화면 열기"가 없다
  await page.goto('#/');
  await expect(page.getByRole('link', { name: '선생님 로그인' })).toBeVisible();
  await expect(page.getByRole('link', { name: '내 화면 열기' })).toHaveCount(0);
  await page.goto('#/t');
  await expect(page.getByRole('tablist', { name: '교사 메뉴' })).toBeVisible();
});

test('홈 화면 앱처럼 링크 없이 첫 화면으로 열면 "내 화면 열기"로 다시 들어간다', async ({ page }) => {
  // 처음엔 학생 링크 기록이 없다
  await page.goto('#/');
  await expect(page.getByRole('link', { name: '선생님 로그인' })).toBeVisible();
  await expect(page.getByRole('link', { name: '내 화면 열기' })).toHaveCount(0);

  await page.goto(`#/s/${TOKEN}`);
  await expect(page.getByRole('tablist', { name: '학생 메뉴' })).toBeVisible();
  // 학생 기기인지(선생님 기기가 아닌지) 세션 확인이 끝나면 기억한다
  await expect.poll(() => page.evaluate(() => localStorage.getItem('jdb:lastStudentToken'))).toBe(TOKEN);

  // start_url(./) 로 다시 연 것과 같다: 새로 불러온 첫 화면
  await page.goto('./');
  await page.reload();
  const resume = page.getByRole('link', { name: '내 화면 열기' });
  await expect(resume).toBeVisible();
  await resume.click();
  await expect(page).toHaveURL(new RegExp(`#/s/${TOKEN}$`));
  await expect(page.getByRole('tab', { name: '주보' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByText('김하늘')).toBeVisible();

  // "다른 링크로 들어왔어요" 를 누르면 잊는다(다시 불러와도 없음)
  await page.goto('#/');
  await page.getByRole('button', { name: '다른 링크로 들어왔어요' }).click();
  await expect(page.getByRole('link', { name: '내 화면 열기' })).toHaveCount(0);
  await expect(page.getByText('학생은 선생님이 보내준 링크로 들어와요', { exact: false })).toContainText('링크를 잃어버렸다면 반 선생님께 말해 주세요.');
  await page.reload();
  await expect(page.getByRole('link', { name: '내 화면 열기' })).toHaveCount(0);
});

test('닫힌(재발급·비활성) 링크는 첫 화면에서 다시 권하지 않는다', async ({ page }) => {
  await page.goto(`#/s/${TOKEN}`);
  await expect(page.getByRole('tablist', { name: '학생 메뉴' })).toBeVisible();
  await seed((db) => setDoc(doc(db, 'students', TOKEN), {
    name: '김하늘', classId: 'classA', birthday: null, active: false, streak: 0, lastPresent: null,
  }));
  await page.reload();
  await expect(page.getByText('선생님께 링크를 다시 받아주세요')).toBeVisible();
  await page.getByRole('link', { name: '첫 화면으로' }).click();
  await expect(page.getByRole('link', { name: '선생님 로그인' })).toBeVisible();
  await expect(page.getByRole('link', { name: '내 화면 열기' })).toHaveCount(0);
});

test('학생 말씀은 읽기만 하면 오프라인에서 저장을 안내하지 않는다', async ({ page, context }) => {
  await page.goto(`#/s/${TOKEN}/sermon`);
  await expect(page.getByRole('tab', { name: '주보' })).toHaveAttribute('aria-selected', 'true');
  await context.setOffline(true);
  await expect(page.getByText('지금은 오프라인이에요', { exact: true })).toBeVisible();
  await context.setOffline(false);
});

test('전송 대기 중인 기도가 있으면 다른 학생 탭에서도 저장을 안내한다', async ({ page, context }) => {
  await page.goto(`#/s/${TOKEN}/prayer`);
  const post = page.getByRole('button', { name: '우리 반에 올리기' });
  await expect(post).toBeEnabled();
  await page.getByLabel('기도 제목').fill('함께 기도해 주세요');
  await context.setOffline(true);
  await post.click();
  await page.getByRole('tab', { name: '주보' }).click();
  await expect(page.getByRole('tab', { name: '주보' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByText('지금은 오프라인이에요. 연결되면 저장돼요', { exact: true })).toBeVisible();
  await context.setOffline(false);
});
