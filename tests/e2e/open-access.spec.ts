// 누구나 들어와 읽는 사이트(docs/intent/open-access.md): 로그인 없이 주보 한 장을 읽고, 기도 제목은 Google 계정으로
// 로그인해 보내고 읽는 사람 한 명만 읽는다. 예전 개인 링크는 같은 화면으로 열리고 토큰은 주소에서 사라진다.
import { expect, test, type Page } from '@playwright/test';
import { collection, doc, getDocs, serverTimestamp, setDoc, Timestamp } from 'firebase/firestore';
import { formatMonthDay, nearestSunday, toDateId } from '../../src/lib/dates';
import { closeVisitors, expectToast, loginAsEmu, openTab, openVisitor, storyPage } from './helpers';
import { clear, readRaw, seed } from './seed';

const PASTOR = 'pastor@example.com'; // 기도 읽는 사람이 될 관리자
const CHIEF = 'chief@example.com'; // 다른 관리자(부장)
const OLD_TEACHER = 'teacher@example.com'; // 예전에 초대받은 반 선생님
const TOKEN = 'openAccessOldToken_001'; // 22자: 예전에 나눠 준 개인 링크
const SUNDAY = toDateId(nearestSunday(new Date()));
const TODAY = formatMonthDay(toDateId(new Date()));

test.afterEach(closeVisitors);

/** Auth 에뮬레이터의 사용자 목록에서 이메일이 있는 계정(익명 세션은 뺀다). */
async function accounts(): Promise<{ localId: string; email: string }[]> {
  const res = await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/projects/demo-jungdeungbu/accounts:query', {
    method: 'POST',
    headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
    body: JSON.stringify({ returnUserInfo: true }),
  });
  expect(res.ok).toBe(true);
  const body = await res.json() as { userInfo?: { localId: string; email?: string }[] };
  return (body.userInfo ?? []).flatMap((u) => (u.email ? [{ localId: u.localId, email: u.email }] : []));
}

/** 기도 제목을 보내는 데만 쓰는 시험 계정. Auth 에뮬레이터는 시험 사이에 비워지지 않으므로 먼저 지워 둔다. */
const SENDERS = ['visitor@example.com', 'gaon@example.com', 'narae@example.com'];

test.beforeEach(async () => {
  for (const account of (await accounts()).filter((a) => SENDERS.includes(a.email))) {
    const res = await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/projects/demo-jungdeungbu/accounts:delete', {
      method: 'POST',
      headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
      body: JSON.stringify({ localId: account.localId }),
    });
    expect(res.ok).toBe(true);
  }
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

/**
 * 기도 제목을 적어 보낸다. 에뮬레이터에서는 Google 로그인 창 대신 「에뮬레이터 계정」 칸의 주소로 로그인한다
 * (비워 두면 visitor@example.com · 견본 방문자).
 */
async function send(page: Page, text: string, name = '', account = ''): Promise<void> {
  await page.getByRole('textbox', { name: '기도 제목' }).fill(text);
  if (name) await page.getByLabel('이름').fill(name);
  if (account) await page.getByLabel('에뮬레이터 계정').fill(account);
  await page.getByRole('button', { name: '목사님께 보내기' }).click();
  await expect(page.getByRole('heading', { name: '함께 기도할게요' })).toBeVisible();
}


/** 관리 → 기도 제목 화면의 한 글 */
const row = (page: Page, text: string) => page.getByRole('listitem').filter({ hasText: text });

test('처음 온 사람이 주소만 열면 로그인 없이 네 탭을 읽는다: 새 친구·생일·섬기는 분·연락처까지', async ({ browser }) => {
  const { page } = await openVisitor(browser, '');
  await expect(page.getByRole('tablist', { name: '메뉴', exact: true }).getByRole('tab')).toHaveText(['이번 주', '소식', '우리 반', '안내', '리조이스']);
  await expect(page.getByRole('tab', { name: '이번 주' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('[data-mast]')).toContainText('제 1 호');
  await expect(page.getByRole('table', { name: '예배 순서' })).toContainText('함께 걷는 길');
  await expect((await storyPage(page, 'newfriends')).getByRole('list', { name: '새 친구' })).toContainText('서다온');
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
  // 관리자가 들어가는 길은 「안내」 맨 아래의 조용한 한 줄
  await openTab(page, '안내');
  await expect(page.getByRole('link', { name: '관리자 로그인' })).toHaveAttribute('href', '#/t');
});

test('예전 개인 링크는 같은 화면으로 열리고, 토큰은 주소와 이 기기에서 사라진다', async ({ browser }) => {
  const { page } = await openVisitor(browser, '');
  await expect(page.getByRole('tablist', { name: '메뉴' })).toBeVisible();
  const cases: [string, string, string][] = [
    [`#/s/${TOKEN}`, '#/', '이번 주'],
    [`#/s/${TOKEN}/home`, '#/', '이번 주'],
    [`#/s/${TOKEN}/me`, '#/', '이번 주'],
    [`#/s/${TOKEN}/prayer`, '#/prayer', '이번 주'],
    [`#/s/${TOKEN}/sermon`, '#/sermon', '이번 주'],
    [`#/s/${TOKEN}/bulletin/${SUNDAY}`, `#/bulletin/${SUNDAY}`, '이번 주'],
    [`#/s/${TOKEN}/news`, '#/news', '소식'],
    ['#/s/not-a-token', '#/', '이번 주'],
    ['#/nowhere', '#/', '이번 주'],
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
    await expect(page.getByRole('table', { name: '예배 순서' })).toBeVisible();
    await page.evaluate((hash) => { location.hash = hash; }, legacy);
    await expect.poll(() => new URL(page.url()).hash).toBe('#/');
  }

  // 개인 화면(「나」)은 없고 이름으로 부르지 않는다
  await page.goto('about:blank');
  await page.goto(`#/s/${TOKEN}`);
  await expect(page.getByRole('table', { name: '예배 순서' })).toBeVisible();
  await expect(page.getByRole('tab', { name: '나', exact: true })).toHaveCount(0);
  await expect(page.getByText(/연속 출석/)).toHaveCount(0);
});

test('Google 계정으로 로그인해 기도 제목을 보내고, 보낸 글과 로그인은 이 기기에 남지 않는다', async ({ browser }) => {
  // 어느 화면에서나 떠 있는 「기도 제목」 단추로 연다(`#/prayer` 주소로 와도 같은 쓰기 화면이 열린다)
  const { page } = await openVisitor(browser, '#/news');
  await page.getByRole('button', { name: '기도 제목' }).click();
  const sheet = page.getByRole('dialog');
  await expect(sheet).toHaveAccessibleName('기도 제목');
  // 쓰기 전에 누가 읽는지 먼저 말한다
  await expect(sheet.getByText('목사님 한 분만 읽어요.')).toBeVisible();
  // 보내기 전에: 로그인해야 하고, 계정의 이름과 이메일이 함께 간다는 것도 먼저 말한다
  await expect(sheet.getByText(/Google 계정으로 로그인하고, 그 계정의 이메일 주소가 글과 함께 목사님께 전해져요/)).toBeVisible();
  await expect(sheet.getByText('누르면 Google 로그인 창이 열리고, 고른 계정으로 보내요. 이 앱에는 로그인을 남기지 않아요.')).toBeVisible();
  // 무엇을 받아 언제 지우는지: 접어 두었다가 누르면 보인다
  await expect(sheet.getByText('보낸 날부터 90일이 지나면 지워요')).toBeHidden();
  await sheet.getByText('보낸 글과 이메일은 어떻게 되나요?').click();
  await expect(sheet.getByText('보낸 날부터 90일이 지나면 지워요')).toBeVisible();
  await expect(sheet.getByText('목사님께 말하면 바로 지워요')).toBeVisible();
  await sheet.getByText('보낸 글과 이메일은 어떻게 되나요?').click();
  // 예전의 「우리 반 / 선생님만」 고르기와 반 목록은 없다
  await expect(sheet.getByRole('radio')).toHaveCount(0);
  await expect(sheet.getByRole('listitem')).toHaveCount(0);

  // 빈 글은 보내지 않는다
  await page.getByRole('button', { name: '목사님께 보내기' }).click();
  await expect(page.getByText('기도 제목을 적어 주세요')).toBeVisible();

  // 적다가 닫은 글과 이름은 남지 않는다: 같은 기기에서 다음에 여는 사람에게 보이지 않는다
  await page.getByRole('textbox', { name: '기도 제목' }).fill('보내지 않고 닫는 글');
  await page.getByLabel('이름').fill('다온');
  // 적던 글이 있으면 바깥을 누르거나 Esc 를 눌러도 닫히지 않는다(잘못 눌러 글이 사라지지 않게)
  await page.mouse.click(5, 5);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('textbox', { name: '기도 제목' })).toHaveValue('보내지 않고 닫는 글');
  await sheet.getByRole('button', { name: '닫기' }).click();
  await expect(sheet).toBeHidden();
  await page.getByRole('button', { name: '기도 제목' }).click();
  await expect(page.getByRole('textbox', { name: '기도 제목' })).toHaveValue('');
  await expect(page.getByLabel('이름')).toHaveValue('');

  await send(page, '할머니가 빨리 나으시게', '가온', 'gaon@example.com');
  await expect(page.getByText('할머니가 빨리 나으시게')).toHaveCount(0);
  // 어느 계정으로 갔는지 보낸 뒤에 보여 주고, 함께 쓰는 기기라면 Google 에서도 로그아웃하라고 알린다
  await expect(page.locator('[data-account]')).toHaveText('gaon@example.com');
  await expect(sheet.getByText('함께 쓰는 기기라면 Google에서도 로그아웃해 주세요.')).toBeVisible();
  // 보내려고 처음 생긴 계정 기록은 사용자 목록에 남기지 않는다
  expect((await accounts()).map((a) => a.email)).not.toContain('gaon@example.com');
  // 이 기기의 브라우저 저장소에도 글과 로그인한 계정이 남지 않는다(같은 기기를 쓰는 다음 사람이 꺼내 볼 수 없게)
  const left = await page.evaluate(async (needles) => {
    const found = (text: string) => needles.some((needle) => text.includes(needle));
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
        if (found(JSON.stringify(rows))) hits.push(`${info.name}/${store}`);
      }
      db.close();
    }
    const local = Object.keys(localStorage).filter((k) => found(localStorage.getItem(k) ?? ''));
    const session = Object.keys(sessionStorage).filter((k) => found(sessionStorage.getItem(k) ?? ''));
    return [...hits, ...local, ...session];
  }, ['할머니가 빨리 나으시게', 'gaon@example.com']);
  expect(left).toEqual([]);
  await expect(page.getByText('이 화면에 다시 나오지 않아요', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: '하나 더 보내기' }).click();
  await expect(page.getByRole('textbox', { name: '기도 제목' })).toHaveValue('');
  await page.getByLabel('이름').fill('');
  // 계정 칸도 비어 있다: 앞사람의 계정이 이어지지 않는다. 이름을 비우면 계정에 적힌 이름으로 간다
  await expect(page.getByLabel('에뮬레이터 계정')).toHaveValue('');
  await send(page, '이름 없이 보내는 글');
  // 닫으면 읽던 화면(소식)으로 돌아오고, 다시 열면 처음부터다
  await sheet.getByRole('button', { name: '닫기' }).click();
  await expect(sheet).toBeHidden();
  await expect(page.getByRole('tab', { name: '소식' })).toHaveAttribute('aria-selected', 'true');
  await page.getByRole('button', { name: '기도 제목' }).click();
  await expect(page.getByRole('textbox', { name: '기도 제목' })).toHaveValue('');
  await page.reload();
  await expect(page.getByText(/할머니가|이름 없이 보내는/)).toHaveCount(0);

  // 저장된 문서에는 이름·이메일·글·시각만 있다(계정 ID 같은 다른 값은 없다)
  await seed(async (db) => {
    const snap = await getDocs(collection(db, 'prayerInbox'));
    expect(snap.docs.map((d) => Object.keys(d.data()).sort().join())).toEqual(['createdAt,email,name,text', 'createdAt,email,name,text']);
    expect(snap.docs.map((d) => `${d.data().name} ${d.data().email}`).sort()).toEqual(['가온 gaon@example.com', '견본 방문자 visitor@example.com']);
  });
  // 기도 제목을 보내려고 한 로그인은 앱의 로그인이 아니다: 관리자 화면은 여전히 로그인 전이다
  await page.goto('#/t');
  await expect(page.getByRole('button', { name: '에뮬레이터 로그인' })).toBeVisible();
});

test('카카오톡 안 브라우저에서는 적는 칸 대신 바깥 브라우저로 여는 길을 알려 준다', async ({ browser }) => {
  const context = await browser.newContext({
    baseURL: test.info().project.use.baseURL,
    viewport: { width: 390, height: 844 },
    userAgent: 'Mozilla/5.0 (Linux; Android 14; SM-S921N; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/130.0.0.0 Mobile Safari/537.36 KAKAOTALK/11.2.0 (INAPP)',
  });
  try {
    const page = await context.newPage();
    await page.goto('#/news');
    await page.getByRole('button', { name: '기도 제목' }).click();
    const sheet = page.getByRole('dialog', { name: '기도 제목' });
    await expect(sheet.getByRole('note')).toContainText('카카오톡 안에서는 Google 로그인이 안 돼서 보낼 수 없어요');
    // 적고 나서야 못 보낸다는 것을 알게 하지 않는다: 글 칸과 보내기 단추가 없다
    await expect(sheet.getByRole('textbox', { name: '기도 제목', exact: true })).toHaveCount(0);
    await expect(sheet.getByRole('button', { name: '목사님께 보내기' })).toHaveCount(0);
    // 바깥 브라우저에서는 기도 제목 창이 바로 열리는 주소
    await expect(sheet.getByLabel('기도 제목 쓰는 주소')).toHaveValue(/#\/prayer$/);
    await expect(sheet.getByRole('link', { name: 'Chrome으로 열기' })).toHaveAttribute('href', /^kakaotalk:\/\/web\/openExternal\?url=.*%23%2Fprayer$/);
    await expect(sheet.getByRole('button', { name: '주소 복사' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await sheet.getByRole('button', { name: '닫기' }).click();
    await expect(sheet).toBeHidden();
  } finally {
    await context.close();
  }
});

test('보내지 못한 뒤에는 로그인도 거둔다: 다음에 누르면 새로 고른 계정으로 간다', async ({ browser }) => {
  test.setTimeout(60_000);
  const { page } = await openVisitor(browser, '#/prayer');
  // 로그인은 되지만 글은 닿지 못하게: 기도함으로 가는 길만 끊는다
  await page.route('**/127.0.0.1:8080/**', (route) => route.abort());
  await page.getByRole('textbox', { name: '기도 제목' }).fill('닿지 못한 글');
  await page.getByLabel('에뮬레이터 계정').fill('gaon@example.com');
  await page.getByRole('button', { name: '목사님께 보내기' }).click();
  await expect(page.getByRole('dialog').getByRole('alert').filter({ hasText: '아직 보내지 못했어요' })).toBeVisible({ timeout: 25_000 });
  await expect(page.getByRole('textbox', { name: '기도 제목' })).toHaveValue('닿지 못한 글');
  // 보내지 못한 계정의 기록도 남기지 않는다
  await expect.poll(async () => (await accounts()).map((a) => a.email)).not.toContain('gaon@example.com');

  // 같은 창에서 다음 사람이 글을 바꿔 보낸다: 앞사람 계정이 아니라 새로 고른 계정으로 간다
  await page.unroute('**/127.0.0.1:8080/**');
  await send(page, '다음 사람이 보낸 글', '', 'narae@example.com');
  await expect(page.locator('[data-account]')).toHaveText('narae@example.com');
  await seed(async (db) => {
    const snap = await getDocs(collection(db, 'prayerInbox'));
    expect(snap.docs.map((d) => `${d.data().text} ${d.data().email}`)).toEqual(['다음 사람이 보낸 글 narae@example.com']);
  });
});

test('로그인 창을 기다리는 동안 그만둘 수 있고, 뒤늦게 끝난 로그인으로는 보내지 않는다', async ({ browser }) => {
  const { page } = await openVisitor(browser, '#/prayer');
  // 로그인 창을 다른 탭에 두고 돌아온 것처럼: 로그인 응답을 붙잡아 둔다
  let release!: () => void;
  const held = new Promise<void>((resolve) => { release = resolve; });
  await page.route('**/127.0.0.1:9099/**', async (route) => { await held; await route.continue(); });
  await page.getByRole('textbox', { name: '기도 제목' }).fill('기다리다 그만둔 글');
  await page.getByLabel('에뮬레이터 계정').fill('gaon@example.com');
  await page.getByRole('button', { name: '목사님께 보내기' }).click();
  const sheet = page.getByRole('dialog', { name: '기도 제목' });
  await expect(sheet.getByText('Google 로그인 창에서 계정을 골라 주세요.', { exact: false })).toBeVisible();
  // 기다리는 동안에도 닫기는 눌린다(잠기지 않는다)
  await expect(sheet.getByRole('button', { name: '닫기' })).toBeEnabled();
  await sheet.getByRole('button', { name: '로그인 취소' }).click();
  await expect(page.getByRole('button', { name: '목사님께 보내기' })).toBeEnabled();
  await expect(page.getByRole('textbox', { name: '기도 제목' })).toHaveValue('기다리다 그만둔 글');
  // 붙잡아 둔 로그인이 뒤늦게 끝나도 글은 가지 않고, 그 로그인과 계정 기록도 거둔다
  release(); // 이 뒤의 요청은 붙잡지 않고 바로 지나간다
  await expect.poll(async () => (await accounts()).map((a) => a.email), { timeout: 10_000 }).not.toContain('gaon@example.com');
  await seed(async (db) => expect((await getDocs(collection(db, 'prayerInbox'))).size).toBe(0));
  await expect(page.getByRole('heading', { name: '함께 기도할게요' })).toHaveCount(0);
  // 다시 누르면 평소처럼 간다
  await send(page, '다시 보낸 글', '', 'narae@example.com');
  await seed(async (db) => {
    const snap = await getDocs(collection(db, 'prayerInbox'));
    expect(snap.docs.map((d) => `${d.data().text} ${d.data().email}`)).toEqual(['다시 보낸 글 narae@example.com']);
  });
});

test('오프라인에서는 기도 제목을 받아 두지 않는다: 알리고, 적은 글은 그대로 둔다', async ({ browser }) => {
  const { page } = await openVisitor(browser, '#/prayer');
  await page.getByRole('textbox', { name: '기도 제목' }).fill('연결이 끊겼을 때 적은 글');
  await page.getByLabel('이름').fill('가온');
  await page.context().setOffline(true);
  await page.getByRole('button', { name: '목사님께 보내기' }).click();
  // 보내지 못했다는 말은 창 안에, 눈에 보이게 나온다(창 밖의 알림 쪽지는 창에 가려 보이지 않는다)
  const failed = page.getByRole('dialog').getByRole('alert').filter({ hasText: '아직 보내지 못했어요' });
  await expect(failed).toBeVisible();
  await expect(failed).toBeInViewport();
  const box = (await failed.boundingBox())!;
  expect(await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest('[role="alert"]') !== null,
    [box.x + box.width / 2, box.y + box.height / 2])).toBe(true);
  await expect(page.getByRole('heading', { name: '함께 기도할게요' })).toHaveCount(0);
  await expect(page.getByRole('textbox', { name: '기도 제목' })).toHaveValue('연결이 끊겼을 때 적은 글');
  // 「연결되면 저장돼요」라고 약속하지 않는다(기기에 대기열을 남기지 않으므로)
  await expect(page.getByText(/연결되면 저장돼요/)).toHaveCount(0);

  // 다시 이어지면 같은 글을 그대로 보낸다. 보낸 뒤에는 이름 칸도 비운다
  await page.context().setOffline(false);
  await page.getByRole('button', { name: '목사님께 보내기' }).click();
  await expect(page.getByRole('heading', { name: '함께 기도할게요' })).toBeVisible();
  // 누른 단추가 사라질 때 초점이 길을 잃지 않는다: 보낸 뒤에는 확인 글, 하나 더 쓸 때는 글 칸
  await expect(page.getByRole('dialog').getByRole('status')).toBeFocused();
  await page.getByRole('button', { name: '하나 더 보내기' }).click();
  await expect(page.getByLabel('이름')).toHaveValue('');
  await expect(page.getByRole('textbox', { name: '기도 제목' })).toHaveValue('');
  await expect(page.getByRole('textbox', { name: '기도 제목' })).toBeFocused();
});

test('기도 창은 화면이 바뀌면 함께 닫히고, 적던 글은 남지 않는다', async ({ browser }) => {
  // 단추로 연 뒤 뒤로 가기: 창이 남아 다른 화면 위에 떠 있지 않는다
  const { page } = await openVisitor(browser, '#/');
  await page.getByRole('tab', { name: '소식' }).click();
  await expect(page).toHaveURL(/#\/news$/);
  await page.getByRole('button', { name: '기도 제목' }).click();
  await page.getByRole('textbox', { name: '기도 제목' }).fill('뒤로 가기 전에 적은 글');
  await page.goBack();
  await expect(page).toHaveURL((url) => url.hash === '#/');
  await expect(page.getByRole('dialog')).toBeHidden();
  await page.getByRole('button', { name: '기도 제목' }).click();
  await expect(page.getByRole('textbox', { name: '기도 제목' })).toHaveValue('');
  await page.getByRole('dialog').getByRole('button', { name: '닫기' }).click();

  // `#/prayer` 주소로 열어 적다가 뒤로 가도 마찬가지다
  await page.goto('#/prayer');
  await page.getByRole('textbox', { name: '기도 제목' }).fill('주소로 열어 적은 글');
  await page.getByLabel('이름').fill('가온');
  await page.goBack();
  await expect(page.getByRole('dialog')).toBeHidden();
  await page.getByRole('button', { name: '기도 제목' }).click();
  await expect(page.getByRole('textbox', { name: '기도 제목' })).toHaveValue('');
  await expect(page.getByLabel('이름')).toHaveValue('');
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
  await expect(item.locator('[data-email]')).toHaveText('visitor@example.com');
  await visitor.getByRole('button', { name: '하나 더 보내기' }).click();
  await visitor.getByLabel('이름').fill('');
  await send(visitor, '이름 없이 보내는 글', '', 'narae@example.com');
  // 전부터 있던 계정(관리자)이 자기 계정으로 보내면 그 계정은 지우지 않는다: 지우면 계정 ID 가 바뀌어 읽는 권한을 잃는다
  const reader = (await accounts()).find((a) => a.email === PASTOR)?.localId;
  expect(reader).toBeTruthy();
  await visitor.getByRole('button', { name: '하나 더 보내기' }).click();
  await send(visitor, '목사님이 직접 보낸 글', '', PASTOR);
  const kept = await accounts();
  expect(kept.find((a) => a.email === PASTOR)?.localId).toBe(reader);
  // 보내기만 한 계정들은 사용자 목록에 남지 않는다(다른 시험이 만든 관리자 계정은 에뮬레이터에 남아 있을 수 있다)
  const emails = kept.map((a) => a.email);
  expect(emails).not.toContain('visitor@example.com');
  expect(emails).not.toContain('narae@example.com');
  // 로그인을 받기 전에 이름 없이 들어온 예전 글도 그대로 읽힌다
  await seed((db) => setDoc(doc(db, 'prayerInbox', 'before'), { name: '', text: '예전에 이름 없이 온 글', createdAt: Timestamp.now() }));
  await page.reload();
  // 이름을 비우고 보내면 계정에 적힌 이름과 이메일이 보인다
  await expect(row(page, '이름 없이 보내는 글')).toContainText('견본 방문자');
  await expect(row(page, '이름 없이 보내는 글').locator('[data-email]')).toHaveText('narae@example.com');
  await expect(row(page, '목사님이 직접 보낸 글').locator('[data-email]')).toHaveText(PASTOR);
  await expect(row(page, '예전에 이름 없이 온 글').getByText('이름 없이', { exact: true })).toBeVisible();
  await expect(row(page, '예전에 이름 없이 온 글').locator('[data-email]')).toHaveCount(0);

  // 지우기: 확인 뒤 사라진다
  await row(page, '시험을 차분하게 볼 수 있게').getByRole('button', { name: /글 삭제$/ }).click();
  await page.getByRole('button', { name: '삭제하기' }).click();
  await expectToast(page, '삭제했어요');
  await expect(row(page, '시험을 차분하게 볼 수 있게')).toHaveCount(0);
  await expect(row(page, '이름 없이 보내는 글')).toBeVisible();
});

// 2027-01-01 P의 결정: 기도 제목과 이메일은 보낸 날부터 90일 뒤에 지운다(읽는 사람이 기도함을 열 때)
test('기도함을 열면 90일이 지난 글은 이메일과 함께 지워지고, 곧 지워질 글에는 남은 날을 알린다', async ({ page }) => {
  const day = 86_400_000;
  const at = (daysAgo: number) => Timestamp.fromMillis(Date.now() - daysAgo * day);
  await seed(async (db) => {
    await setDoc(doc(db, 'prayerInbox', 'old'), { name: '가온', email: 'gaon@example.com', text: '석 달도 더 된 글', createdAt: at(100) });
    await setDoc(doc(db, 'prayerInbox', 'soon'), { name: '나래', email: 'narae@example.com', text: '곧 지워질 글', createdAt: at(80.5) });
    await setDoc(doc(db, 'prayerInbox', 'fresh'), { name: '다온', email: 'daon@example.com', text: '어제 온 글', createdAt: at(1) });
    // 예전(개인 링크 시절) 글은 이 기간과 상관없이 남는다
    await setDoc(doc(db, 'prayers', 'legacy'), { authorUid: 'x', studentName: '윤가온', classId: 'classA', text: '예전에 선생님께만 보낸 글', createdAt: at(200) });
  });
  await loginAsEmu(page, PASTOR, '한빛');
  const uid = (await accounts()).find((a) => a.email === PASTOR)?.localId;
  expect(uid).toBeTruthy();
  await seed((db) => setDoc(doc(db, 'roles', 'prayerReader'), { uid, name: '한빛 목사님' }));
  await page.goto('#/t/admin/prayers');
  await expect(row(page, '어제 온 글')).toBeVisible();
  await expect(page.getByRole('note')).toContainText('보낸 지 90일이 지난 글은 이 화면을 열 때 이메일과 함께 지워져요');
  await expect(page.getByRole('status').filter({ hasText: '90일이 지난 기도 제목 1개를 지웠어요.' })).toBeVisible();
  await expect(row(page, '석 달도 더 된 글')).toHaveCount(0);
  await expect(row(page, '곧 지워질 글')).toContainText('10일 뒤에 지워져요');
  await expect(row(page, '어제 온 글')).not.toContainText('지워져요');
  await seed(async (db) => {
    expect((await getDocs(collection(db, 'prayerInbox'))).docs.map((d) => d.id).sort()).toEqual(['fresh', 'soon']);
    expect((await getDocs(collection(db, 'prayers'))).size).toBe(1);
  });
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
  await page.getByRole('button', { name: '기도 제목' }).click();
  await send(page, '로그인한 채 보낸 글');
});
