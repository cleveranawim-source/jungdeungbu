// 관리 → 중등부 안내: 표어·섬기는 분들·예배 에티켓·오시는 길·연락처를 고치고 학생 주보 탭에서 확인한다.
// 섬기는 분들·개인 연락처는 memberInfo/main 에만, 나머지는 settings/info 에 저장된다.
import { expect, test, type Page } from '@playwright/test';
import { doc, setDoc } from 'firebase/firestore';
import { nearestSunday, toDateId } from '../../src/lib/dates';
import { storyPage, closeStudents, expectToast, loginAsEmu, openStudent } from './helpers';
import { clear, readRaw, seed, seedAdmin } from './seed';

const ADMIN = 'admin@example.com';
const TOKEN = 'testStudentToken_00061'; // 22자
const CLASS_ID = 'classA';
const THIS_SUNDAY = toDateId(nearestSunday(new Date()));

test.afterEach(closeStudents);

test.beforeEach(async () => {
  await clear();
  await seedAdmin(ADMIN);
  await seed(async (db) => {
    await setDoc(doc(db, 'classes', CLASS_ID), { name: '1학년 1반', grade: 1, order: 1 });
    await setDoc(doc(db, 'students', TOKEN), {
      name: '박새롬', classId: CLASS_ID, birthday: null, active: true, streak: 0, lastPresent: null,
    });
    await setDoc(doc(db, 'bulletins', THIS_SUNDAY), {
      date: THIS_SUNDAY, published: true, updatedBy: 'seed', updatedAt: new Date(),
      issue: '2026-41호', leader: '', opening: { text: '', ref: '' },
      order: [{ type: '설교', title: '', detail: '' }], hymns: [], scripture: '', sermonTitle: '',
      nextServers: [], attendance: null,
    });
  });
});

async function openInfoAdmin(page: Page): Promise<void> {
  await loginAsEmu(page, ADMIN, '관리자');
  await page.getByRole('tab', { name: '관리' }).click();
  await page.getByRole('link', { name: /^중등부 안내/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: '중등부 안내' })).toBeVisible();
}

test('관리자가 안내를 저장하면 학생 주보 탭에 보인다', async ({ page, browser }) => {
  await openInfoAdmin(page);
  const save = page.getByRole('button', { name: '모든 주보에 반영', exact: true });
  await expect(save).toBeDisabled(); // 바뀐 것이 없으면 비활성

  await page.getByLabel('표어', { exact: true }).fill('함께 지어져 가는 우리');
  await page.getByLabel('말씀 출처', { exact: true }).fill('에베소서 2:21-22');

  const servants = page.getByRole('group', { name: '섬기는 분들', exact: true });
  await servants.getByRole('button', { name: '한 줄 추가' }).click();
  await servants.getByLabel('1번 직책', { exact: true }).fill('담당');
  await servants.getByLabel('1번 이름', { exact: true }).fill('고하람 목사');

  await page.getByLabel('예배 에티켓', { exact: true }).fill('예배시작은 9:30이며, 9:15부터 찬양이 시작됩니다.\n\n휴대폰은 무음으로 해요.');

  await page.getByLabel('교회 전화', { exact: true }).fill('010-0000-0000');
  const contacts = page.getByRole('group', { name: '연락처', exact: true });
  await contacts.getByRole('button', { name: '연락처 추가' }).click();
  await contacts.getByLabel('1번 이름', { exact: true }).fill('고하람 목사님');
  await contacts.getByLabel('1번 전화번호', { exact: true }).fill('010-0000-0000');

  await expect(save).toBeEnabled();
  await save.click();
  await expectToast(page, '모든 주보에 반영했어요');
  await expect(save).toBeDisabled(); // 저장한 내용이 새 기준

  const { page: student } = await openStudent(browser, `#/s/${TOKEN}/bulletin`);
  // 표어는 주보 맨 위 이름표에, 나머지 안내는 맨 아래에 있다
  const cover = await storyPage(student, 'cover');
  await expect(cover).toContainText('함께 지어져 가는 우리');
  await expect(cover).toContainText('에베소서 2:21-22');
  await storyPage(student, 'info');
  const card = student.locator('section').filter({ has: student.getByRole('heading', { name: '중등부 안내' }) });
  await expect(card.getByText('함께 지어져 가는 우리')).toHaveCount(0);
  await card.getByRole('button', { name: /섬기는 분들/ }).click();
  await expect(card.getByText('담당', { exact: true })).toBeVisible();
  await expect(card.getByText('고하람 목사', { exact: true })).toBeVisible();
  await card.getByRole('button', { name: /예배 에티켓/ }).click();
  await expect(card.getByText('예배시작은 9:30이며, 9:15부터 찬양이 시작됩니다.')).toBeVisible();
  await expect(card.getByText('휴대폰은 무음으로 해요.')).toBeVisible();
  await expect(card.getByRole('region', { name: '오시는 길' }).getByRole('link', { name: '010-0000-0000' })).toBeVisible();
  await card.getByRole('button', { name: /선생님 연락처/ }).click();
  await expect(card.locator('dl > div').filter({ hasText: '고하람 목사님' }).getByRole('link', { name: '010-0000-0000' })).toBeVisible();

  // 새로고침해도 값이 남는다
  await page.reload();
  await expect(page.getByLabel('표어', { exact: true })).toHaveValue('함께 지어져 가는 우리');
  await servants.getByRole('button', { name: /담당.*고하람 목사/ }).click();
  await expect(page.getByRole('group', { name: '섬기는 분들', exact: true }).getByLabel('1번 이름', { exact: true }))
    .toHaveValue('고하람 목사');
  await expect(page.getByLabel('예배 에티켓', { exact: true })).toHaveValue(
    '예배시작은 9:30이며, 9:15부터 찬양이 시작됩니다.\n휴대폰은 무음으로 해요.');
  await contacts.getByRole('button', { name: /고하람 목사님.*010-0000-0000/ }).click();
  await expect(page.getByRole('group', { name: '연락처', exact: true }).getByLabel('1번 전화번호', { exact: true }))
    .toHaveValue('010-0000-0000');
  await expect(page.getByRole('button', { name: '모든 주보에 반영', exact: true })).toBeDisabled();
});

test('지도 링크가 https 주소가 아니면 저장하지 않는다', async ({ page, browser }) => {
  await openInfoAdmin(page);
  await page.getByLabel('표어', { exact: true }).fill('함께 지어져 가는 우리');
  const map = page.getByLabel('지도 링크', { exact: true });
  await map.fill('javascript:alert(1)');
  await page.getByRole('button', { name: '모든 주보에 반영', exact: true }).click();

  const error = page.getByText('https:// 로 시작하는 주소를 붙여 넣어 주세요');
  await expect(error).toBeVisible();
  await expect(map).toHaveAttribute('aria-invalid', 'true');
  await expect(map).toHaveAccessibleDescription(/https:\/\/ 로 시작하는 주소를 붙여 넣어 주세요/);
  await expect(map).toBeFocused();
  await page.getByLabel('표어', { exact: true }).focus();
  await page.getByRole('button', { name: '지도 링크를 확인해 주세요 — 고칠 곳으로' }).click();
  await expect(map).toBeFocused();
  await expect(page.getByRole('status').filter({ hasText: '모든 주보에 반영했어요' })).toHaveCount(0);

  // 아무것도 저장되지 않았다
  const before = await openStudent(browser, `#/s/${TOKEN}/bulletin`);
  await storyPage(before.page, 'order');
  await expect(before.page.getByRole('heading', { name: '예배 순서', exact: true })).toBeVisible();
  await expect(before.page.getByText('함께 지어져 가는 우리')).toHaveCount(0);

  await map.fill('https://example.com/map');
  await page.getByRole('button', { name: '모든 주보에 반영', exact: true }).click();
  await expectToast(page, '모든 주보에 반영했어요');
  await expect(error).toHaveCount(0);

  const { page: student } = await openStudent(browser, `#/s/${TOKEN}/bulletin`);
  await storyPage(student, 'info');
  await expect(student.getByRole('link', { name: '지도 보기' })).toHaveAttribute('href', 'https://example.com/map');
});

test('저장 안 한 채 관리 메뉴로 나가려 하면 묻는다: 계속 쓰기는 그대로, 이동하면 버린다', async ({ page }) => {
  await openInfoAdmin(page);
  const motto = page.getByLabel('표어', { exact: true });
  await motto.fill('새봄의 길');

  await page.getByRole('link', { name: '관리 메뉴' }).click();
  const prompt = page.getByRole('group', { name: '저장하지 않은 내용' });
  await expect(prompt).toBeVisible();
  await expect(page.getByRole('heading', { level: 1, name: '중등부 안내' })).toBeVisible(); // 아직 그 자리
  await page.getByRole('button', { name: '계속 쓰기' }).click();
  await expect(prompt).toHaveCount(0);
  await expect(motto).toHaveValue('새봄의 길');

  await page.getByRole('link', { name: '관리 메뉴' }).click();
  await page.getByRole('button', { name: '저장하지 않고 이동' }).click();
  await expect(page.getByRole('navigation', { name: '관리 메뉴' })).toBeVisible();
  await page.getByRole('link', { name: /^중등부 안내/ }).click();
  await expect(page.getByLabel('표어', { exact: true })).toHaveValue(''); // 저장하지 않았다
});

async function seedPeople() {
  await seed((db) => setDoc(doc(db, 'memberInfo/main'), {
    servants: [{ role: '담당', names: '고하람' }, { role: '교사', names: '문새봄' }],
    contacts: [{ label: '고하람', phone: '010-0000-0000' }],
  }));
}

test('요약 줄을 펼쳐 고친 내용은 접어도 남고 전체 저장·새로고침 뒤 유지된다', async ({ page }) => {
  await seed((db) => setDoc(doc(db, 'memberInfo/main'), {
    servants: [{ role: '합창', names: '고하람', group: 'teams' }, { role: '교사', names: '문새봄' }],
    contacts: [{ label: '고하람', phone: '010-0000-0000' }],
  }));
  await openInfoAdmin(page);
  const servants = page.getByRole('group', { name: '학생임원 및 팀장', exact: true });
  const contacts = page.getByRole('group', { name: '연락처', exact: true });
  const summary = servants.getByRole('button', { name: /합창.*고하람/ });
  await expect(summary).toHaveAttribute('aria-expanded', 'false');
  await expect(servants.getByLabel('1번 이름들', { exact: true })).toBeHidden();
  await summary.click();
  await expect(servants.getByLabel('1번 팀·모임', { exact: true })).toBeFocused();
  const name = servants.getByLabel('1번 이름들', { exact: true });
  await name.fill('서가온\n윤도담');
  await expect(servants.getByText('저장 전', { exact: true })).toBeVisible();
  await name.fill('고하람');
  await expect(servants.getByText('저장 전', { exact: true })).toHaveCount(0);
  await name.fill('서가온\n윤도담');
  await servants.getByRole('button', { name: '접기', exact: true }).click();
  const changed = servants.getByRole('button', { name: /합창.*서가온.*윤도담.*저장 전/ });
  await expect(changed).toBeFocused();
  await changed.click();
  await expect(name).toHaveValue('서가온\n윤도담');
  await contacts.getByRole('button', { name: /고하람.*010-0000-0000/ }).click();
  await contacts.getByLabel('1번 이름', { exact: true }).fill('서가온');
  // 두 목록은 독립적이고, 열기/접기만으로 서버에 쓰지 않는다.
  await expect(changed).toHaveAttribute('aria-expanded', 'true');
  expect((await readRaw('memberInfo/main'))?.servants).toEqual([
    { role: '합창', names: '고하람', group: 'teams' }, { role: '교사', names: '문새봄' },
  ]);
  await page.getByRole('button', { name: '모든 주보에 반영', exact: true }).click();
  await expectToast(page, '모든 주보에 반영했어요');
  await expect(servants.getByText('저장 전', { exact: true })).toHaveCount(0);
  await expect(contacts.getByText('저장 전', { exact: true })).toHaveCount(0);
  await page.reload();
  await servants.getByRole('button', { name: /합창.*서가온.*윤도담/ }).click();
  await expect(name).toHaveValue('서가온\n윤도담');
  await contacts.getByRole('button', { name: /서가온.*010-0000-0000/ }).click();
  await expect(contacts.getByLabel('1번 이름', { exact: true })).toHaveValue('서가온');
  await expect(contacts.getByLabel('1번 전화번호', { exact: true })).toHaveValue('010-0000-0000');
  await expect(page.getByRole('button', { name: '모든 주보에 반영', exact: true })).toBeDisabled();
});

test('안내 행은 키보드로 한 줄씩 열고 추가·접기·삭제 뒤 초점을 돌려준다', async ({ page }) => {
  await seedPeople();
  await openInfoAdmin(page);
  const group = page.getByRole('group', { name: '섬기는 분들', exact: true });
  const first = group.getByRole('button', { name: /담당.*고하람/ });
  const second = group.getByRole('button', { name: /교사.*문새봄/ });
  await first.focus();
  await page.keyboard.press('Enter');
  await expect(group.getByLabel('1번 직책', { exact: true })).toBeFocused();
  const panel = page.locator(`[id="${await first.getAttribute('aria-controls')}"]`);
  await expect(panel).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(group.getByLabel('1번 이름', { exact: true })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(group.getByRole('button', { name: '섬기는 분들 1번 지우기' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(group.getByRole('button', { name: '접기', exact: true })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(first).toBeFocused();
  await first.press('Enter');
  await second.focus();
  await page.keyboard.press('Space');
  await expect(group.getByLabel('2번 직책', { exact: true })).toBeFocused();
  await expect(first).toHaveAttribute('aria-expanded', 'false');
  await expect(panel).toBeHidden();
  const composing = group.getByLabel('2번 직책', { exact: true });
  await composing.dispatchEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, isComposing: true });
  await expect(second).toHaveAttribute('aria-expanded', 'true');
  await composing.dispatchEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 229, isComposing: false });
  await expect(second).toHaveAttribute('aria-expanded', 'true');
  await expect(composing).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(second).toBeFocused();

  const add = group.getByRole('button', { name: '한 줄 추가' });
  await add.focus();
  await page.keyboard.press('Enter');
  await expect(group.getByLabel('3번 직책', { exact: true })).toBeFocused();
  await expect(group.getByRole('button', { name: /내용 없음.*새 줄/ })).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.insertText('총무');
  await page.keyboard.press('Tab');
  await page.keyboard.insertText('서가온');
  await page.keyboard.press('Escape');
  const added = group.getByRole('button', { name: /총무.*서가온.*저장 전/ });
  await expect(added).toBeFocused();
  // 마지막 행 삭제 → 앞줄, 앞줄 삭제 → 다음 줄, 마지막 남은 줄 삭제 → 추가 버튼.
  for (const [button, next] of [[added, second], [first, second], [second, add]]) {
    await button.focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    await expect(next).toBeFocused();
  }
});

test('요약 행도 한 칸만 채운 줄은 저장하고 양쪽 빈 줄만 제외한다', async ({ page }) => {
  await openInfoAdmin(page);
  const servants = page.getByRole('group', { name: '섬기는 분들', exact: true });
  const contacts = page.getByRole('group', { name: '연락처', exact: true });
  await servants.getByRole('button', { name: '한 줄 추가' }).click();
  await servants.getByLabel('1번 직책', { exact: true }).fill(' 담당 ');
  await servants.getByRole('button', { name: '한 줄 추가' }).click();
  await servants.getByLabel('2번 이름', { exact: true }).fill(' 고하람 ');
  await servants.getByRole('button', { name: '한 줄 추가' }).click();
  await servants.getByLabel('3번 직책', { exact: true }).fill(' ');
  await servants.getByLabel('3번 이름', { exact: true }).fill(' ');
  await contacts.getByRole('button', { name: '연락처 추가' }).click();
  await contacts.getByLabel('1번 이름', { exact: true }).fill(' 서가온 ');
  await contacts.getByRole('button', { name: '연락처 추가' }).click();
  await contacts.getByLabel('2번 전화번호', { exact: true }).fill(' 010-0000-0000 ');
  await contacts.getByRole('button', { name: '연락처 추가' }).click();
  await expect(servants.getByRole('button', { name: /담당.*이름 없음/ })).toBeVisible();
  await expect(servants.getByRole('button', { name: /직책 없음.*고하람/ })).toBeVisible();
  await expect(contacts.getByRole('button', { name: /서가온.*전화번호 없음/ })).toBeVisible();
  await expect(contacts.getByRole('button', { name: /이름 없음.*010-0000-0000/ })).toBeVisible();
  await page.getByRole('button', { name: '모든 주보에 반영', exact: true }).click();
  await expectToast(page, '모든 주보에 반영했어요');
  const expected = {
    servants: [{ role: '담당', names: '', group: 'people' }, { role: '', names: '고하람', group: 'people' }],
    contacts: [{ label: '서가온', phone: '' }, { label: '', phone: '010-0000-0000' }],
  };
  expect(await readRaw('memberInfo/main')).toEqual(expected);
  const publicDoc = JSON.stringify(await readRaw('settings/info'));
  for (const value of ['고하람', '문새봄', '서가온', '010-0000-0000', 'servants', 'contacts']) {
    expect(publicDoc).not.toContain(value);
  }
  await page.reload();
  await expect(servants.getByRole('button', { name: /담당.*이름 없음/ })).toBeVisible();
  await expect(servants.getByRole('button', { name: /직책 없음.*고하람/ })).toBeVisible();
  await expect(contacts.getByRole('button', { name: /서가온.*전화번호 없음/ })).toBeVisible();
  await expect(contacts.getByRole('button', { name: /이름 없음.*010-0000-0000/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /내용 없음/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '모든 주보에 반영', exact: true })).toBeDisabled();
});

test('안내 행 삭제는 저장 전 변경이며 저장·새로고침 뒤에도 삭제된 목록을 유지한다', async ({ page }) => {
  await seedPeople();
  await openInfoAdmin(page);
  const save = page.getByRole('button', { name: '모든 주보에 반영', exact: true });
  await expect(save).toBeDisabled();
  const contactsSection = page.locator('#info-contacts');
  await expect(contactsSection.getByText('학생 링크를 받은 사람과 선생님만 볼 수 있어요', { exact: true })).toBeVisible();
  await expect(contactsSection.getByText(/학생 링크를 받은 사람과 선생님만 볼 수 있어요/)).toHaveCount(1);
  const expected = {
    servants: [{ role: '담당', names: '고하람' }, { role: '교사', names: '문새봄' }],
    contacts: [{ label: '고하람', phone: '010-0000-0000' }],
  };
  for (const [legend, key] of [['섬기는 분들', 'servants'], ['연락처', 'contacts']] as const) {
    const group = page.getByRole('group', { name: legend, exact: true });
    await group.getByRole('button', { name: /고하람/ }).click();
    await group.getByRole('button', { name: `${legend} 1번 지우기` }).click();
    await expect(group.getByRole('button', { name: /고하람/ })).toHaveCount(0);
    await expect(save).toBeEnabled();
    expect(await readRaw('memberInfo/main')).toEqual(expected); // 삭제만으로는 서버에 쓰지 않는다.
    expected[key].splice(0, 1);
    for (const row of expected.servants) Object.assign(row, { group: 'people' });
    await save.click();
    await expectToast(page, '모든 주보에 반영했어요');
    await expect(save).toBeDisabled();
    expect(await readRaw('memberInfo/main')).toEqual(expected);
    await page.reload();
    await expect(page.getByLabel('표어', { exact: true })).toBeVisible();
    await expect(group.getByRole('button', { name: /고하람/ })).toHaveCount(0);
    await expect(page.getByRole('group', { name: '섬기는 분들', exact: true }).getByRole('button', { name: /교사.*문새봄/ })).toBeVisible();
    await expect(group.locator('button[aria-expanded]')).toHaveCount(expected[key].length);
    await expect(save).toBeDisabled();
  }
});

test('주소는 두 줄에서 늘고 넓은 화면의 위 메뉴와 아래 저장 줄을 함께 쓸 수 있다', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openInfoAdmin(page);
  const menu = page.getByRole('tablist');
  const address = page.getByLabel('주소', { exact: true });
  await expect(address).toHaveAttribute('rows', '2');
  await expect(address).toHaveCSS('field-sizing', 'content');
  const short = (await address.boundingBox())!.height;
  await address.fill(Array.from({ length: 7 }, (_, i) => `교회 건물 안내 ${i + 1}`).join('\n'));
  expect((await address.boundingBox())!.height).toBeGreaterThan(short);
  await address.fill('');
  expect((await address.boundingBox())!.height).toBeLessThanOrEqual(short + 1);
  await page.getByRole('button', { name: '모든 주보에 반영' }).scrollIntoViewIfNeeded();
  const top = await menu.boundingBox();
  expect(top!.y).toBeLessThanOrEqual(1);
  const save = await page.getByRole('button', { name: '모든 주보에 반영' }).boundingBox();
  expect(save!.y).toBeGreaterThan(top!.y + top!.height);
  const admin = menu.getByRole('tab', { name: '관리' });
  await admin.focus();
  await admin.press('Home');
  await expect(menu.getByRole('tab', { name: '주보' })).toHaveAttribute('aria-selected', 'true');
  const home = menu.getByRole('tab', { name: '주보' });
  await expect(home).toBeFocused();
  const nav = page.getByRole('navigation', { name: '교사 메뉴' });
  await page.setViewportSize({ width: 390, height: 800 });
  await expect(nav).toHaveCSS('position', 'fixed');
  expect((await menu.boundingBox())!.y).toBeGreaterThan(700);
  await expect(home).toBeFocused();
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(nav).toHaveCSS('position', 'sticky');
  await expect(home).toBeFocused();
});

test('큰 화면은 저장 알림 중에도 오프라인 띠에 윗자리를 내어 준다', async ({ page, context }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openInfoAdmin(page);
  await page.getByLabel('표어', { exact: true }).fill('다시 만나는 주일');
  await page.getByRole('button', { name: '모든 주보에 반영', exact: true }).click();
  await expectToast(page, '모든 주보에 반영했어요');
  const nav = page.getByRole('navigation', { name: '교사 메뉴' });
  await expect(nav).toHaveCSS('position', 'sticky');
  await context.setOffline(true);
  await expect(page.getByText('지금은 오프라인이에요', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '알림 닫기' })).toBeVisible();
  await expect(nav).toHaveCSS('position', 'static');
  await context.setOffline(false);
  await expect(nav).toHaveCSS('position', 'sticky');
});

test('안내 편집 중 뒤로 가면 입력과 초점을 보존하고 확인한 뒤에만 나간다', async ({ page }) => {
  await openInfoAdmin(page);
  await expect(page.getByRole('heading', { name: '한 번 고치면 모든 주보에 반영돼요' })).toBeVisible();
  const field = page.getByLabel('표어', { exact: true });
  await field.fill('기기에 남기지 않을 임시 문구');
  const stay = page.getByRole('button', { name: '계속 쓰기' });
  await page.goBack();
  await expect(stay).toBeFocused();
  await expect(page).toHaveURL('#/t/admin/info');
  await page.keyboard.press('Escape');
  await expect(field).toBeFocused();
  await expect(field).toHaveValue('기기에 남기지 않을 임시 문구');
  expect(await page.evaluate(() => JSON.stringify([sessionStorage, localStorage, history.state]))).not.toContain('임시 문구');
  await page.goBack();
  await expect(page).toHaveURL('#/t/admin/info');
  await page.getByRole('button', { name: '저장하지 않고 이동' }).click();
  await expect(page.getByRole('navigation', { name: '관리 메뉴' })).toBeVisible();
  await page.goForward();
  await expect(field).toHaveValue('');
});

test('미저장 안내의 전화·메일 링크는 이탈 확인 없이 열고 다음 이탈은 보호한다', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 844 });
  await openInfoAdmin(page);
  const motto = page.getByLabel('표어', { exact: true });
  await motto.fill('작성 중인 표어');
  await page.getByLabel('교회 전화', { exact: true }).fill('010-0000-0000');
  const dialogs: string[] = [];
  page.on('dialog', async dialog => {
    dialogs.push(dialog.type());
    await dialog.dismiss();
  });
  await page.getByRole('radio', { name: '학생 화면' }).check();
  const link = page.locator('#church-info a[href^="tel:"]');
  await link.click();
  await expect(motto).toHaveValue('작성 중인 표어');
  // 현재 양식은 전화만 제공하므로 같은 자리에서 수신자 없는 메일 링크도 확인한다.
  await link.evaluate(el => el.setAttribute('href', 'mailto:'));
  await page.locator('#church-info a[href^="mailto:"]').click();
  await page.evaluate(() => new Promise<void>(resolve => setTimeout(resolve, 0)));
  expect(dialogs).toEqual([]);
  expect(await page.evaluate(() => {
    const event = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(event);
    return event.defaultPrevented;
  })).toBe(true);
  await page.goBack();
  await page.getByRole('button', { name: '계속 쓰기' }).click();
  await expect(motto).toHaveValue('작성 중인 표어');
});

test('옛 안내를 두 표로 편집해 종이 주보와 학생 안내에 같은 순서로 저장한다', async ({ page, browser }) => {
  await seed((db) => setDoc(doc(db, 'memberInfo/main'), {
    servants: [
      { role: '찬양팀', names: '정구름 · 김새봄' },
      { role: '진행', names: '임노을' },
      { role: '담당', names: '홍솔빛' },
      { role: '연주팀', names: '최나래' },
    ], contacts: [],
  }));
  await openInfoAdmin(page);
  const save = page.getByRole('button', { name: '모든 주보에 반영', exact: true });
  const people = page.getByRole('group', { name: '섬기는 분들', exact: true });
  const teams = page.getByRole('group', { name: '학생임원 및 팀장', exact: true });
  await expect(people.getByRole('listitem')).toHaveCount(3);
  await expect(teams.getByRole('listitem')).toHaveCount(1);
  await expect(save).toBeDisabled();
  await expect(page.getByText('저장 안 한 내용이 있어요', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: '작성 구역 6개' }).click();
  await page.getByRole('button', { name: '주보 모양으로 보기' }).click();
  const paper = page.getByRole('region', { name: '종이 주보 바깥 장' });
  await expect(paper).toBeInViewport();
  await expect(page.getByRole('radio', { name: '앞표지' })).toBeChecked();
  await expect(paper.getByRole('region', { name: '예배안내' })).toHaveCount(0);
  await expect(paper).toContainText(THIS_SUNDAY.replaceAll('-', '.'));
  await expect(paper).not.toContainText('2026-41호');
  const cover = paper.getByRole('region', { name: '앞표지' });
  await expect(cover).toContainText('임노을');
  await people.getByRole('button', { name: /진행.*임노을/ }).click();
  await people.getByRole('button', { name: /1번 지우기/ }).click();
  await expect(cover).not.toContainText('임노을');
  await people.getByRole('button', { name: /연주팀.*최나래/ }).click();
  await people.getByRole('button', { name: '아래 표로 옮기기' }).click();
  await expect(teams.getByRole('button', { name: /연주팀.*최나래/ })).toBeVisible();
  await expect(cover).toContainText(/홍솔빛.*학생임원 및 팀장.*최나래/);
  await teams.getByRole('button', { name: '한 줄 추가' }).click();
  await teams.getByLabel('3번 팀·모임').fill('환영팀');
  await teams.getByLabel('3번 이름들').fill('송가람, 오바다');
  await expect(cover).toContainText(/환영팀.*송가람.*오바다/);
  await teams.getByRole('button', { name: '위로', exact: true }).click();
  await expect(teams.getByRole('listitem').nth(1)).toContainText('환영팀');
  await page.getByLabel('표어', { exact: true }).fill('다시 만나는 우리');
  await page.getByLabel('장소 이름').fill('푸른 교실');
  await page.getByLabel('예배 에티켓', { exact: true }).fill('먼저 인사해요.');
  await page.getByLabel('교회 전화').fill('010-0000-0000');
  await expect(page.getByRole('radio', { name: '예배안내 면' })).toBeChecked();
  await expect(paper.getByRole('region', { name: '예배안내' })).toBeVisible();
  await expect(cover).toHaveCount(0);
  for (const text of ['다시 만나는 우리', '푸른 교실', '먼저 인사해요.', '010-0000-0000']) {
    await expect(paper).toContainText(text);
  }
  expect((await readRaw('memberInfo/main'))?.servants).toHaveLength(4);
  await save.click();
  await expect(save).toBeDisabled();
  await expectToast(page, '모든 주보에 반영했어요');
  expect((await readRaw('memberInfo/main'))?.servants).toEqual([
    { role: '담당', names: '홍솔빛', group: 'people' },
    { role: '찬양팀', names: '정구름 · 김새봄', group: 'teams' },
    { role: '환영팀', names: '송가람, 오바다', group: 'teams' },
    { role: '연주팀', names: '최나래', group: 'teams' },
  ]);
  expect(JSON.stringify(await readRaw('settings/info'))).not.toMatch(/홍솔빛|최나래|송가람|group/);
  await page.reload();
  await expect(save).toBeDisabled();
  await expect(people.getByRole('listitem')).toHaveCount(1);
  await expect(teams.getByRole('listitem').last()).toContainText('최나래');
  const table = /섬기는 분들.*홍솔빛.*학생임원 및 팀장.*정구름.*최나래.*송가람/;
  await expect(cover).toContainText(table);
  await page.getByRole('link', { name: '관리 메뉴' }).click();
  await page.getByRole('link', { name: /^주보 작성/ }).click();
  await page.getByRole('button', { name: '인쇄용 PDF 받기' }).click();
  await expect(page.getByRole('dialog').getByRole('region', { name: '앞표지', exact: true })).toContainText(table);
  const { page: student } = await openStudent(browser, `#/s/${TOKEN}/bulletin`);
  await storyPage(student, 'info');
  await student.getByRole('button', { name: /섬기는 분들/ }).click();
  await expect(student.locator('#church-info dl').first()).toContainText(/홍솔빛.*정구름.*송가람.*최나래/);
});

test('종이 한 면을 가득 보여 주고 직접 고른 면은 다른 구역을 고칠 때까지 유지한다', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await seedPeople();
  await openInfoAdmin(page);
  const preview = page.locator('#info-preview');
  const paper = preview.getByRole('region', { name: '종이 주보 바깥 장' });
  const cover = preview.getByRole('radio', { name: '앞표지' });
  const guide = preview.getByRole('radio', { name: '예배안내 면' });
  const people = page.getByRole('group', { name: '섬기는 분들' });
  await people.getByRole('button', { name: /담당.*고하람/ }).click();
  await expect(cover).toBeChecked();
  const name = paper.getByRole('region', { name: '앞표지' }).getByText('고하람', { exact: true });
  await expect(name).toBeInViewport();
  const pixels = await name.evaluate(el => {
    const style = getComputedStyle(el);
    return parseFloat(style.fontSize) * el.getBoundingClientRect().width / parseFloat(style.width);
  });
  expect(pixels).toBeGreaterThanOrEqual(9);
  expect(await paper.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
  await guide.check();
  await people.getByLabel('1번 이름', { exact: true }).focus();
  await expect(guide).toBeChecked();
  await page.getByLabel('표어', { exact: true }).focus();
  await expect(cover).toBeChecked();
  expect(await paper.evaluate(el => el.scrollTop)).toBe(0);
  await page.getByLabel('예배 에티켓', { exact: true }).focus();
  await expect(guide).toBeChecked();
  await preview.getByRole('radio', { name: '학생 화면' }).check();
  await expect(cover).toHaveCount(0);
  await expect(guide).toHaveCount(0);
});

test('종이 미리보기는 넘치는 면을 알리고 다시 줄이면 경고를 지운다', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await openInfoAdmin(page);
  const field = page.getByLabel('예배 에티켓', { exact: true });
  await field.fill('서로 인사해요.\n'.repeat(100));
  await expect(page.getByText('예배안내 면이 넘쳐요')).toBeVisible();
  await field.fill('서로 인사해요.');
  await expect(page.getByText('예배안내 면이 넘쳐요')).toHaveCount(0);
});
