// 담당자가 직접 적는 기록(docs/intent/four-faces-and-records.md):
// 「드린 예물」— 지난주 명단에서 이름을 더하고 빼서 저장하면 주보 3면과 인쇄용 주보에 저절로 실린다(금액은 없다).
// 「출석」— 「지난주 출석대로 채우기」로 지난주에 온 학생을 한 번에 표시한다(저절로 채우지는 않는다).
import { expect, test, type Page } from '@playwright/test';
import { doc, setDoc } from 'firebase/firestore';
import { formatMonthDay, nearestSunday, shiftDateId, toDateId } from '../../src/lib/dates';
import { closeVisitors, expectToast, loginAsEmu, openVisitor, storyPage } from './helpers';
import { clear, readRaw, seed, seedAdmin } from './seed';

const ADMIN = 'offering-admin@example.com';
const CLASS_ID = 'classOfferingScopeQ31';
const TOKENS = ['offeringPupilToken_001', 'offeringPupilToken_002', 'offeringPupilToken_003']; // 22자

const THIS_SUNDAY = toDateId(nearestSunday(new Date()));
// 이번 주 주보에 실리는 예물은 지난주일에 드린 것
const GIFT_SUNDAY = shiftDateId(THIS_SUNDAY, -7);
const BEFORE = shiftDateId(GIFT_SUNDAY, -7);

test.afterEach(closeVisitors);

test.beforeEach(async () => {
  await clear();
  await seedAdmin(ADMIN);
  await seed(async (db) => {
    await setDoc(doc(db, 'classes', CLASS_ID), { name: '1-1', grade: 1, order: 1, homeroom: '한이레' });
    for (const [i, name] of ['은물결', '라온누리', '도담'].entries()) {
      await setDoc(doc(db, 'students', TOKENS[i]), {
        name, classId: CLASS_ID, birthday: null, active: true, streak: 0, lastPresent: null,
      });
    }
    // 목사님은 계정으로도 들어와 있다(선생님 명단은 계정 이름도 모은다)
    await setDoc(doc(db, 'teachers', 'pastorUid'), { name: '고하람', email: 'pastor@example.com', role: 'admin', classIds: [] });
    // 반을 맡지 않은 분(부장·부감)은 「섬기는 분들」에만 적혀 있다
    await setDoc(doc(db, 'memberInfo', 'main'), {
      servants: [
        { role: '담당', names: '고하람 목사', group: 'people' },
        { role: '부장', names: '문새벽 집사', group: 'people' },
        { role: '부감', names: '남한결 집사', group: 'people' },
        { role: '회장', names: '도담', group: 'teams' },
      ],
      contacts: [],
    });
    // 그 전 주일에 담당자가 저장해 둔 명단
    await setDoc(doc(db, 'offerings', BEFORE), {
      date: BEFORE, tithe: ['문새봄'], thanks: ['한이레'], weekly: ['은물결', '무명'], updatedBy: 'seed', updatedAt: new Date(),
    });
  });
});

// 화면이 처음 여는 주일: 금·토요일에는 「이번 주일」이 아직 오지 않아 지난주일부터 연다
const OPENS_AT = THIS_SUNDAY > toDateId(new Date()) ? GIFT_SUNDAY : THIS_SUNDAY;

/** 「드린 예물」 화면에서 이번 주 주보에 실릴 주일(지난주일)로 옮긴다 */
async function toGiftSunday(page: Page): Promise<void> {
  await expect(page.getByRole('heading', { level: 1, name: '드린 예물' })).toBeVisible();
  const stepper = page.getByRole('group', { name: '예물을 드린 주일' });
  await expect(stepper.getByRole('status')).toHaveText(`${formatMonthDay(OPENS_AT)} 주일`);
  if (OPENS_AT !== GIFT_SUNDAY) await stepper.getByRole('button', { name: '지난 주일' }).click();
  await expect(stepper.getByRole('status')).toHaveText(`${formatMonthDay(GIFT_SUNDAY)} 주일`);
  // 아직 드리지 않은 주일로는 넘어가지 못한다
  if (OPENS_AT === GIFT_SUNDAY) await expect(stepper.getByRole('button', { name: '다음 주일' })).toBeDisabled();
}

async function openGifts(page: Page): Promise<void> {
  await page.getByRole('tab', { name: '관리' }).click();
  await page.getByRole('link', { name: /^드린 예물/ }).click();
  await toGiftSunday(page);
}

const kind = (page: Page, name: string) => page.getByRole('region', { name, exact: true });
const names = (page: Page, name: string) => kind(page, name).locator('ul').first().getByRole('listitem');

test('드린 예물: 지난주 명단이 채워진 채로 열리고, 더하고 빼서 저장하면 이름만 남는다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await loginAsEmu(page, ADMIN, '관리자');
  await openGifts(page);

  // 아직 저장하지 않은 주일: 그 전 주 명단으로 시작한다고 알려 준다
  await expect(page.locator('[data-prefilled]')).toContainText(`지난주(${formatMonthDay(BEFORE)}) 명단`);
  await expect(page.getByText('금액은 적지도 저장하지도 않아요.')).toBeVisible();
  await expect(names(page, '십일조')).toHaveText(['문새봄']);
  await expect(names(page, '감사헌금')).toHaveText(['한이레']);
  await expect(names(page, '주일헌금')).toHaveText(['은물결', '무명']);
  // 금액을 적는 칸은 어디에도 없다
  await expect(page.getByRole('spinbutton')).toHaveCount(0);
  await expect(page.getByLabel(/금액|원$/)).toHaveCount(0);
  // 채워 두기만 했을 뿐 아직 저장한 것이 아니다
  expect(await readRaw(`offerings/${GIFT_SUNDAY}`)).toBeUndefined();

  // 빼기: 이름을 누른다
  const weekly = kind(page, '주일헌금');
  await weekly.getByRole('button', { name: /무명/ }).click();
  await expect(names(page, '주일헌금')).toHaveText(['은물결']);
  // 더하기 ①: 명단에서 고른다(반별 학생, 선생님)
  await weekly.getByRole('button', { name: /명단에서 고르기/ }).click();
  await expect(weekly.getByRole('group', { name: '1학년 1반' }).getByRole('checkbox', { name: '은물결' })).toBeChecked();
  await weekly.getByRole('group', { name: '1학년 1반' }).getByRole('checkbox', { name: '라온누리' }).check();
  const staff = weekly.getByRole('group', { name: '선생님' });
  await staff.getByRole('checkbox', { name: '한이레' }).check();
  // 반을 맡지 않은 부장·부감도 호칭 없이 이름으로 고를 수 있다. 학생임원은 선생님 줄에 넣지 않는다
  await expect(staff.getByRole('checkbox', { name: '문새벽', exact: true })).toBeVisible();
  await expect(staff.getByRole('checkbox', { name: '남한결', exact: true })).toBeVisible();
  await expect(staff.getByRole('checkbox', { name: '도담' })).toHaveCount(0);
  // 목사님은 고르는 명단에 없다: 관리자 계정 이름으로 들어온 것까지 함께 빠진다
  await expect(staff.getByRole('checkbox', { name: '고하람' })).toHaveCount(0);
  // 금액을 곁들여 적으면 받지 않고 그 자리에서 알린다
  await weekly.getByLabel('명단에 없는 이름').fill('손님 5만');
  await expect(weekly.getByRole('alert')).toHaveText('숫자는 적을 수 없어요. 금액은 적지 않고 이름만 적어요.');
  await expect(weekly.getByRole('button', { name: '더하기' })).toBeDisabled();
  await weekly.getByLabel('명단에 없는 이름').press('Enter');
  await expect(names(page, '주일헌금')).toHaveText(['은물결', '라온누리', '한이레']);
  // 더하기 ②: 명단에 없는 이름은 직접 적는다(같은 이름은 한 번만)
  for (const typed of ['손님', '손님']) {
    await weekly.getByLabel('명단에 없는 이름').fill(typed);
    await weekly.getByRole('button', { name: '더하기' }).click();
  }
  await expect(names(page, '주일헌금')).toHaveText(['은물결', '라온누리', '한이레', '손님']);
  await expect(weekly.getByRole('heading', { name: /주일헌금/ })).toContainText('4명');
  // 반 문서 ID와 학생 고유 번호는 화면에 남기지 않는다
  const html = await page.locator('html').innerHTML();
  for (const secret of [CLASS_ID, ...TOKENS]) expect(html).not.toContain(secret);

  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expectToast(page, `저장했어요. ${formatMonthDay(THIS_SUNDAY)} 주보를 게시할 때 실려요`);
  await expect(page.locator('[data-prefilled]')).toHaveCount(0);

  // 저장된 것은 날짜와 세 명단, 누가 언제 적었는지뿐
  const saved = (await readRaw(`offerings/${GIFT_SUNDAY}`))!;
  expect(Object.keys(saved).sort()).toEqual(['date', 'thanks', 'tithe', 'updatedAt', 'updatedBy', 'weekly']);
  expect(saved).toMatchObject({
    date: GIFT_SUNDAY, tithe: ['문새봄'], thanks: ['한이레'], weekly: ['은물결', '라온누리', '한이레', '손님'],
  });
  // 그 전 주 원본은 그대로다
  expect((await readRaw(`offerings/${BEFORE}`))?.weekly).toEqual(['은물결', '무명']);

  // 다시 열면 저장한 그대로이고, 고치다가 날짜를 옮기려 하면 먼저 묻는다
  await page.reload();
  await toGiftSunday(page);
  await expect(names(page, '주일헌금')).toHaveText(['은물결', '라온누리', '한이레', '손님']);
  await expect(page.locator('[data-prefilled]')).toHaveCount(0);
  await kind(page, '십일조').getByRole('button', { name: /문새봄/ }).click();
  await expect(kind(page, '십일조').getByText('아직 적은 이름이 없어요.')).toBeVisible();
  await page.getByRole('group', { name: '예물을 드린 주일' }).getByRole('button', { name: '지난 주일' }).click();
  await expect(page.getByText('날짜를 옮기면 지금 고친 이름이 사라져요.')).toBeVisible();
  await page.getByRole('button', { name: '계속 쓰기' }).click();
  await expect(names(page, '감사헌금')).toHaveText(['한이레']);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test('적어 둔 이름은 주보를 게시할 때 「우리 반」에 실리고, 게시한 뒤에 고쳐도 바로 실린다. 인쇄용 주보에도 채워진다', async ({ page, browser }) => {
  await seed((db) => setDoc(doc(db, 'offerings', GIFT_SUNDAY), {
    date: GIFT_SUNDAY, tithe: ['문새봄'], thanks: [], weekly: ['은물결', '라온누리'], updatedBy: 'seed', updatedAt: new Date(),
  }));
  await loginAsEmu(page, ADMIN, '관리자');
  await page.getByRole('tab', { name: '관리' }).click();
  await page.getByRole('link', { name: /^주보 작성/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: '주보 작성' })).toBeVisible();
  // 작성 화면이 무엇이 함께 실릴지 알려 준다
  const note = page.locator('[data-gift-note]');
  await expect(note).toContainText(`${formatMonthDay(GIFT_SUNDAY)} 주일에 적어 둔 이름 3명이 게시할 때 함께 실려요.`);
  await expect(note.getByRole('link', { name: '드린 예물 적기' })).toHaveAttribute('href', '#/t/admin/offerings');

  await page.getByRole('button', { name: '게시', exact: true }).click();
  await page.getByRole('button', { name: '지금 게시하기', exact: true }).click();
  await expectToast(page, '게시했어요');

  // 누구나 읽는 문서에 이름만 복사된다
  const members = (await readRaw(`bulletins/${THIS_SUNDAY}/members/main`))!;
  expect(members.offerings).toEqual({ sunday: GIFT_SUNDAY, tithe: ['문새봄'], thanks: [], weekly: ['은물결', '라온누리'] });

  const { page: visitor } = await openVisitor(browser, '#/');
  const gifts = await storyPage(visitor, 'offerings');
  await expect(gifts).toContainText(`하나님께 드린 예물${formatMonthDay(GIFT_SUNDAY)}`);
  await expect(gifts.locator('[data-row]:has(h3)')).toHaveText(['십일조문새봄', '감사헌금—', '주일헌금은물결, 라온누리']);

  // 인쇄용 주보: 적는 칸 없이 저장된 이름이 그대로 실린다
  await page.getByRole('button', { name: '인쇄용 PDF 받기' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.locator('[data-gifts]')).toContainText(`「드린 예물」에 적어 둔 ${formatMonthDay(GIFT_SUNDAY)} 주일 이름 3명이 함께 실려요.`);
  await expect(dialog.getByRole('textbox')).toHaveCount(0);
  const inner = dialog.getByRole('region', { name: /^안쪽 장/ });
  await expect(inner).toContainText('문새봄');
  await expect(inner).toContainText('은물결, 라온누리');
  await page.keyboard.press('Escape');

  // 게시한 뒤에 빠진 이름을 더해 저장하면 다시 게시하지 않아도 주보에 실린다
  // 주보 작성에서 넘어오면 날짜를 고르지 않아도 그 주보에 실릴 주일(주보 날짜의 한 주 전)이 열려 있다
  await page.locator('[data-gift-note]').getByRole('link', { name: '드린 예물 적기' }).click();
  await expect(page.getByRole('heading', { level: 1, name: '드린 예물' })).toBeVisible();
  await expect(page.getByRole('group', { name: '예물을 드린 주일' }).getByRole('status')).toHaveText(`${formatMonthDay(GIFT_SUNDAY)} 주일`);
  await expect(names(page, '주일헌금')).toHaveText(['은물결', '라온누리']);
  const thanks = kind(page, '감사헌금');
  await thanks.getByLabel('명단에 없는 이름').fill('한이레');
  await thanks.getByRole('button', { name: '더하기' }).click();
  await kind(page, '주일헌금').getByRole('button', { name: /라온누리/ }).click();
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expectToast(page, `저장했어요. 게시된 ${formatMonthDay(THIS_SUNDAY)} 주보에도 실었어요`);

  await visitor.reload();
  await expect((await storyPage(visitor, 'offerings')).locator('[data-row]:has(h3)'))
    .toHaveText(['십일조문새봄', '감사헌금한이레', '주일헌금은물결']);
  // 주보의 다른 덧붙임(명단·새 친구)은 건드리지 않는다
  const after = (await readRaw(`bulletins/${THIS_SUNDAY}/members/main`))!;
  expect(after.offerings).toEqual({ sunday: GIFT_SUNDAY, tithe: ['문새봄'], thanks: ['한이레'], weekly: ['은물결'] });
  expect(after.newFriends).toEqual(members.newFriends);
  expect(after.roster).toEqual(members.roster);
});

test('출석: 「지난주 출석대로 채우기」를 눌러야 지난주에 온 학생이 표시되고, 안 온 학생은 눌러서 뺀다', async ({ page }) => {
  await seed(async (db) => {
    for (const [i, present] of [true, true, false].entries()) {
      await setDoc(doc(db, 'students', TOKENS[i], 'attendance', GIFT_SUNDAY), {
        date: GIFT_SUNDAY, present, by: 'seed', at: new Date(),
      });
    }
  });
  await loginAsEmu(page, ADMIN, '관리자');
  await page.getByRole('tab', { name: '출석' }).click();
  await expect(page.getByText(`${formatMonthDay(THIS_SUNDAY)} 주일`)).toBeVisible();
  const pupil = (name: string) => page.getByRole('button', { name: new RegExp(name) });

  // 저절로 채우지 않는다
  await expect(page.getByText('출석 0 / 3')).toBeVisible();
  const fill = page.getByRole('button', { name: '지난주 출석대로 채우기' });
  await expect(fill).toBeVisible();
  await expect(page.getByText(`${formatMonthDay(GIFT_SUNDAY)}에 온 2명`)).toBeVisible();

  await fill.click();
  await expectToast(page, '지난주에 온 2명을 표시했어요. 오늘 안 온 학생은 눌러서 빼 주세요');
  await expect(page.getByText('출석 2 / 3')).toBeVisible();
  await expect(pupil('은물결')).toHaveAttribute('aria-pressed', 'true');
  await expect(pupil('라온누리')).toHaveAttribute('aria-pressed', 'true');
  await expect(pupil('도담')).toHaveAttribute('aria-pressed', 'false');
  // 다 표시했으면 단추는 사라진다
  await expect(fill).toHaveCount(0);
  for (const name of ['은물결', '라온누리']) await expect(pupil(name)).not.toHaveAttribute('aria-busy', 'true');
  for (const i of [0, 1]) {
    expect(await readRaw(`students/${TOKENS[i]}/attendance/${THIS_SUNDAY}`)).toMatchObject({ date: THIS_SUNDAY, present: true });
  }
  expect(await readRaw(`students/${TOKENS[2]}/attendance/${THIS_SUNDAY}`)).toBeUndefined();

  // 오늘 안 온 학생은 눌러서 뺀다 → 남은 사람만큼 다시 채울 수 있다
  await pupil('라온누리').click();
  await expect(page.getByText('출석 1 / 3')).toBeVisible();
  await expect(fill).toBeVisible();
  await expect(page.getByText(`${formatMonthDay(GIFT_SUNDAY)}에 온 2명 가운데 아직 표시하지 않은 1명`)).toBeVisible();
  // 지난주 기록은 바뀌지 않는다
  expect(await readRaw(`students/${TOKENS[1]}/attendance/${GIFT_SUNDAY}`)).toMatchObject({ present: true });
});

test('로그인하지 않은 사람은 「드린 예물」 화면도 원본 명단도 열 수 없다', async ({ browser }) => {
  const { page } = await openVisitor(browser, '#/t/admin/offerings');
  await expect(page.getByRole('button', { name: /Google|에뮬레이터 로그인/ }).first()).toBeVisible();
  await expect(page.getByRole('heading', { name: '드린 예물' })).toHaveCount(0);
  await expect(page.getByText('문새봄')).toHaveCount(0);
});
