// 누구나 들어와 읽는 사이트(docs/intent/open-access.md): 로그인 없이 주보 한 장을 읽고, 기도 제목은 누구나 보내고
// 읽는 사람 한 명만 읽는다. 예전 개인 링크는 같은 화면으로 열리고 토큰은 주소에서 사라진다.
import { expect, test, type Page } from '@playwright/test';
import { collection, doc, getDocs, serverTimestamp, setDoc, Timestamp } from 'firebase/firestore';
import { formatMonthDay, nearestSunday, toDateId } from '../../src/lib/dates';
import { closeVisitors, expectToast, loginAsEmu, openVisitor, storyPage } from './helpers';
import { clear, readRaw, seed } from './seed';

const PASTOR = 'pastor@example.com'; // 기도 읽는 사람이 될 관리자
const CHIEF = 'chief@example.com'; // 다른 관리자(부장)
const OLD_TEACHER = 'teacher@example.com'; // 예전에 초대받은 반 선생님
const TOKEN = 'openAccessOldToken_001'; // 22자: 예전에 나눠 준 개인 링크
const SUNDAY = toDateId(nearestSunday(new Date()));
const TODAY = formatMonthDay(toDateId(new Date()));

test.afterEach(closeVisitors);

test.beforeEach(async () => {
  await clear();
  await seed(async (db) => {
    await setDoc(doc(db, 'invites', PASTOR), { name: '한빛', title: '목사님', role: 'admin', classIds: [] });
    await setDoc(doc(db, 'invites', CHIEF), { name: '고하늘', title: '부장님', role: 'admin', classIds: [] });
    await setDoc(doc(db, 'invites', OLD_TEACHER), { name: '김선생', role: 'teacher', classIds: ['classA'] });
    await setDoc(doc(db, 'classes', 'classA'), { name: '1반', grade: 1, order: 1, homeroom: '김선생' });
    await setDoc(doc(db, 'students', TOKEN), {
      name: '윤가온', classId: 'classA', birthday: '03-05', active: true, streak: 3, lastPresent: SUNDAY,
    });
    await setDoc(doc(db, 'bulletins', SUNDAY), {
      date: SUNDAY, order: [{ type: '설교', title: '', detail: '한빛 목사님' }], hymns: [], scripture: '시편 23:1-6',
      sermonTitle: '함께 걷는 길', published: true, updatedBy: 'seed', updatedAt: serverTimestamp(),
      issue: '제 1 호', leader: '', opening: { text: '', ref: '' }, nextServers: [],
      attendance: { sunday: SUNDAY, classes: [{ name: '1반', present: 1, total: 1 }], students: { present: 1, total: 1 }, teachers: null },
    });
    await setDoc(doc(db, 'bulletins', SUNDAY, 'members', 'main'), {
      newFriends: ['서다온'], birthdays: [{ name: '윤가온', date: '03-05' }],
    });
    await setDoc(doc(db, 'memberInfo', 'main'), {
      servants: [{ role: '부장', names: '고하늘' }], contacts: [{ label: '한빛 목사님', phone: '010-0000-0000' }],
    });
  });
});

async function send(page: Page, text: string, name = ''): Promise<void> {
  await page.getByLabel('기도 제목').fill(text);
  if (name) await page.getByLabel('이름').fill(name);
  await page.getByRole('button', { name: '목사님께 보내기' }).click();
  await expect(page.getByRole('heading', { name: '목사님께 전했어요' })).toBeVisible();
}


/** 관리 → 기도 제목 화면의 한 글 */
const row = (page: Page, text: string) => page.getByRole('listitem').filter({ hasText: text });

test('처음 온 사람이 주소만 열면 로그인 없이 주보 네 면을 읽는다: 새 친구·생일·섬기는 분·연락처까지', async ({ browser }) => {
  const { page } = await openVisitor(browser, '');
  await expect(page.getByRole('tablist', { name: '메뉴' }).getByRole('tab')).toHaveText(['주보', '기도']);
  await expect(page.getByRole('tab', { name: '주보' })).toHaveAttribute('aria-selected', 'true');
  await expect(await storyPage(page, 'cover')).toContainText('제 1 호');
  await expect(page.getByRole('table', { name: '예배 순서' })).toContainText('함께 걷는 길');
  await expect((await storyPage(page, 'roster')).getByRole('list', { name: '새 친구' })).toContainText('서다온');
  await expect(await storyPage(page, 'birthdays')).toContainText('윤가온');
  // 접어 두지 않는다: 누르지 않아도 이름과 번호가 보인다
  await expect((await storyPage(page, 'servants')).getByText('고하늘')).toBeVisible();
  await expect((await storyPage(page, 'contacts')).getByText('010-0000-0000')).toBeVisible();
  // 이 주보는 명단 없이 게시한 것이라 반별 출석은 숫자뿐이고, 반 문서 ID·예전 토큰은 어디에도 없다
  await expect(await storyPage(page, 'counts')).toContainText('1반');
  await expect(page.locator('[data-part="roster"]').getByRole('list', { name: /학생$/ })).toHaveCount(0);
  const html = await page.locator('html').innerHTML();
  expect(html).not.toContain('classA');
  expect(html).not.toContain(TOKEN);
  // 로그인하지 않은 기기는 익명 계정도 만들지 않는다
  const storedUsers = await page.evaluate(() => new Promise<number>((resolve) => {
    const open = indexedDB.open('firebaseLocalStorageDb');
    open.onsuccess = () => {
      const db = open.result;
      if (!db.objectStoreNames.contains('firebaseLocalStorage')) return resolve(0);
      const all = db.transaction('firebaseLocalStorage').objectStore('firebaseLocalStorage').getAll();
      all.onsuccess = () => resolve(all.result.filter((row: { fbase_key?: string }) => String(row.fbase_key).includes('authUser')).length);
    };
  }));
  expect(storedUsers).toBe(0);
  // 관리자가 들어가는 길은 주보 맨 아래의 조용한 한 줄
  await expect(page.getByRole('link', { name: '관리자 로그인' })).toHaveAttribute('href', '#/t');
});

test('예전 개인 링크는 같은 화면으로 열리고, 토큰은 주소와 이 기기에서 사라진다', async ({ browser }) => {
  const { page } = await openVisitor(browser, '');
  await expect(page.getByRole('tablist', { name: '메뉴' })).toBeVisible();
  const cases: [string, string, string][] = [
    [`#/s/${TOKEN}`, '#/', '주보'],
    [`#/s/${TOKEN}/home`, '#/', '주보'],
    [`#/s/${TOKEN}/me`, '#/', '주보'],
    [`#/s/${TOKEN}/prayer`, '#/prayer', '기도'],
    [`#/s/${TOKEN}/sermon`, '#/sermon', '주보'],
    [`#/s/${TOKEN}/bulletin/${SUNDAY}`, `#/bulletin/${SUNDAY}`, '주보'],
    ['#/s/not-a-token', '#/', '주보'],
    ['#/nowhere', '#/', '주보'],
  ];
  for (const [from, to, tab] of cases) {
    await page.evaluate((token) => localStorage.setItem('jdb:lastStudentToken', token), TOKEN);
    await page.goto('about:blank');
    await page.goto(from);
    await expect(page.getByRole('tab', { name: tab })).toHaveAttribute('aria-selected', 'true');
    await expect(page).toHaveURL((url) => url.hash === to);
    expect(await page.evaluate(() => location.href)).not.toContain(TOKEN);
    expect(await page.evaluate(() => localStorage.getItem('jdb:lastStudentToken'))).toBeNull();
  }
  // 이미 첫 화면을 보던 탭에서 예전 링크로 주소만 바뀌어도(같은 화면이라 다시 그리지 않는다) 토큰은 지워진다
  for (const legacy of [`#/s/${TOKEN}`, `#/s/${TOKEN}/me`, `#/s/${TOKEN}/bulletin/read`]) {
    await page.goto('#/');
    await expect(page.getByText('어서 와요, 반가워요')).toBeVisible();
    await page.evaluate((hash) => { location.hash = hash; }, legacy);
    await expect.poll(() => new URL(page.url()).hash).toBe('#/');
  }

  // 개인 화면(「나」)은 없고 이름으로 부르지 않는다
  await page.goto('about:blank');
  await page.goto(`#/s/${TOKEN}`);
  await expect(page.getByText('어서 와요, 반가워요')).toBeVisible();
  await expect(page.getByRole('tab', { name: '나' })).toHaveCount(0);
  await expect(page.getByText(/연속 출석/)).toHaveCount(0);
});

test('누구나 기도 제목을 보내고, 보낸 글은 화면에 다시 나오지 않는다', async ({ browser }) => {
  const { page } = await openVisitor(browser, '#/prayer');
  await expect(page.getByText('여기 적은 글은 목사님만 읽어요', { exact: false })).toBeVisible();
  const art = page.locator('main [data-ink="prayer"]');
  await expect(art).toBeVisible();
  await expect(art.locator('img')).toHaveAttribute('alt', '');
  // 예전의 「우리 반 / 선생님만」 고르기와 반 목록은 없다
  await expect(page.getByRole('radio')).toHaveCount(0);
  await expect(page.getByRole('main').getByRole('listitem')).toHaveCount(0);

  // 빈 글은 보내지 않는다
  await page.getByRole('button', { name: '목사님께 보내기' }).click();
  await expect(page.getByText('기도 제목을 적어 주세요')).toBeVisible();

  await send(page, '할머니가 빨리 나으시게', '가온');
  await expect(page.getByText('할머니가 빨리 나으시게')).toHaveCount(0);
  // 이 기기의 브라우저 저장소에도 남지 않는다(같은 기기를 쓰는 다음 사람이 꺼내 볼 수 없게)
  const left = await page.evaluate(async (needle) => {
    const hits: string[] = [];
    for (const info of await indexedDB.databases()) {
      if (!info.name) continue;
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const open = indexedDB.open(info.name!);
        open.onsuccess = () => resolve(open.result);
        open.onerror = () => reject(open.error);
      });
      for (const store of Array.from(db.objectStoreNames)) {
        const rows = await new Promise<unknown[]>((resolve, reject) => {
          const all = db.transaction(store).objectStore(store).getAll();
          all.onsuccess = () => resolve(all.result);
          all.onerror = () => reject(all.error);
        });
        if (JSON.stringify(rows).includes(needle)) hits.push(`${info.name}/${store}`);
      }
      db.close();
    }
    const local = Object.keys(localStorage).filter((k) => (localStorage.getItem(k) ?? '').includes(needle));
    return [...hits, ...local];
  }, '할머니가 빨리 나으시게');
  expect(left).toEqual([]);
  await expect(page.getByText('이 화면에는 다시 나오지 않아요', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: '하나 더 보내기' }).click();
  await expect(page.getByLabel('기도 제목')).toHaveValue('');
  await page.getByLabel('이름').fill('');
  await send(page, '이름 없이 보내는 글');
  await page.reload();
  await expect(page.getByText(/할머니가|이름 없이 보내는/)).toHaveCount(0);

  // 저장된 문서에는 이름·글·시각만 있다
  await seed(async (db) => {
    const snap = await getDocs(collection(db, 'prayerInbox'));
    expect(snap.docs.map((d) => Object.keys(d.data()).sort().join())).toEqual(['createdAt,name,text', 'createdAt,name,text']);
    expect(snap.docs.map((d) => d.data().name).sort()).toEqual(['', '가온']);
  });
});

test('오프라인에서는 기도 제목을 받아 두지 않는다: 알리고, 적은 글은 그대로 둔다', async ({ browser }) => {
  const { page } = await openVisitor(browser, '#/prayer');
  await page.getByLabel('기도 제목').fill('연결이 끊겼을 때 적은 글');
  await page.getByLabel('이름').fill('가온');
  await page.context().setOffline(true);
  await page.getByRole('button', { name: '목사님께 보내기' }).click();
  await expectToast(page, '아직 보내지 못했어요', 'error');
  await expect(page.getByRole('heading', { name: '목사님께 전했어요' })).toHaveCount(0);
  await expect(page.getByLabel('기도 제목')).toHaveValue('연결이 끊겼을 때 적은 글');
  // 「연결되면 저장돼요」라고 약속하지 않는다(기기에 대기열을 남기지 않으므로)
  await expect(page.getByText(/연결되면 저장돼요/)).toHaveCount(0);

  // 다시 이어지면 같은 글을 그대로 보낸다. 보낸 뒤에는 이름 칸도 비운다
  await page.context().setOffline(false);
  await page.getByRole('button', { name: '목사님께 보내기' }).click();
  await expect(page.getByRole('heading', { name: '목사님께 전했어요' })).toBeVisible();
  await page.getByRole('button', { name: '하나 더 보내기' }).click();
  await expect(page.getByLabel('이름')).toHaveValue('');
  await expect(page.getByLabel('기도 제목')).toHaveValue('');
});

test('읽는 사람을 한 번 정하면 그 계정만 기도 제목을 읽고 지운다', async ({ page, browser }) => {
  const { page: visitor } = await openVisitor(browser, '#/prayer');
  await send(visitor, '시험을 차분하게 볼 수 있게', '가온');

  // 아직 아무도 정하지 않았다: 관리 메뉴에 「기도 제목」이 보이고, 들어가면 정하는 화면
  await loginAsEmu(page, PASTOR, '한빛');
  await page.goto('#/t/admin');
  await page.getByRole('link', { name: /^기도 제목/ }).click();
  await expect(page.getByRole('heading', { name: '기도 제목을 읽을 한 사람' })).toBeVisible();
  await expect(page.getByText('시험을 차분하게 볼 수 있게')).toHaveCount(0);
  await page.getByRole('button', { name: '내가 읽을게요' }).click();
  await page.getByRole('button', { name: '취소' }).click();
  expect(await readRaw('roles/prayerReader')).toBeUndefined();
  await page.getByRole('button', { name: '내가 읽을게요' }).click();
  await page.getByRole('button', { name: '한빛 목사님 계정으로 정하기' }).click();
  await expectToast(page, '이제 기도 제목은 이 계정으로만 읽어요');
  expect(await readRaw('roles/prayerReader')).toMatchObject({ name: '한빛 목사님' });

  // 읽는 사람: 보내온 글이 이름·날짜와 함께 보인다
  const item = row(page, '시험을 차분하게 볼 수 있게');
  await expect(item).toContainText('가온');
  await expect(item).toContainText(TODAY);
  await visitor.getByRole('button', { name: '하나 더 보내기' }).click();
  await visitor.getByLabel('이름').fill('');
  await send(visitor, '이름 없이 보내는 글');
  await page.reload();
  await expect(row(page, '이름 없이 보내는 글').getByText('이름 없이', { exact: true })).toBeVisible();

  // 지우기: 확인 뒤 사라진다
  await row(page, '시험을 차분하게 볼 수 있게').getByRole('button', { name: /글 삭제$/ }).click();
  await page.getByRole('button', { name: '삭제하기' }).click();
  await expectToast(page, '삭제했어요');
  await expect(row(page, '시험을 차분하게 볼 수 있게')).toHaveCount(0);
  await expect(row(page, '이름 없이 보내는 글')).toBeVisible();
});

test('다른 관리자는 기도 제목을 볼 수 없다: 메뉴에 없고, 주소로 와도 누가 읽는지만 안다', async ({ page }) => {
  await seed(async (db) => {
    await setDoc(doc(db, 'teachers', 'pastorUid'), { email: PASTOR, name: '한빛', title: '목사님', role: 'admin', classIds: [] });
    await setDoc(doc(db, 'roles', 'prayerReader'), { uid: 'pastorUid', name: '한빛 목사님' });
    await setDoc(doc(db, 'prayerInbox', 'p1'), { name: '가온', text: '아무에게도 말 못 한 고민', createdAt: Timestamp.now() });
    await setDoc(doc(db, 'classes', 'classA', 'prayers', 'old1'), { authorUid: 'x', studentName: '윤가온', text: '예전에 반에 올린 글', createdAt: Timestamp.now() });
    await setDoc(doc(db, 'prayers', 'old2'), { authorUid: 'x', studentName: '윤가온', classId: 'classA', text: '예전에 선생님께만 보낸 글', createdAt: Timestamp.now() });
  });
  await loginAsEmu(page, CHIEF, '고하늘');
  await page.goto('#/t/admin');
  await expect(page.getByRole('link', { name: /^출석 현황/ })).toBeVisible();
  // 누가 읽는지 조회가 끝난 뒤에도 메뉴에 없다(조회 전에는 누구에게나 숨겨져 있다)
  await expect(page.getByRole('navigation', { name: '관리 메뉴' })).toHaveAttribute('aria-busy', 'false');
  await expect(page.getByRole('link', { name: /^기도 제목/ })).toHaveCount(0);
  for (const hash of ['#/t/admin/prayers', '#/t/prayer']) {
    await page.goto(hash);
    await expect(page.getByRole('heading', { name: '기도 제목은 한빛 목사님만 읽어요' })).toBeVisible();
    await expect(page.getByText(/고민|예전에/)).toHaveCount(0);
    await expect(page.getByRole('button', { name: '내가 읽을게요' })).toHaveCount(0);
  }
  // 출석 화면에도 기도 제목 자리는 없다
  await page.getByRole('tab', { name: '출석' }).click();
  await expect(page.getByRole('button', { name: /윤가온/ })).toBeVisible();
  await expect(page.getByText(/기도 제목/)).toHaveCount(0);
});

test('읽는 사람은 개인 링크 시절의 기도 글도 접어 둔 곳에서 읽고 지운다', async ({ page }) => {
  await seed(async (db) => {
    const at = (d: string) => Timestamp.fromDate(new Date(d));
    await setDoc(doc(db, 'classes', 'classA', 'prayers', 'old1'), { authorUid: 'x', studentName: '윤가온', text: '예전에 반에 올린 글', createdAt: at('2026-11-01T01:00:00Z') });
    await setDoc(doc(db, 'prayers', 'old2'), { authorUid: 'x', studentName: '서다온', classId: 'classA', text: '예전에 선생님께만 보낸 글', createdAt: at('2026-11-08T01:00:00Z') });
  });
  await loginAsEmu(page, PASTOR, '한빛');
  await page.goto('#/t/admin/prayers');
  await page.getByRole('button', { name: '내가 읽을게요' }).click();
  await page.getByRole('button', { name: '한빛 목사님 계정으로 정하기' }).click();
  await expect(page.getByText('아직 보내온 기도 제목이 없어요')).toBeVisible();
  await expect(page.getByText(/예전에 반에|예전에 선생님께만/)).toHaveCount(0);
  await page.getByRole('button', { name: /예전 기도 제목/ }).click();
  const old = page.getByRole('list', { name: '예전 기도 제목' }).getByRole('listitem');
  await expect(old).toHaveCount(2);
  await expect(old.nth(0)).toContainText('서다온');
  await expect(old.nth(0)).toContainText('1반 · 선생님께만 보낸 글');
  await expect(old.nth(1)).toContainText('1반 · 반에 나눈 글');
  await old.nth(1).getByRole('button', { name: /글 삭제$/ }).click();
  await page.getByRole('button', { name: '삭제하기' }).click();
  await expectToast(page, '삭제했어요');
  await expect(old).toHaveCount(1);
  expect(await readRaw('classes/classA/prayers/old1')).toBeUndefined();
  expect(await readRaw('prayers/old2')).toBeDefined();
});

test('예전에 초대받은 반 선생님은 로그인해도 권한이 없고, 주보 보기로 안내받는다', async ({ page }) => {
  await loginAsEmu(page, OLD_TEACHER, '김선생', { expectTabBar: false });
  await expect(page.getByRole('heading', { name: '이제 로그인하지 않아도 돼요' })).toBeVisible();
  for (const hash of ['#/t/class', '#/t/admin', '#/t/admin/roster', '#/t/admin/prayers', `#/t/class/${TOKEN}`]) {
    await page.goto(hash);
    await expect(page.getByRole('heading', { name: '이제 로그인하지 않아도 돼요' })).toBeVisible();
    await expect(page.getByText(/윤가온/)).toHaveCount(0);
  }
  // 로그인한 채로 기도 제목은 보낼 수 있다
  await page.getByRole('link', { name: '주보 보기' }).click();
  await page.getByRole('tab', { name: '기도' }).click();
  await send(page, '로그인한 채 보낸 글');
});
