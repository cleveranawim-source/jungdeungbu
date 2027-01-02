// 관리 → 선생님 생일: 적어 둔 생일이 주보의 「이번 달 생일」에 학생과 함께 실린다(docs/intent/teacher-birthdays.md).
// 이름·생일은 모두 꾸며 낸 것이다.
import { expect, test } from '@playwright/test';
import { collection, doc, getDocs, setDoc } from 'firebase/firestore';
import { addDays, nearestSunday, toDateId } from '../../src/lib/dates';
import { closeVisitors, expectToast, loginAsEmu, openVisitor, storyPage } from './helpers';
import { clear, readRaw, seed, seedAdmin } from './seed';

const ADMIN = 'admin@example.com';

// 앱과 같은 규칙으로 "이번 주" 주일을 잡는다
const SUNDAY = nearestSunday(new Date());
const THIS_SUNDAY = toDateId(SUNDAY);
const LAST_SUNDAY = toDateId(addDays(SUNDAY, -7));
const MONTH = THIS_SUNDAY.slice(5, 7);
const OTHER_MONTH = MONTH === '06' ? '07' : '06';

test.afterEach(closeVisitors);

test.beforeEach(async () => {
  await clear();
  await seedAdmin(ADMIN);
});

test('붙여 넣어 넣고, 한 분씩 더하고, 고치고, 지운다', async ({ page }) => {
  await loginAsEmu(page, ADMIN, '관리자');
  await page.getByRole('tab', { name: '관리' }).click();
  await page.getByRole('link', { name: /^선생님 생일/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: '선생님 생일' })).toBeVisible();
  await expect(page.getByText('아직 적어 둔 생일이 없어요')).toBeVisible();

  // 엑셀에서 복사한 줄: 전화번호 칸은 버리고, 태어난 해도 버린다
  const paste = page.getByLabel('명단 붙여 넣기');
  await paste.fill('한가람\t010-1234-5678\t79.03.05(+)\t1학년\t2반\n윤슬, 06-25 음력\n도담, 0712, 목사님\n마루, 3월 5일');
  await expect(page.getByText('넣을 생일 3명', { exact: true })).toBeVisible();
  await expect(page.getByText('고칠 줄 1개', { exact: true })).toBeVisible();
  // 생일 뒤의 담당 반 칸은 호칭으로 받지 않는다
  await expect(page.getByText('호칭으로 읽지 못한 칸은 넣지 않아요 (1줄)', { exact: true })).toBeVisible();
  await expect(page.getByText('4줄: 생일 형식이 맞지 않아요')).toBeVisible();
  const preview = page.getByRole('list', { name: '넣을 생일' });
  await expect(preview).toContainText('한가람 선생님3월 5일');
  await expect(preview).toContainText('도담 목사님7월 12일');
  await expect(preview).toContainText(/윤슬 선생님음력 6월 25일 · \d{4}년에는 \d+월 \d+일/);
  await page.getByRole('button', { name: '3명 넣기' }).click();
  await expectToast(page, '3명의 생일을 넣었어요');
  await expect(page.getByRole('heading', { name: '선생님 생일 3명' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^한가람 선생님/ })).toContainText('3월 5일');

  // 저장된 것은 이름·월-일·음력 여부·호칭뿐이다
  await expect
    .poll(async () => JSON.stringify(await readRawAll()))
    .not.toMatch(/1979|79\.|010|5678|학년|2반/);

  // 같은 명단을 다시 붙여 넣어도 겹쳐 들어가지 않는다
  await paste.fill('한가람, 03-05\n보미, 09-30');
  await expect(page.getByText('넣을 생일 1명', { exact: true })).toBeVisible();
  await expect(page.getByText('이미 있는 1명은 빼요', { exact: true })).toBeVisible();
  await paste.fill('');

  // 한 분 추가: 음력
  await page.getByLabel('선생님 이름').fill('보미');
  const add = page.getByRole('form', { name: '선생님 생일 추가' });
  await add.getByLabel('생일', { exact: true }).fill('13-01');
  await page.getByRole('button', { name: '생일 추가' }).click();
  await expect(page.getByText('월-일로 적어 주세요 (예: 03-05)')).toBeVisible();
  await add.getByLabel('생일', { exact: true }).fill('4/8');
  await add.getByLabel('음력 생일이에요').check();
  await page.getByRole('button', { name: '생일 추가' }).click();
  await expectToast(page, '보미 선생님 생일을 추가했어요');
  await expect(page.getByRole('button', { name: /^보미 선생님/ })).toContainText('음력 4월 8일');

  // 고치기: 호칭
  await page.getByRole('button', { name: /^한가람 선생님/ }).click();
  const edit = page.getByRole('form', { name: '한가람 선생님 생일 고치기' });
  await expect(edit.getByRole('radio', { name: '선생님' })).toBeChecked();
  await edit.getByRole('radio', { name: '부감님' }).click();
  await edit.getByRole('button', { name: '저장' }).click();
  await expectToast(page, '저장했어요');
  await expect(page.getByRole('button', { name: /^한가람 부감님/ })).toBeVisible();

  // 지우기
  await page.getByRole('button', { name: '생일 지우기', exact: true }).click();
  await page.getByRole('group').getByRole('button', { name: '지우기', exact: true }).click();
  await expectToast(page, '한가람 부감님 생일을 지웠어요');
  await expect(page.getByRole('button', { name: /^한가람/ })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: '선생님 생일 3명' })).toBeVisible();
});

/** staffBirthdays 에 든 문서를 통째로 읽는다(저장된 칸 확인용). */
async function readRawAll(): Promise<unknown[]> {
  const out: unknown[] = [];
  await seed(async (db) => {
    (await getDocs(collection(db, 'staffBirthdays'))).forEach((d) => out.push(d.data()));
  });
  return out;
}

test('주보 작성에서 불러오면 학생 생일과 함께 실리고, 게시하면 누구나 본다', async ({ page, browser }) => {
  await seed(async (db) => {
    await setDoc(doc(db, 'classes/classA'), { name: '1-1', grade: 1, order: 1 });
    await setDoc(doc(db, 'students/testStudentToken_00061'), {
      classId: 'classA', name: '새봄', birthday: `${MONTH}-20`, active: true, streak: 0, lastPresent: null,
    });
    await setDoc(doc(db, `students/testStudentToken_00061/attendance/${LAST_SUNDAY}`), {
      date: LAST_SUNDAY, present: true, by: 'seed', at: new Date(),
    });
    await setDoc(doc(db, 'staffBirthdays/s1'), { name: '한가람', birthday: `${MONTH}-03`, lunar: false });
    await setDoc(doc(db, 'staffBirthdays/s2'), { name: '도담', birthday: `${MONTH}-20`, lunar: false, title: '목사님' });
    await setDoc(doc(db, 'staffBirthdays/s3'), { name: '보미', birthday: `${OTHER_MONTH}-09`, lunar: false });
  });

  await loginAsEmu(page, ADMIN, '관리자');
  await page.getByRole('tab', { name: '관리' }).click();
  await page.getByRole('link', { name: /^주보 작성/ }).click();
  await page.getByRole('button', { name: '출석·새 친구·생일 불러오기' }).click();
  await expectToast(page, '주일 출석을 불러왔어요');
  await expect(page.locator('#editor-extras').getByLabel('이번 달 생일', { exact: true })).toHaveValue(
    `${MONTH}-03 한가람 선생님\n${MONTH}-20 도담 목사님\n${MONTH}-20 새봄`,
  );

  await page.getByRole('button', { name: '게시', exact: true }).click();
  await page.getByRole('button', { name: '지금 게시하기', exact: true }).click();
  await expectToast(page, '게시했어요');

  // 게시된 주보에는 그 달의 이름과 날짜만 복사된다
  const members = await readRaw(`bulletins/${THIS_SUNDAY}/members/main`);
  expect(members?.birthdays).toEqual([
    { name: '한가람 선생님', date: `${MONTH}-03` },
    { name: '도담 목사님', date: `${MONTH}-20` },
    { name: '새봄', date: `${MONTH}-20` },
  ]);

  const { page: visitor } = await openVisitor(browser, '#/');
  const birthdays = await storyPage(visitor, 'birthdays');
  await expect(birthdays.getByRole('listitem')).toHaveText([
    new RegExp(`${Number(MONTH)}월 3일\\s*한가람 선생님`),
    new RegExp(`${Number(MONTH)}월 20일\\s*도담 목사님`),
    new RegExp(`${Number(MONTH)}월 20일\\s*새봄`),
  ]);
  await expect(birthdays).not.toContainText('보미');
});
