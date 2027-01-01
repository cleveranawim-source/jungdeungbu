import { expect, test } from '@playwright/test';
import { collection, deleteDoc, doc, getDocs, setDoc } from 'firebase/firestore';
import { addDays, nearestSunday, toDateId } from '../../src/lib/dates';
import { closeVisitors, expectToast, loginAsEmu, openVisitor } from './helpers';
import { clear, seed, seedAdmin } from './seed';

const ADMIN = 'admin@example.com';

test.afterEach(closeVisitors);

test.beforeEach(async () => {
  await clear();
  await seedAdmin(ADMIN);
});

test('관리자가 반·학생을 만들고, 학생 줄에는 개인 링크·QR이 없다', async ({ page }) => {
  await loginAsEmu(page, ADMIN, '관리자');

  // 관리 → 반·관리자 → 반 추가 '1반'
  await page.getByRole('tab', { name: '관리' }).click();
  await page.getByRole('link', { name: /^반·관리자/ }).click();
  await page.getByLabel('반 이름').fill('1반');
  await page.getByRole('button', { name: '반 추가' }).click();
  await expectToast(page, '반을 추가했어요');
  await expect(page.getByRole('button', { name: /^1반/ })).toBeVisible();
  // 같은 이름의 반은 또 만들 수 없다(일괄 등록에서 어느 반인지 알 수 없게 된다)
  await page.getByLabel('반 이름').fill(' 1반 ');
  await page.getByRole('button', { name: '반 추가' }).click();
  await expect(page.getByText('같은 이름의 반이 이미 있어요')).toBeVisible();
  await expect(page.getByRole('button', { name: /^1반/ })).toHaveCount(1);
  await page.getByLabel('반 이름').fill('');

  // 관리 → 학생 명단 → 추가 '김하늘' 1반 03-05
  await page.getByRole('link', { name: '관리 메뉴' }).click();
  await page.getByRole('link', { name: /^학생 명단/ }).click();
  await page.getByLabel('학생 이름').fill('김하늘');
  await page.getByLabel('반', { exact: true }).selectOption({ label: '1반' });
  await page.getByLabel('생일').fill('03-05');
  await page.getByRole('button', { name: '학생 추가' }).click();
  await expectToast(page, '김하늘 학생을 추가했어요');

  // 방금 추가한 학생 행이 열려 있다. 누구나 같은 주소로 들어오므로 개인 링크·QR은 없다
  const row = page.getByRole('button', { name: /^김하늘/ });
  await expect(row).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('form', { name: '김하늘 정보 고치기' })).toBeVisible();
  await expect(page.getByRole('button', { name: /링크|QR/ })).toHaveCount(0);
  await expect(page.getByLabel('학생 링크')).toHaveCount(0);
  await expect(page.getByText(/QR/)).toHaveCount(0);
});

test('초대 없는 계정은 안내 화면', async ({ page }) => {
  await loginAsEmu(page, 'nobody@example.com', '아무개', { expectTabBar: false });
  await expect(page.getByText('관리자로 초대되지 않은 계정이에요')).toBeVisible();
  await expect(page.getByRole('link', { name: '주보 보기' })).toHaveAttribute('href', '#/');
  await expect(page.getByText('nobody@example.com')).toBeVisible();
  await expect(page.getByRole('tablist')).toHaveCount(0);
  await page.getByRole('button', { name: '로그아웃' }).click();
  await expect(page.getByRole('button', { name: '에뮬레이터 로그인' })).toBeVisible();
});

test('일괄 등록 미리보기, 명단에서 빼기', async ({ page }) => {
  await seed((db) => setDoc(doc(db, 'classes/classA'), { name: '1반', grade: 1, order: 1 }));
  await loginAsEmu(page, ADMIN, '관리자');
  await page.goto('#/t/admin/roster');

  await page.getByLabel('명단 붙여 넣기').fill('이바다, 1반, 0412\n박구름, 2반, 05-01\n최별\t1반');
  await expect(page.getByText("2줄: 반 '2반'을(를) 찾을 수 없어요")).toBeVisible();
  await page.getByRole('button', { name: '2명 등록' }).click();
  await expectToast(page, '2명을 등록했어요');
  await expect(page.getByRole('button', { name: /^이바다/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /^최별/ })).toBeVisible();

  // 명단에서 빼기: 확인 뒤 목록에서 빠진다
  await page.getByRole('button', { name: /^최별/ }).click();
  await page.getByRole('button', { name: '명단에서 빼기', exact: true }).click();
  await page.getByRole('button', { name: '취소' }).click();
  await expect(page.getByRole('button', { name: /^최별/ })).toBeVisible();
  await page.getByRole('button', { name: '명단에서 빼기', exact: true }).click();
  await page.getByRole('group').getByRole('button', { name: '명단에서 빼기' }).click();
  await expectToast(page, '최별 학생을 명단에서 뺐어요');
  await expect(page.getByRole('button', { name: /^최별/ })).toHaveCount(0);
});

test('초대는 관리자뿐이고, 초대받은 분은 로그인하면 출석과 관리까지 연다', async ({ page }) => {
  await seed((db) => setDoc(doc(db, 'classes/classA'), { name: '1반', grade: 1, order: 1 }));
  await loginAsEmu(page, ADMIN, '관리자');
  await page.goto('#/t/admin/classes');

  const invite = page.getByRole('form', { name: '관리자 초대' });
  // 역할·담당 반을 고르는 칸은 없다: 로그인하는 사람은 모두 관리자다
  await expect(invite.getByRole('radio')).toHaveCount(0);
  await expect(invite.getByRole('checkbox')).toHaveCount(0);
  await invite.getByLabel('이메일').fill('Chongmu@Example.com');
  await invite.getByLabel('이름', { exact: true }).fill('한총무');
  await invite.getByRole('button', { name: '관리자로 초대하기' }).click();
  await expectToast(page, '초대했어요');
  await expect(page.getByText('chongmu@example.com')).toBeVisible();
  // 같은 이메일을 또 초대하지 않는다
  await invite.getByLabel('이메일').fill('chongmu@example.com');
  await invite.getByLabel('이름', { exact: true }).fill('한총무');
  await invite.getByRole('button', { name: '관리자로 초대하기' }).click();
  await expect(invite.getByText('이미 초대한 이메일이에요. 아래 목록에서 고쳐 주세요')).toBeVisible();

  await page.getByRole('link', { name: '관리 메뉴', exact: true }).click();
  await page.getByRole('button', { name: '로그아웃' }).click();
  // 로그아웃은 캐시를 지우고 화면을 새로 불러온다: 로그인 화면이 다시 뜬 뒤 다른 계정으로
  await expect(page.getByRole('button', { name: '에뮬레이터 로그인' })).toBeVisible();
  await loginAsEmu(page, 'chongmu@example.com', '한총무');
  await expect(page.getByRole('tablist', { name: '관리자 메뉴' }).getByRole('tab')).toHaveText(['주보', '출석', '관리']);
  await page.getByRole('tab', { name: '출석' }).click();
  await expect(page.getByRole('button', { name: /1반 학생 자세히/ })).toBeVisible();
  await page.goto('#/t/admin');
  await expect(page.getByRole('link', { name: /^주보 작성/ })).toBeVisible();
});

test('예전에 초대한 반 선생님 계정은 「권한 없음」으로 보이고, 관리자로 올리면 들어온다', async ({ page }) => {
  await seed(async (db) => {
    await setDoc(doc(db, 'invites', 'old@example.com'), { name: '고하늘', role: 'teacher', classIds: [] });
    await setDoc(doc(db, 'teachers', 'oldUid'), { email: 'old@example.com', name: '고하늘', role: 'teacher', classIds: [] });
  });
  await loginAsEmu(page, ADMIN, '관리자');
  await page.goto('#/t/admin/classes');
  const row = page.getByRole('button', { name: /^고하늘/ });
  await expect(row).toContainText('권한 없음');
  await row.click();
  const form = page.getByRole('form', { name: '고하늘 선생님 고치기' });
  await expect(form.getByRole('radio', { name: '권한 없음' })).toBeChecked();
  await expect(form.getByText('로그인해도 할 수 있는 일이 없어요')).toBeVisible();
  await form.getByRole('radio', { name: '관리자' }).check();
  await form.getByRole('button', { name: '저장' }).click();
  await expectToast(page, '저장했어요');
  await expect(page.getByRole('button', { name: /^고하늘/ })).toContainText('관리자');
  await expect(page.getByRole('button', { name: /^고하늘/ })).not.toContainText('권한 없음');
});

test('학생 이름·생일을 고치면 명단에 바로 보이고, 로그인 없는 화면에는 학생 이름이 없다', async ({ page, browser }) => {
  const TOKEN = 'rosterRenameToken_0001'; // 22자
  await seed(async (db) => {
    await setDoc(doc(db, 'classes/classA'), { name: '1반', grade: 1, order: 1 });
    await setDoc(doc(db, 'students', TOKEN), {
      name: '김하늘', classId: 'classA', birthday: '03-05', active: true, streak: 0, lastPresent: null,
    });
  });
  await loginAsEmu(page, ADMIN, '관리자');
  await page.goto('#/t/admin/roster');
  await page.getByRole('button', { name: /^김하늘/ }).click();
  const form = page.getByRole('form', { name: '김하늘 정보 고치기' });
  const save = form.getByRole('button', { name: '저장' });
  await expect(save).toBeDisabled(); // 바뀐 게 없으면 누를 수 없다

  // 추가 폼과 같은 검사
  await form.getByLabel('이름').fill('  ');
  await form.getByLabel('생일').fill('13-01');
  await save.click();
  await expect(form.getByText('이름을 적어 주세요')).toBeVisible();
  await expect(form.getByText('월-일로 적어 주세요 (예: 03-05)')).toBeVisible();

  await form.getByLabel('이름').fill('김하람');
  await form.getByLabel('생일').fill('0412');
  await save.click();
  await expectToast(page, '저장했어요');
  await expect(page.getByRole('button', { name: /^김하람/ })).toContainText('생일 4월 12일');

  // 예전 개인 링크로 들어와도 공통 화면이 열리고, 학생 이름·생일은 어디에도 없다
  const { page: visitor } = await openVisitor(browser, '#/');
  await expect(visitor.getByRole('tablist', { name: '메뉴' })).toBeVisible();
  await expect(visitor.getByRole('tab', { name: '이번 주' })).toHaveAttribute('aria-selected', 'true');
  await visitor.getByRole('tab', { name: '우리 반' }).click();
  await expect(visitor.getByText('이번 주 명단이 아직 없어요')).toBeVisible();
  await expect(visitor.getByText(/김하람|김하늘|4월 12일/)).toHaveCount(0);
});

test('새 친구로 등록한 학생은 처음 출석한 주의 주보에 올라간다', async ({ page }) => {
  const lastSunday = toDateId(addDays(nearestSunday(new Date()), -7));
  await seed(async (db) => {
    await setDoc(doc(db, 'classes', 'classA'), { name: '1반', grade: 1, order: 1 });
  });
  await loginAsEmu(page, ADMIN, '관리자');
  await page.goto('#/t/admin/roster');

  const add = page.getByRole('form', { name: '학생 추가' });
  const check = add.getByRole('checkbox', { name: '새 친구로 맞이해요' });
  await expect(check).not.toBeChecked();
  await add.getByLabel('학생 이름').fill('새봄');
  await check.check();
  await add.getByRole('button', { name: '학생 추가' }).click();
  await expectToast(page, '새봄 학생을 추가했어요');
  await expect(page.getByRole('button', { name: /^새봄/ })).toContainText('새 친구');
  await expect(check).not.toBeChecked(); // 추가 뒤 다시 꺼진다

  await seed(async (db) => {
    const snap = await getDocs(collection(db, 'students'));
    const token = snap.docs.find((d) => d.data().name === '새봄')!.id;
    await setDoc(doc(db, 'students', token, 'attendance', lastSunday), {
      date: lastSunday, present: true, by: 'seed', at: new Date(),
    });
  });

  await page.getByRole('link', { name: '관리 메뉴' }).click();
  await page.getByRole('link', { name: /^주보 작성/ }).click();
  await page.getByRole('button', { name: '출석·새 친구·생일 불러오기' }).click();
  await expectToast(page, '주일 출석을 불러왔어요');
  await expect(page.locator('#editor-extras').getByLabel('새 친구', { exact: true })).toHaveValue('새봄');
});

test('새 친구 표시는 나중에 끄고 켤 수 있다', async ({ page }) => {
  await seed(async (db) => {
    await setDoc(doc(db, 'classes', 'classA'), { name: '1반', grade: 1, order: 1 });
    await setDoc(doc(db, 'students', 'testStudentToken_00071'), {
      name: '새봄', classId: 'classA', birthday: null, active: true, streak: 0, lastPresent: null, newcomer: true,
    });
  });
  await loginAsEmu(page, ADMIN, '관리자');
  await page.goto('#/t/admin/roster');
  const row = page.getByRole('button', { name: /^새봄/ });
  await expect(row).toContainText('새 친구');
  await row.click();
  const form = page.getByRole('form', { name: '새봄 정보 고치기' });
  const check = form.getByRole('checkbox', { name: '새 친구로 맞이해요' });
  await expect(check).toBeChecked();
  await expect(form.getByRole('button', { name: '저장' })).toBeDisabled();
  await check.uncheck();
  await form.getByRole('button', { name: '저장' }).click();
  await expectToast(page, '저장했어요');
  await expect(page.getByRole('button', { name: /^새봄/ })).not.toContainText('새 친구');

  await page.reload();
  await expect(page.getByRole('button', { name: /^새봄/ })).not.toContainText('새 친구');
  await page.getByRole('button', { name: /^새봄/ }).click();
  await expect(page.getByRole('form', { name: '새봄 정보 고치기' }).getByRole('checkbox', { name: '새 친구로 맞이해요' })).not.toBeChecked();

  // 다시 켜면 meta 에 돌아온다
  await page.getByRole('form', { name: '새봄 정보 고치기' }).getByRole('checkbox', { name: '새 친구로 맞이해요' }).check();
  await page.getByRole('form', { name: '새봄 정보 고치기' }).getByRole('button', { name: '저장' }).click();
  await expectToast(page, '저장했어요');
  await expect(page.getByRole('button', { name: /^새봄/ })).toContainText('새 친구');
});

for (const width of [360, 1280]) {
  test(`반 선택 칸은 인원을 보여 주고 선택한 반과 전체를 오간다 (${width}px)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    const classIds = ['compactClassA', 'compactClassB', 'compactClassC'];
    await seed(async (db) => {
      for (const [index, id] of classIds.entries()) {
        await setDoc(doc(db, 'classes', id), { name: `${index + 1}반`, grade: 1, order: index });
      }
      for (const [index, name] of ['고하람', '문새봄', '서가온'].entries()) {
        await setDoc(doc(db, 'students', `compactStudent${String(index).padStart(8, '0')}`), {
          name, classId: classIds[index === 2 ? 1 : 0], birthday: null,
          active: true, streak: 0, lastPresent: null,
        });
      }
    });
    await loginAsEmu(page, ADMIN, '관리자');
    await page.goto('#/t/admin/roster');
    const picker = page.getByRole('combobox', { name: '반 보기', exact: true });
    const rows = page.getByRole('list', { name: '학생 목록' }).getByRole('button');
    await expect(picker).toHaveValue('0');
    await expect(picker.locator('option')).toHaveText(['전체 · 3명', '1반 · 2명', '2반 · 1명', '3반 · 0명']);
    await expect(rows).toHaveCount(3);
    const opened = page.getByRole('button', { name: /^고하람/ });
    await opened.click();
    await expect(opened).toHaveAttribute('aria-expanded', 'true');
    await picker.selectOption('1');
    // 같은 학생이 남는 반으로 바꿔도 열린 줄은 접힌다.
    await expect(opened).toHaveAttribute('aria-expanded', 'false');
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0)).toContainText('고하람');
    await expect(rows.nth(1)).toContainText('문새봄');
    await expect(page.getByRole('heading', { name: '1반 2명', exact: true })).toBeVisible();
    await picker.selectOption('2');
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText('서가온');
    await picker.selectOption('3');
    await expect(rows).toHaveCount(0);
    await expect(page.getByText('이 반에는 아직 학생이 없어요. 아래에서 추가해 주세요.')).toBeVisible();
    await picker.selectOption('0');
    await expect(rows).toHaveCount(3);
    for (const id of classIds) expect(await page.locator('body').innerHTML()).not.toContain(id);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test('다시 불러온 반 목록에서 선택한 반이 없어지면 선택 칸과 학생 목록 모두 전체로 돌아간다', async ({ page }) => {
  const token = 'compactStudent00000000';
  await seed(async (db) => {
    await setDoc(doc(db, 'classes/removedClass'), { name: '1반', grade: 1, order: 1 });
    await setDoc(doc(db, 'classes/remainingClass'), { name: '2반', grade: 1, order: 2 });
    for (const [id, name, classId] of [
      [token, '고하람', 'removedClass'],
      ['compactStudent00000001', '문새봄', 'remainingClass'],
    ]) {
      await setDoc(doc(db, 'students', id), { name, classId, birthday: null, active: true, streak: 0, lastPresent: null });
    }
  });
  await loginAsEmu(page, ADMIN, '관리자');
  await page.goto('#/t/admin/roster');
  const picker = page.getByRole('combobox', { name: '반 보기', exact: true });
  await picker.selectOption('1');
  await page.getByRole('button', { name: /^고하람/ }).click();
  // 다른 관리자가 반을 정리한 뒤, 이 화면의 저장으로 자료를 다시 불러오는 상황.
  await seed(async (db) => {
    await setDoc(doc(db, 'students', token), { classId: 'remainingClass' }, { merge: true });
    await deleteDoc(doc(db, 'classes/removedClass'));
  });
  const form = page.getByRole('form', { name: '고하람 정보 고치기' });
  await form.getByLabel('생일').fill('03-05');
  await form.getByRole('button', { name: '저장', exact: true }).click();
  await expectToast(page, '저장했어요');
  await expect(picker.locator('option')).toHaveText(['전체 · 2명', '2반 · 2명']);
  await expect(picker).toHaveValue('0');
  await expect(page.getByRole('heading', { name: '학생 2명', exact: true })).toBeVisible();
  const list = page.getByRole('list', { name: '학생 목록' });
  await expect(list.getByRole('button', { name: /^고하람/ })).toBeVisible();
  await expect(list.getByRole('button', { name: /^문새봄/ })).toBeVisible();
  await expect(page.getByRole('combobox', { name: '반', exact: true }).locator('option:checked')).toHaveText('2반');
  for (const id of ['removedClass', 'remainingClass']) expect(await page.locator('body').innerHTML()).not.toContain(id);
});

test('작은 화면의 추가 바로가기와 마지막 학생을 펼쳤을 때 첫 입력칸 위치', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await seed(async db => {
    await setDoc(doc(db, 'classes', 'groupA'), { name: '1반', grade: 1, order: 1 });
    for (let i = 0; i < 12; i++) {
      await setDoc(doc(db, 'students', 'mobileStudent' + String(i).padStart(9, '0')), {
        name: '견본' + i, classId: 'groupA', birthday: null, active: true, streak: 0, lastPresent: null,
      });
    }
  });
  await loginAsEmu(page, ADMIN, '관리자');
  await page.goto('#/t/admin/classes');
  await page.getByRole('link', { name: '새 반으로 이동' }).click();
  await expect(page.getByRole('form', { name: '새 반' })).toBeFocused();
  await page.getByRole('link', { name: '관리자 초대로 이동' }).click();
  await expect(page.getByRole('form', { name: '관리자 초대' })).toBeFocused();
  await page.goto('#/t/admin/roster');
  const last = page.getByRole('list', { name: '학생 목록' }).locator('button[aria-expanded]').last();
  await last.evaluate(el => el.scrollIntoView({ block: 'end' }));
  await last.focus();
  await last.press('Enter');
  await expect(last).toBeFocused();
  const name = page.getByRole('form', { name: /정보 고치기/ }).getByLabel('이름');
  await expect(name).toBeInViewport({ ratio: 1 });
  const box = (await name.boundingBox())!;
  expect(box.y + box.height).toBeLessThan((await page.getByRole('navigation').boundingBox())!.y);
  await page.getByRole('link', { name: '학생 등록으로 이동' }).click();
  await expect(page.locator('#new-student')).toBeFocused();
});
