// 관리 → 주보 작성의 새 칸: 호수·인도자·여는 말씀·일어서기·다음 주 예배위원,
// 그리고 "출석·새 친구·생일 불러오기"로 채운 뒤 손으로 고치는 카드. 저장한 값이 정본이다.
import { expect, test, type Page } from '@playwright/test';
import { doc, setDoc } from 'firebase/firestore';
import { addDays, nearestSunday, toDateId } from '../../src/lib/dates';
import { storyPage, closeVisitors, expectToast, loginAsEmu, openVisitor, openTab } from './helpers';
import { clear, readRaw, seed, seedAdmin } from './seed';

const ADMIN = 'admin@example.com';
const CLASS_ID = 'classA';
const TOKEN_GA = 'testStudentToken_00051'; // 22자
const TOKEN_NA = 'testStudentToken_00052';
const TOKEN_NEW = 'testStudentToken_00053';

// 앱과 같은 규칙으로 "이번 주" 주일을 잡는다
const SUNDAY = nearestSunday(new Date());
const THIS_SUNDAY = toDateId(SUNDAY);
const LAST_SUNDAY = toDateId(addDays(SUNDAY, -7));
const BIRTHDAY = `${THIS_SUNDAY.slice(5, 7)}-20`; // 이번 주보 달의 20일

const NUMBER_ERROR = '0 이상의 숫자로, 출석은 전체보다 많을 수 없어요';

test.afterEach(closeVisitors);

test.beforeEach(async () => {
  await clear();
  await seedAdmin(ADMIN);
  await seed(async (db) => {
    await setDoc(doc(db, 'classes', CLASS_ID), { name: '1-1', grade: 1, order: 1 });
    const student = { classId: CLASS_ID, birthday: null, active: true, streak: 0, lastPresent: null };
    await setDoc(doc(db, 'students', TOKEN_GA), { ...student, name: '가' });
    await setDoc(doc(db, 'students', TOKEN_NA), { ...student, name: '나' });
    await setDoc(doc(db, 'students', TOKEN_NEW), { ...student, name: '새봄', newcomer: true, birthday: BIRTHDAY });
    const mark = (token: string, present: boolean) => setDoc(doc(db, 'students', token, 'attendance', LAST_SUNDAY), {
      date: LAST_SUNDAY, present, by: 'seed', at: new Date(),
    });
    await mark(TOKEN_GA, true);
    await mark(TOKEN_NA, false);
    await mark(TOKEN_NEW, true);
    await setDoc(doc(db, 'bulletins', LAST_SUNDAY), {
      date: LAST_SUNDAY, order: [{ type: '설교', title: '', detail: '' }], hymns: [], scripture: '', sermonTitle: '',
      published: true, updatedBy: 'seed', updatedAt: new Date(),
      issue: '2026-41호', leader: '', opening: { text: '', ref: '' }, nextServers: [], attendance: null,
    });
  });
});

async function openEditor(page: Page): Promise<void> {
  await loginAsEmu(page, ADMIN, '관리자');
  await page.getByRole('tab', { name: '관리' }).click();
  await page.getByRole('link', { name: /^주보 작성/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: '주보 작성' })).toBeVisible();
}

async function loadExtras(page: Page): Promise<void> {
  await page.getByRole('button', { name: '출석·새 친구·생일 불러오기' }).click();
  await expectToast(page, '주일 출석을 불러왔어요');
}

test('새 주보: 종이 주보 순서와 다음 호수로 시작한다', async ({ page }) => {
  await openEditor(page);
  await expect(page.getByRole('textbox', { name: '호수', exact: true })).toHaveValue('2026-42호');
  await expect(page.locator('#editor-order [data-order-summary]')).toHaveCount(12);
  await expect(page.getByLabel('2번 일어서서', { exact: true })).toBeChecked();
  await expect(page.getByLabel('1번 일어서서', { exact: true })).not.toBeChecked();
  // 자동으로 불러오지 않는다(버튼만)
  await expect(page.locator('#editor-extras').getByLabel('새 친구', { exact: true })).toHaveCount(1);
  await expect(page.locator('#editor-extras').getByLabel('새 친구', { exact: true })).toHaveValue('');
  await expect(page.getByLabel('1학년 1반 출석')).toHaveCount(0);
});

test('불러오기 → 고치기 → 게시하면 학생에게 보인다', async ({ page, browser }) => {
  await openEditor(page);
  await page.getByLabel('인도자').fill('정한결 선생님');
  await page.getByLabel('여는 말씀').fill('하나님은 영이시니 예배하는 자가 영과 진리로 예배할지니라');
  await page.getByLabel('말씀 출처').fill('요 4:24');
  await page.getByRole('button', { name: /예배위원 고치기/ }).click();
  await page.getByRole('button', { name: '예배위원 추가' }).click();
  await page.getByLabel('1번 맡은 일', { exact: true }).fill('인도');
  await page.getByLabel('1번 이름', { exact: true }).fill('한가람 학생');

  await loadExtras(page);
  await expect(page.getByLabel('1학년 1반 출석')).toHaveValue('2');
  await expect(page.getByLabel('1학년 1반 전체')).toHaveValue('3');
  await expect(page.locator('#editor-extras').getByLabel('새 친구', { exact: true })).toHaveValue('새봄');
  await expect(page.locator('#editor-extras').getByLabel('이번 달 생일', { exact: true })).toHaveValue(new RegExp('새봄'));
  await page.getByLabel('교사 출석').fill('13');
  await page.getByLabel('교사 전체').fill('15');

  await page.getByRole('button', { name: '게시', exact: true }).click();
  await page.getByRole('button', { name: '지금 게시하기', exact: true }).click();
  await expectToast(page, '게시했어요');

  // 누구나 읽는 주보 문서에는 반 이름·인원만 — 반 ID(그 반 기도 제목을 여는 열쇠)는 없다
  const saved = JSON.stringify(await readRaw(`bulletins/${THIS_SUNDAY}`));
  expect(saved).toContain('"name":"1-1"');
  expect(saved).not.toContain(CLASS_ID);
  expect(saved).not.toContain('classId');

  // 반별 명단은 게시할 때 덧붙임 문서에 복사된다: 이름과 출석 표시뿐, 반 ID·학생 고유 번호는 없다
  const members = await readRaw(`bulletins/${THIS_SUNDAY}/members/main`);
  expect(members?.roster).toEqual({
    sunday: LAST_SUNDAY,
    classes: [{ name: '1-1', teachers: [], students: [
      { name: '가', present: true }, { name: '새봄', present: true }, { name: '나', present: false },
    ] }],
  });
  expect(members?.offerings).toBeNull();
  for (const secret of [CLASS_ID, TOKEN_GA, TOKEN_NA, TOKEN_NEW]) expect(JSON.stringify(members)).not.toContain(secret);

  const { page: student } = await openVisitor(browser, '#/');
  await expect(await storyPage(student, 'opening')).toContainText('요 4:24');
  await expect(await storyPage(student, 'order')).toContainText('인도 정한결 선생님');
  await expect(await storyPage(student, 'servers')).toContainText('한가람 학생');
  const attendance = await storyPage(student, 'attendance');
  await expect(attendance).toContainText('학생 3명 가운데');
  await expect(attendance.locator('strong')).toHaveText('2명');
  await expect(attendance).toContainText('교사 13 / 15명');
  const roster = await storyPage(student, 'roster');
  await expect(roster.getByRole('list', { name: '1학년 1반 학생' }).getByRole('listitem')).toHaveText(['가 출석', '새봄 출석', '나']); // 종이 주보처럼 온 학생을 앞에
  await expect((await storyPage(student, 'newfriends')).getByRole('list', { name: '새 친구' })).toContainText('새봄');
  await expect(await storyPage(student, 'birthdays')).toContainText('새봄');
});

test('숫자가 틀리면 저장하지 않고 그 칸에 알려 준다', async ({ page }) => {
  await openEditor(page);
  await loadExtras(page);
  const present = page.getByLabel('1학년 1반 출석');
  await page.getByRole('button', { name: /반별 인원 고치기/ }).click();
  await present.fill('9'); // 전체 3보다 많다

  await page.getByRole('button', { name: '초안 저장', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: '출석 인원을 확인해 주세요 — 고칠 곳으로' })).toBeVisible();
  await expect(page.getByText(NUMBER_ERROR)).toBeVisible();
  await expect(present).toHaveAttribute('aria-invalid', 'true');
  await expect(present).toBeFocused();
  await page.getByRole('button', { name: /반별 인원 고치기/ }).click();
  await expect(page.getByLabel('1학년 1반 출석', { exact: true })).toBeHidden();
  await page.getByRole('button', { name: '출석 인원을 확인해 주세요 — 고칠 곳으로' }).click();
  await expect(present).toBeFocused();
  await expect(page.getByText('새 주보', { exact: true })).toBeVisible(); // 저장 안 됨

  await present.fill('2');
  await page.getByLabel('교사 출석').fill('열');
  await page.getByRole('button', { name: '초안 저장', exact: true }).click();
  await expect(page.getByText(NUMBER_ERROR)).toBeVisible();
  await expect(page.getByLabel('교사 출석')).toHaveAttribute('aria-invalid', 'true');
  await expect(present).not.toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByText('새 주보', { exact: true })).toBeVisible();

  // 반 칸을 둘 다 비우면 0/0 으로 저장하지 않고 오류(빼려면 "출석 지우기")
  await page.getByLabel('교사 출석').fill('');
  await present.fill('');
  await page.getByLabel('1학년 1반 전체').fill('');
  await page.getByRole('button', { name: '초안 저장', exact: true }).click();
  await expect(page.getByText(NUMBER_ERROR)).toBeVisible();
  await expect(page.getByText('새 주보', { exact: true })).toBeVisible();

  // 생일 줄 모양이 틀려도 막는다
  await present.fill('2');
  await page.getByLabel('1학년 1반 전체').fill('3');
  await page.getByRole('button', { name: /새 친구·생일 고치기/ }).click();
  await page.locator('#editor-extras').getByLabel('이번 달 생일', { exact: true }).fill('새봄 생일');
  await page.getByRole('button', { name: '초안 저장', exact: true }).click();
  await expect(page.getByText('한 줄에 "11-20 이름"처럼 적어 주세요')).toBeVisible();
  await expect(page.getByText(NUMBER_ERROR)).toHaveCount(0);
  await expect(page.getByText('새 주보', { exact: true })).toBeVisible();

  // 교사 칸은 둘 다 비우면 빼고 저장한다
  await page.locator('#editor-extras').getByLabel('이번 달 생일', { exact: true }).fill(`${BIRTHDAY} 새봄`);
  await page.getByRole('button', { name: '초안 저장', exact: true }).click();
  await expectToast(page, '초안을 저장했어요');
  await expect(page.getByText('한 줄에 "11-20 이름"처럼 적어 주세요')).toHaveCount(0);
  await expect(page.getByText('새 주보', { exact: true })).toHaveCount(0);
});

test('다시 열어도 그대로이고, 출석 지우기로 뺄 수 있다', async ({ page, browser }) => {
  await openEditor(page);
  await page.getByLabel('인도자').fill('정한결 선생님');
  await page.getByRole('button', { name: /^1번 .* 편집$/ }).click();
  await page.getByLabel('1번 일어서서', { exact: true }).check();
  await page.getByRole('button', { name: /예배위원 고치기/ }).click();
  await page.getByRole('button', { name: '예배위원 추가' }).click();
  await page.getByLabel('1번 맡은 일', { exact: true }).fill('인도');
  await page.getByLabel('1번 이름', { exact: true }).fill('한가람 학생');
  await loadExtras(page);
  await page.getByRole('button', { name: '게시', exact: true }).click();
  await page.getByRole('button', { name: '지금 게시하기', exact: true }).click();
  await expectToast(page, '게시했어요');

  await page.reload();
  await expect(page.locator('#editor-extras').getByLabel('새 친구', { exact: true })).toHaveValue('새봄');
  await expect(page.getByLabel('1학년 1반 출석')).toHaveValue('2');
  await expect(page.getByLabel('인도자')).toHaveValue('정한결 선생님');
  await expect(page.getByRole('textbox', { name: '호수', exact: true })).toHaveValue('2026-42호');
  await expect(page.getByLabel('1번 일어서서', { exact: true })).toBeChecked();
  await expect(page.getByLabel('1번 이름', { exact: true })).toHaveValue('한가람 학생');
  await expect(page.locator('#editor-extras').getByLabel('이번 달 생일', { exact: true })).toHaveValue(`${BIRTHDAY} 새봄`);
  await expect(page.getByText('저장된 내용과 같아요')).toBeVisible(); // 다시 열어도 바뀐 것이 없다

  await page.getByRole('button', { name: '출석 지우기' }).click();
  await expect(page.getByLabel('1학년 1반 출석')).toHaveCount(0);
  await page.getByRole('button', { name: '게시', exact: true }).click();
  await page.getByRole('button', { name: '지금 게시하기', exact: true }).click();
  await expectToast(page, '게시했어요');

  // 출석을 지우면 반별 명단도 함께 빠지고, 새 친구만 남는다
  expect((await readRaw(`bulletins/${THIS_SUNDAY}/members/main`))?.roster).toBeNull();
  const { page: student } = await openVisitor(browser, '#/');
  await expect((await storyPage(student, 'newfriends')).getByRole('list', { name: '새 친구' })).toContainText('새봄');
  await openTab(student, '우리 반');
  await expect(student.getByText('이번 주 명단이 아직 없어요')).toBeVisible();
  await expect(student.locator('[data-part="roster"], [data-part="attendance"]')).toHaveCount(0);
  await expect(await storyPage(student, 'order')).toContainText('인도 정한결 선생님');
});

// 이 기능 전에 게시된 주보(출석 숫자만 있고 반별 명단이 없는 것)는 그대로 둔다:
// 오타를 고쳐 다시 게시해도 학생 이름이 새로 실리지 않고, 「불러오기」를 눌러야 실린다.
test('이미 게시된 주보를 다시 게시해도 반별 명단이 저절로 붙지 않는다', async ({ page }) => {
  await seed(async (db) => {
    await setDoc(doc(db, 'bulletins', THIS_SUNDAY), {
      date: THIS_SUNDAY, order: [{ type: '설교', title: '', detail: '' }], hymns: [], scripture: '', sermonTitle: '',
      published: true, updatedBy: 'seed', updatedAt: new Date(),
      issue: '2026-42호', leader: '', opening: { text: '', ref: '' }, nextServers: [],
      attendance: {
        sunday: LAST_SUNDAY, classes: [{ name: '1학년 1반', present: 2, total: 3 }],
        students: { present: 2, total: 3 }, teachers: null,
      },
    });
    await setDoc(doc(db, 'bulletins', THIS_SUNDAY, 'members', 'main'), { newFriends: [], birthdays: [] });
  });
  await openEditor(page);
  await expect(page.locator('[data-roster-note]')).toContainText('이 주보에는 반별 명단이 없어요. 「불러오기」를 눌러야');
  await page.getByLabel('인도자').fill('정한결 선생님');
  await page.getByRole('button', { name: '게시', exact: true }).click();
  await expect(page.locator('[data-confirm-action]')).toHaveText(/누구나 보는 주보에 바로 올라가요\. 게시할까요\?/);
  await page.getByRole('button', { name: '지금 게시하기', exact: true }).click();
  await expectToast(page, '게시했어요');
  expect((await readRaw(`bulletins/${THIS_SUNDAY}/members/main`))?.roster ?? null).toBeNull();

  // 불러오면 게시 전에 몇 명의 이름이 실리는지 알린다
  await loadExtras(page);
  await page.getByRole('button', { name: '게시', exact: true }).click();
  await expect(page.locator('[data-confirm-action]')).toContainText('반별 명단(학생 3명의 이름과 출석 표시)도 함께 실려요.');
  await page.getByRole('button', { name: '지금 게시하기', exact: true }).click();
  await expectToast(page, '게시했어요');
  expect((await readRaw(`bulletins/${THIS_SUNDAY}/members/main`))?.roster).toMatchObject({ sunday: LAST_SUNDAY, classes: [{ name: '1-1' }] });
});

test('지난 주 가져오기는 순서·찬양만, 기본 순서는 일어서기를 포함해 다음 새 주보에 남는다', async ({ page }) => {
  await seed(db => setDoc(doc(db, 'bulletins', LAST_SUNDAY), {
    order: [{ type: '기도', title: '지난 기도', detail: '서로운', standing: true }], hymns: ['지난 찬양'],
    scripture: '지난 본문', sermonTitle: '지난 제목', leader: '지난 인도자',
  }, { merge: true }));
  await openEditor(page);
  await page.getByLabel('설교 제목').fill('이번 제목');
  await page.getByLabel('인도자').fill('이번 인도자');
  await page.getByRole('button', { name: '지난 주에서 가져오기', exact: true }).click();
  await expect(page.getByLabel('1번 순서 이름', { exact: true })).toHaveValue('기도');
  await expect(page.getByLabel('1번 일어서서', { exact: true })).toBeChecked();
  await expect(page.getByLabel('찬양 1', { exact: true })).toHaveValue('지난 찬양');
  await expect(page.getByLabel('설교 제목')).toHaveValue('이번 제목');
  await expect(page.getByLabel('인도자')).toHaveValue('이번 인도자');
  const previousTemplate = await readRaw('settings/bulletinTemplate');
  await page.getByRole('button', { name: '기본 순서 저장', exact: true }).click();
  await expect(page.getByText(/다음 새 주보부터 이 1줄로/)).toBeVisible();
  await page.getByRole('group', { name: '기본 순서 저장', exact: true }).getByRole('button', { name: '취소' }).click();
  expect(await readRaw('settings/bulletinTemplate')).toEqual(previousTemplate);
  await page.getByRole('button', { name: '기본 순서 저장', exact: true }).click();
  await page.getByRole('button', { name: '기본 순서로 적용' }).click();
  await expectToast(page, '기본 순서를 저장했어요');
  await expect(page.getByRole('button', { name: '기본 순서 저장', exact: true })).toBeFocused();
  await page.getByRole('button', { name: '초안 저장', exact: true }).click();
  await expectToast(page, '초안을 저장했어요');
  await page.getByRole('group', { name: '주보 날짜' }).getByRole('button', { name: '다음 주일' }).click();
  await expect(page.getByText('새 주보', { exact: true })).toBeVisible();
  await expect(page.getByLabel('1번 순서 이름', { exact: true })).toHaveValue('기도');
  await expect(page.getByLabel('1번 일어서서', { exact: true })).toBeChecked();
  await expect(page.getByLabel('찬양 1', { exact: true })).toHaveValue('');
});
