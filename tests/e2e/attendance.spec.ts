import { expect, test, type Route } from '@playwright/test';
import { collection, doc, getDocs, query, setDoc, updateDoc, where } from 'firebase/firestore';
import { formatMonthDay, nearestSunday, sundaysBetween, toDateId, yearStart } from '../../src/lib/dates';
import { closeVisitors, expectToast, loginAsEmu, openRoster, openVisitor } from './helpers';
import { clear, seed } from './seed';

const ADMIN = 'admin@example.com';
const TEACHER = 'teacher@example.com';
const TOKEN_A = 'attendStudentTokenA_01'; // 22자
const TOKEN_B = 'attendStudentTokenB_01';

// 앱과 같은 규칙으로 "이번 주" 주일을 잡는다
const THIS_SUNDAY = toDateId(nearestSunday(new Date()));

test.afterEach(closeVisitors);

test.beforeEach(async () => {
  await clear();
  await seed(async (db) => {
    await setDoc(doc(db, 'invites', ADMIN), { name: '관리자', role: 'admin', classIds: [] });
    await setDoc(doc(db, 'invites', TEACHER), { name: '김선생', role: 'teacher', classIds: ['classB'] });
    await setDoc(doc(db, 'classes', 'classA'), { name: '1반', grade: 1, order: 1 });
    await setDoc(doc(db, 'classes', 'classB'), { name: '2반', grade: 1, order: 2 });
    await setDoc(doc(db, 'students', TOKEN_A), {
      name: '김하늘', classId: 'classA', birthday: null, active: true, streak: 0, lastPresent: null,
    });
    await setDoc(doc(db, 'students', TOKEN_B), {
      name: '이바다', classId: 'classB', birthday: null, active: true, streak: 0, lastPresent: null,
    });
  });
});

test('네 반 이상은 선택 칸에서 반을 바꾸고, 반 ID는 DOM에 남기지 않아요', async ({ page }) => {
  await seed(async db => {
    await setDoc(doc(db, 'classes', 'classC'), { name: '3반', grade: 1, order: 3 });
    await setDoc(doc(db, 'classes', 'classD'), { name: '4반', grade: 1, order: 4 });
  });
  await page.setViewportSize({ width: 360, height: 800 });
  await loginAsEmu(page, ADMIN, '관리자');
  await page.getByRole('tab', { name: '출석' }).click();
  const picker = page.getByRole('combobox', { name: '반', exact: true });
  await expect(picker).toHaveValue('0');
  await expect(page.getByRole('button', { name: /김하늘/ })).toBeVisible();
  await picker.selectOption({ label: '2반' });
  await expect(page.getByRole('button', { name: /이바다/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /김하늘/ })).toHaveCount(0);
  expect(await page.locator('html').innerHTML()).not.toMatch(/\bclass[A-D]\b/);
  await picker.selectOption({ label: '4반' });
  await expect(page.getByRole('heading', { name: '이 반에는 아직 학생이 없어요' })).toBeVisible();
  // 같은 화면의 학생 목록도 고른 반을 따른다
  await picker.selectOption({ label: '1반' });
  await openRoster(page);
  await expect(page.getByRole('link', { name: /김하늘/ })).toBeVisible();
  expect(await page.locator('html').innerHTML()).not.toMatch(/\bclass[A-D]\b/);
});

test('관리자가 출석을 찍으면 학생 상세에 보이고, 로그인 없는 화면에는 개인 출석이 없다', async ({ page, browser }) => {
  await loginAsEmu(page, ADMIN, '관리자');
  await page.getByRole('tab', { name: '출석' }).click();
  await expect(page.getByRole('tab', { name: '출석' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByText(`${formatMonthDay(THIS_SUNDAY)} 주일`)).toBeVisible();

  // 관리자는 모든 반을 고른다. 처음엔 첫 반(1반)
  await expect(page.getByRole('radio', { name: /1반/ })).toBeChecked();
  await expect(page.getByRole('radio', { name: /2반/ })).toBeVisible();

  const sky = page.getByRole('button', { name: /김하늘/ });
  await expect(page.getByText('출석 0 / 1')).toBeVisible();
  await expect(sky).toHaveAttribute('aria-pressed', 'false');
  await sky.click();
  await expect(sky).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText('출석 1 / 1')).toBeVisible();
  // 서버에 닿을 때까지 기다린다(처리 중 표시가 사라짐)
  await expect(sky).not.toHaveAttribute('aria-busy', 'true');

  // 같은 화면 아래 학생 목록 → 김하늘: 연속 출석. 개인 링크·QR은 없다
  await openRoster(page);
  await expect(page.getByRole('link', { name: /김하늘/ })).not.toContainText('1주 연속');
  await page.getByRole('link', { name: /김하늘/ }).click();
  await expect(page).toHaveURL(new RegExp(`#/t/class/${TOKEN_A}$`));
  await expect(page.getByRole('heading', { name: '김하늘' })).toBeVisible();
  await expect(page.getByRole('img', { name: `${formatMonthDay(THIS_SUNDAY)} 출석, 이번 주` })).toBeVisible();
  await expect(page.getByRole('button', { name: /링크|QR/ })).toHaveCount(0);
  await expect(page.getByText(/링크|QR/)).toHaveCount(0);

  // 로그인 없는 화면(예전 개인 링크로 들어와도): 내 출석은 어디에도 없다
  const { page: visitor } = await openVisitor(browser, `#/s/${TOKEN_A}/me`);
  await expect(visitor.getByRole('tablist', { name: '메뉴' }).getByRole('tab')).toHaveText(['이번 주', '소식', '우리 반', '안내', '리조이스']);
  await expect(visitor).toHaveURL(/#\/$/);
  await expect(visitor.getByText(/연속 출석|김하늘/)).toHaveCount(0);

  // 관리자 화면: 뒤로 → 펼쳐 둔 목록이 그대로, 같은 화면에서 다시 눌러 취소
  await page.getByRole('link', { name: '출석으로' }).click();
  await expect(page.getByRole('link', { name: /김하늘/ })).toBeVisible();
  await expect(page.getByText('출석 1 / 1')).toBeVisible();
  await page.getByRole('button', { name: /김하늘/ }).click();
  await expect(page.getByText('출석 0 / 1')).toBeVisible();
  await expect(page.getByRole('button', { name: /김하늘/ })).toHaveAttribute('aria-pressed', 'false');
});

test('날짜는 7일씩 옮기고, 이번 주일보다 뒤로는 못 간다(미리 찍기 없음)', async ({ page }) => {
  await loginAsEmu(page, ADMIN, '관리자');
  await page.getByRole('tab', { name: '출석' }).click();
  const [y, m, d] = THIS_SUNDAY.split('-').map(Number);
  const shift = (n: number) => toDateId(new Date(y, m - 1, d + n));

  await expect(page.getByRole('button', { name: '오늘로' })).toHaveCount(0);
  await page.getByRole('button', { name: '지난 주일' }).click();
  await expect(page.getByText(`${formatMonthDay(shift(-7))} 주일`)).toBeVisible();
  // 지난 주일엔 출석이 따로
  await page.getByRole('button', { name: /김하늘/ }).click();
  await expect(page.getByText('출석 1 / 1')).toBeVisible();
  await page.getByRole('button', { name: '오늘로' }).click();
  await expect(page.getByText(`${formatMonthDay(THIS_SUNDAY)} 주일`)).toBeVisible();
  await expect(page.getByText('출석 0 / 1')).toBeVisible();

  // 이번 주일이 끝: 다음 주일로 넘어가지 않는다
  await expect(page.getByRole('button', { name: '다음 주일' })).toBeDisabled();
  await page.getByRole('button', { name: '지난 주일' }).click();
  await expect(page.getByRole('button', { name: '다음 주일' })).toBeEnabled();
  await page.getByRole('button', { name: '다음 주일' }).click();
  await expect(page.getByText(`${formatMonthDay(THIS_SUNDAY)} 주일`)).toBeVisible();
  await expect(page.getByRole('button', { name: '다음 주일' })).toBeDisabled();
  await expect(page.getByText(`${formatMonthDay(shift(7))} 주일`)).toHaveCount(0);
});

test('예전에 초대받은 반 선생님 계정은 출석을 열 수 없고 주보 보기로 안내한다', async ({ page }) => {
  await loginAsEmu(page, TEACHER, '김선생', { expectTabBar: false });
  await expect(page.getByRole('heading', { name: '이제 로그인하지 않아도 돼요' })).toBeVisible();
  await expect(page.getByRole('tablist')).toHaveCount(0);
  await page.goto('#/t/class');
  await expect(page.getByRole('heading', { name: '이제 로그인하지 않아도 돼요' })).toBeVisible();
  await expect(page.getByRole('button', { name: /이바다|김하늘/ })).toHaveCount(0);
  await page.getByRole('link', { name: '주보 보기' }).click();
  await expect(page).toHaveURL(/#\/$/);
  await expect(page.getByRole('tablist', { name: '메뉴' })).toBeVisible();
});

test('저장이 거절되면 되돌리고 알린다', async ({ page }) => {
  await loginAsEmu(page, ADMIN, '관리자');
  await page.getByRole('tab', { name: '출석' }).click();
  const sky = page.getByRole('button', { name: /김하늘/ });
  await expect(sky).toHaveAttribute('aria-pressed', 'false');

  // 화면이 열려 있는 동안 다른 관리자가 이 계정의 권한을 뺐다
  await seed(async (db) => {
    const snap = await getDocs(query(collection(db, 'teachers'), where('email', '==', ADMIN)));
    await updateDoc(snap.docs[0].ref, { role: 'teacher' });
  });

  await sky.click();
  await expectToast(page, '권한이 없어요. 관리자 계정인지 확인해 주세요', 'error');
  await expect(sky).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByText('출석 0 / 1')).toBeVisible();
});

test('저장 중에 다시 누르면 화면은 바로 바뀌고, 마지막 값이 저장된다', async ({ page }) => {
  await loginAsEmu(page, ADMIN, '관리자');
  await page.getByRole('tab', { name: '출석' }).click();
  const sky = page.getByRole('button', { name: /김하늘/ });
  await expect(sky).toHaveAttribute('aria-pressed', 'false');

  // Firestore 쓰기 요청을 붙잡아 둔다(느린 연결·오프라인과 같다)
  const WRITE = '**/google.firestore.v1.Firestore/Write/**';
  const held: Route[] = [];
  await page.route(WRITE, (route) => { held.push(route); });
  await sky.click();
  await expect(sky).toHaveAttribute('aria-pressed', 'true');
  await expect(sky).toHaveAttribute('aria-busy', 'true');
  await expect(page.getByText('출석 1 / 1')).toBeVisible();
  // 잘못 눌렀다: 저장을 기다리지 않고 바로 되돌릴 수 있다
  await sky.click();
  await expect(sky).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByText('출석 0 / 1')).toBeVisible();

  await page.unroute(WRITE);
  for (const r of held) await r.continue().catch(() => {});
  await expect(sky).not.toHaveAttribute('aria-busy', 'true', { timeout: 15000 });

  // 서버에는 마지막 값(결석)이 남았다
  await page.reload();
  await expect(page.getByText('출석 0 / 1')).toBeVisible();
  await expect(page.getByRole('button', { name: /김하늘/ })).toHaveAttribute('aria-pressed', 'false');
});

test('학생 상세 주소를 바로 바꾸면 그 학생의 이름과 기록으로 바뀌어요', async ({ page }) => {
  await seed(db => updateDoc(doc(db, 'students', TOKEN_A), { streak: 8, lastPresent: THIS_SUNDAY }));
  await loginAsEmu(page, ADMIN, '관리자');
  const openDetail = async (token: string, name: string) => {
    await page.evaluate(id => { location.hash = `#/t/class/${id}`; }, token);
    await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
  };
  const streak = page.getByRole('main').locator('dl > div').filter({ hasText: '연속 출석' });

  await openDetail(TOKEN_A, '김하늘');
  await expect(streak).toContainText('8주');
  await openDetail(TOKEN_B, '이바다');
  await expect(streak).toContainText('0주');
  await expect(page.getByRole('heading', { name: '김하늘', exact: true })).toHaveCount(0);
});

test('출석은 새해 첫 주일부터 새로 센다: 지난해 기록은 올해 횟수와 출석 현황의 기본 기간에 들지 않는다', async ({ page }) => {
  const firstSunday = sundaysBetween(yearStart(THIS_SUNDAY), THIS_SUNDAY)[0];
  const lastYear = toDateId(new Date(Number(THIS_SUNDAY.slice(0, 4)) - 1, 11, 31 - new Date(Number(THIS_SUNDAY.slice(0, 4)) - 1, 11, 31).getDay()));
  await seed(async (db) => {
    const mark = (date: string) => setDoc(doc(db, 'students', TOKEN_A, 'attendance', date), { date, present: true, by: 'seed', at: new Date() });
    await mark(lastYear); // 지난해 마지막 주일
    await mark(THIS_SUNDAY);
  });
  await loginAsEmu(page, ADMIN, '관리자');
  await page.goto(`#/t/class/${TOKEN_A}`);
  const card = page.getByRole('main').locator('section').filter({ has: page.getByRole('heading', { name: '올해 출석' }) });
  await expect(card).toContainText('올해 1번 왔어요');
  await expect(card.getByLabel(`${formatMonthDay(lastYear)} 출석`)).toHaveCount(0);

  await page.getByRole('tab', { name: '관리' }).click();
  await page.getByRole('link', { name: /^출석 현황/ }).click();
  await expect(page.getByRole('group', { name: '시작 주일' }).getByRole('status')).toHaveText(`${formatMonthDay(firstSunday)} 주일`);
});

test('360×740 학생 상세에서 맨 아래 내용과 하단 탭 사이에 여백을 둬요', async ({ page }) => {
  await seed(db => updateDoc(doc(db, 'students', TOKEN_A), { streak: 8, lastPresent: THIS_SUNDAY }));
  await page.setViewportSize({ width: 360, height: 740 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => localStorage.setItem('jd-theme', 'dark'));
  await loginAsEmu(page, ADMIN, '관리자');
  await page.goto(`#/t/class/${TOKEN_A}`);
  const last = page.getByRole('main').locator('section').last();
  await expect(last).toContainText('올해 ');
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  const bottom = await last.evaluate(el => el.getBoundingClientRect().bottom);
  const tabs = await page.getByRole('tablist', { name: '관리자 메뉴' }).boundingBox();
  expect(tabs!.y - bottom).toBeGreaterThanOrEqual(14);
});

test('지난 주 출석 날짜는 휴대폰으로 긴 명단을 내려도 남는다', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await seed(async db => {
    for (let i = 0; i < 16; i++) {
      await setDoc(doc(db, 'students', 'scrollStudent' + String(i).padStart(9, '0')), {
        name: '견본' + i, classId: 'classA', birthday: null, active: true, streak: 0, lastPresent: null,
      });
    }
  });
  await loginAsEmu(page, ADMIN, '관리자');
  await page.getByRole('tab', { name: '출석' }).click();
  await page.getByRole('button', { name: '지난 주일' }).click();
  await expect(page.getByRole('button', { name: /견본/ })).toHaveCount(16);
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await expect(page.getByRole('status').filter({ hasText: /일 주일/ })).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => scrollY)).toBeGreaterThan(300);
});

test('오프라인 출석 저장 안내는 주보로 옮겨도 유지된다', async ({ page, context }) => {
  await loginAsEmu(page, ADMIN, '관리자');
  await page.getByRole('tab', { name: '출석' }).click();
  const student = page.getByRole('button', { name: /김하늘/ });
  await expect(student).toHaveAttribute('aria-pressed', 'false');
  await context.setOffline(true);
  const pending = page.getByText('지금은 오프라인이에요. 연결되면 저장돼요', { exact: true });
  await student.click();
  await expect(pending).toBeVisible();
  const other = page.getByRole('tab', { name: '주보' });
  await other.click();
  await expect(other).toHaveAttribute('aria-selected', 'true');
  await expect(pending).toBeVisible();
  await context.setOffline(false);
  await expect(pending).toHaveCount(0);
});
