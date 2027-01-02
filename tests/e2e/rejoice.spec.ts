// 리조이스 탭(docs/intent/rejoice-tab.md): 관리하는 분이 주일을 골라 찬양의 제목과 유튜브 링크를 올리면,
// 누구나(로그인 없이) 「리조이스」 탭에서 그 자리에서 듣는다. 한 곡이 끝나면 다음 곡으로 넘어가고, 지난 찬양은 남는다.
// 유튜브에는 나가지 않는다: 재생 틀의 주소를 가로채, 실제 재생기와 같은 글을 주고받는 작은 가짜 재생기를 돌려준다.
import { expect, test, type Page } from '@playwright/test';
import { doc, setDoc } from 'firebase/firestore';
import { formatMonthDay, nearestSunday, shiftDateId, toDateId } from '../../src/lib/dates';
import { comingSunday } from '../../src/lib/rejoice';
import { closeVisitors, expectToast, loginAsEmu, openTab, openVisitor } from './helpers';
import { clear, readRaw, seed, seedAdmin } from './seed';

const ADMIN = 'rejoice-admin@example.com';
const TODAY = toDateId(new Date());
const THIS_SUNDAY = toDateId(nearestSunday(new Date()));
/** 올리는 화면이 여는 주일이자 탭 맨 위에 서는 주일 */
const COMING = comingSunday(THIS_SUNDAY, TODAY);
const LAST = shiftDateId(COMING, -7);
const OLDER = shiftDateId(COMING, -14);
const FAR = shiftDateId(COMING, 7);

// 지어낸 영상 ID(11자). 실제 영상과 무관하다
const A = 'aaaaaaaaaa1';
const B = 'bbbbbbbbbb2';
const C = 'cccccccccc3';
const OLD = 'ooooooooo_4';

/** 가짜 재생기: 인사를 받으면 준비됐다고 답하고, 명령대로 상태를 알린다. 「끝」「막힘」 단추로 끝남·오류를 흉내 낸다. */
const FAKE_PLAYER = `<!doctype html><meta charset="utf-8"><title>fake player</title>
<p id="v"></p><p id="ref"></p><button id="end">끝</button><button id="block">막힘</button>
<script>
  let host = null;
  const v = document.getElementById('v');
  v.textContent = location.pathname.split('/').pop();
  document.getElementById('ref').textContent = document.referrer;
  const say = (event, info) => host && host.source.postMessage(JSON.stringify({ event, info, id: host.id, channel: 'widget' }), host.origin);
  addEventListener('message', (e) => {
    const m = JSON.parse(e.data);
    if (m.event === 'listening') {
      host = { source: e.source, origin: e.origin, id: m.id };
      // 바로 틀기로 연 틀은 인사 때 이미 틀고 있다(실제 재생기는 첫 소식에 그때의 상태를 싣는다)
      say('initialDelivery', { playerState: new URLSearchParams(location.search).get('autoplay') === '1' ? 1 : -1 });
      say('onReady', null);
      return;
    }
    if (m.event !== 'command') return;
    if (m.func === 'loadVideoById') { v.textContent = m.args[0]; say('onStateChange', 3); say('onStateChange', 1); }
    if (m.func === 'playVideo') say('onStateChange', 1);
    if (m.func === 'pauseVideo') say('onStateChange', 2);
  });
  document.getElementById('end').onclick = () => say('onStateChange', 0);
  document.getElementById('block').onclick = () => say('onError', 150);
</script>`;

async function fakeYouTube(page: Page): Promise<void> {
  await page.route('https://www.youtube-nocookie.com/**', (route) => route.fulfill({ contentType: 'text/html', body: FAKE_PLAYER }));
  // 영상의 작은 그림: 있는 영상은 320px 그림이, 없는 영상은 404 와 함께 120px 회색 그림이 온다(2027-01-02 실제 유튜브에서 잰 값)
  await page.route('https://i.ytimg.com/**', (route) => {
    const real = route.request().url().includes(`/vi/${A}/`);
    return route.fulfill({
      status: real ? 200 : 404,
      contentType: 'image/svg+xml',
      body: `<svg xmlns="http://www.w3.org/2000/svg" width="${real ? 320 : 120}" height="${real ? 180 : 90}"><rect width="100%" height="100%" fill="#888"/></svg>`,
    });
  });
}

const player = (page: Page) => page.frameLocator('iframe[title^="찬양 영상"]');
const songs = (page: Page) => page.getByRole('list', { name: '곡 목록' }).getByRole('listitem');

test.afterEach(closeVisitors);

test.beforeEach(async () => {
  await clear();
  await seedAdmin(ADMIN);
});

test('올리기: 주일을 골라 제목과 링크를 적고 순서를 바꿔 저장하면 누구나 탭에서 듣는다', async ({ page, browser }) => {
  await fakeYouTube(page);
  await loginAsEmu(page, ADMIN, '관리자');
  await page.getByRole('tab', { name: '관리' }).click();
  await page.getByRole('link', { name: /^리조이스/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: '리조이스' })).toBeVisible();
  // 다가오는 주일로 연다(월~목에도 지난 주일이 아니다)
  const stepper = page.getByRole('group', { name: '찬양을 부를 주일' });
  await expect(stepper.getByRole('status').first()).toHaveText(`${formatMonthDay(COMING)} 주일`);
  await expect(page.getByText('저장하면 「리조이스」 탭 맨 위에 바로 나와요.')).toBeVisible();
  const save = page.getByRole('button', { name: '저장', exact: true });
  await expect(save).toBeDisabled();

  // 첫 줄: 제목만 적고 저장하면 링크를 달라고 알린다
  await page.getByLabel('1번 곡 제목').fill('은혜 아니면');
  await save.click();
  await expect(page.getByRole('alert').filter({ hasText: '유튜브 링크를 붙여 넣어 주세요.' }).first()).toBeVisible();
  expect(await readRaw(`rejoice/${COMING}`)).toBeUndefined();
  // 유튜브가 아닌 주소는 그 자리에서 알린다
  await page.getByLabel('1번 유튜브 링크').fill('https://example.com/watch?v=abc');
  await expect(page.getByRole('alert').filter({ hasText: '유튜브 영상 주소가 아니에요.' }).first()).toBeVisible();
  // 모양만 맞고 없는 영상이면(유튜브가 회색 그림을 준다) 찾았다고 말하지 않고 열어서 확인하게 한다
  await page.getByLabel('1번 유튜브 링크').fill('https://youtu.be/no_such_vid');
  await expect(page.getByText('영상을 확인하지 못했어요. 열어서 확인해 주세요.')).toHaveCount(1);
  await expect(page.getByText('영상을 찾았어요')).toHaveCount(0);
  // 「공유 → 링크 복사」한 주소: 영상의 그림을 실제로 받았을 때만 찾았다고 말한다
  await page.getByLabel('1번 유튜브 링크').fill(`https://youtu.be/${A}?si=share_code`);
  await expect(page.getByText('영상을 찾았어요')).toHaveCount(1);
  await expect(page.getByText('영상을 확인하지 못했어요. 열어서 확인해 주세요.')).toHaveCount(0);
  await expect(page.getByRole('link', { name: '1번 곡 유튜브에서 보기' })).toHaveAttribute('href', `https://www.youtube.com/watch?v=${A}`);

  await page.getByRole('button', { name: '곡 더하기' }).click();
  await expect(page.getByLabel('2번 곡 제목')).toBeFocused();
  await page.getByLabel('2번 곡 제목').fill('주의 집에 거하는 자');
  await page.getByLabel('2번 유튜브 링크').fill(`https://www.youtube.com/watch?v=${B}&t=12s`);
  await page.getByRole('button', { name: '곡 더하기' }).click();
  await page.getByLabel('3번 곡 제목').fill('지울 곡');
  await page.getByLabel('3번 유튜브 링크').fill(`https://m.youtube.com/shorts/${C}`);
  // 순서 바꾸기와 지우기
  await page.getByRole('button', { name: '2번 곡 위로' }).click();
  await expect(page.getByLabel('1번 곡 제목')).toHaveValue('주의 집에 거하는 자');
  // 옮긴 줄의 같은 쪽 단추에 초점이 남는다(키보드로 이어서 옮긴다). 끝에 닿아 그 단추가 꺼지면 반대쪽 단추로 간다
  await expect(page.getByRole('button', { name: '1번 곡 아래로' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: '2번 곡 아래로' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('3번 곡 제목')).toHaveValue('주의 집에 거하는 자');
  await expect(page.getByRole('button', { name: '3번 곡 위로' })).toBeFocused();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('1번 곡 제목')).toHaveValue('주의 집에 거하는 자');
  await page.getByRole('button', { name: '3번 곡 지우기' }).click();
  await expect(page.getByLabel('3번 곡 제목')).toHaveCount(0);
  // 잘못 지웠으면 바로 되돌린다(초점이 되돌리기에 가 있다)
  await expect(page.getByText('「지울 곡」 줄을 지웠어요.')).toBeVisible();
  await expect(page.getByRole('button', { name: '되돌리기' })).toBeFocused();
  await page.getByRole('button', { name: '되돌리기' }).click();
  await expect(page.getByLabel('3번 곡 제목')).toHaveValue('지울 곡');
  await expect(page.getByLabel('3번 유튜브 링크')).toHaveValue(`https://m.youtube.com/shorts/${C}`);
  await page.getByRole('button', { name: '3번 곡 지우기' }).click();
  await expect(page.getByLabel('3번 곡 제목')).toHaveCount(0);

  await save.click();
  await expectToast(page, `저장했어요. ${formatMonthDay(COMING)} 주일 찬양 2곡을 올렸어요`);
  await expect(save).toBeDisabled();
  // 저장된 것: 제목과 영상 ID 뿐(주소의 나머지는 버린다)
  const saved = await readRaw(`rejoice/${COMING}`);
  expect(saved?.date).toBe(COMING);
  expect(saved?.songs).toEqual([{ title: '주의 집에 거하는 자', videoId: B }, { title: '은혜 아니면', videoId: A }]);
  expect(Object.keys(saved ?? {}).sort()).toEqual(['date', 'songs', 'updatedAt', 'updatedBy']);

  // 로그인하지 않은 다른 기기
  const { page: visitor } = await openVisitor(browser);
  await fakeYouTube(visitor);
  await openTab(visitor, '리조이스');
  await expect(visitor.getByRole('heading', { level: 1, name: '리조이스' })).toBeVisible();
  await expect(songs(visitor)).toHaveText([/주의 집에 거하는 자/, /은혜 아니면/]);
  // 탭을 열자마자 첫 곡의 재생 틀이 떠 있다. 유튜브에는 사이트 주소까지만 알린다(알리지 않으면 재생기가 틀어 주지 않는다)
  const frame = visitor.locator('iframe[title^="찬양 영상"]');
  await expect(frame).toHaveAttribute('src', new RegExp(`^https://www\\.youtube-nocookie\\.com/embed/${B}\\?.*enablejsapi=1`));
  await expect(frame).toHaveAttribute('src', /playsinline=1/);
  await expect(frame).toHaveAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
  await expect(player(visitor).locator('#ref')).toHaveText('http://localhost:5173/');
});

test('듣기: 곡을 누르면 그 자리에서 틀고, 끝나면 다음 곡으로. 막힌 영상은 유튜브에서 열게 한다', async ({ page }) => {
  await seed(async (db) => {
    await setDoc(doc(db, 'rejoice', COMING), {
      date: COMING, updatedBy: 'seed', updatedAt: new Date(),
      songs: [{ title: '첫째 곡', videoId: A }, { title: '둘째 곡', videoId: B }, { title: '셋째 곡', videoId: C }],
    });
  });
  await fakeYouTube(page);
  await page.goto('#/rejoice');
  const now = page.locator('[data-part="rejoice"]');
  await expect(now.getByRole('heading', { name: '이번 주 찬양' })).toBeVisible();
  await expect(now).toContainText(`${formatMonthDay(COMING)} 주일 · 3곡`);
  await expect(now).toContainText('1 / 3');
  await expect(player(page).locator('#v')).toHaveText(A);
  // 재생기와 인사가 끝났다(그 전에 누르면 재생 틀을 새로 연다 — 아래 다른 시험)
  await expect(now.locator('[data-ready]')).toBeVisible();

  // 둘째 곡을 누른다: 같은 재생 틀에서 이어 튼다(틀을 새로 만들지 않는다)
  await page.getByRole('button', { name: '2번 둘째 곡 듣기' }).click();
  await expect(player(page).locator('#v')).toHaveText(B);
  await expect(now).toContainText('지금 듣는 곡');
  await expect(now).toContainText('2 / 3');
  await expect(page.getByRole('button', { name: '2번 둘째 곡 멈추기' })).toHaveAttribute('aria-current', 'true');
  await expect(page.locator('iframe[title^="찬양 영상"]')).toHaveAttribute('src', new RegExp(`/embed/${A}\\?`));
  // 듣던 곡을 다시 누르면 멈춘다
  await page.getByRole('button', { name: '2번 둘째 곡 멈추기' }).click();
  await expect(page.getByRole('button', { name: '2번 둘째 곡 듣기' })).toBeVisible();
  await page.getByRole('button', { name: '2번 둘째 곡 듣기' }).click();
  await expect(page.getByRole('button', { name: '2번 둘째 곡 멈추기' })).toBeVisible();

  // 곡이 끝나면 다음 곡으로 넘어간다
  await player(page).locator('#end').click();
  await expect(player(page).locator('#v')).toHaveText(C);
  await expect(now).toContainText('3 / 3');
  await expect(page.getByRole('button', { name: '3번 셋째 곡 멈추기' })).toBeVisible();
  // 마지막 곡이 끝나면 거기서 멈춘다
  await player(page).locator('#end').click();
  await expect(page.getByRole('button', { name: '3번 셋째 곡 듣기' })).toBeVisible();
  await expect(now).toContainText('3 / 3');

  // 여기서 틀 수 없는 영상: 알리고 유튜브에서 열게 한다
  await page.getByRole('button', { name: '1번 첫째 곡 듣기' }).click();
  await player(page).locator('#block').click();
  await expect(now.getByText('이 영상은 여기서 틀 수 없어요.')).toBeVisible();
  await expect(now.getByRole('link', { name: '유튜브에서 열기' })).toHaveAttribute('href', `https://www.youtube.com/watch?v=${A}`);

  // 다시 눌러 틀어지면 알림을 거둔다
  await page.getByRole('button', { name: '1번 첫째 곡 듣기' }).click();
  await expect(page.getByRole('button', { name: '1번 첫째 곡 멈추기' })).toBeVisible();
  await expect(now.getByText('이 영상은 여기서 틀 수 없어요.')).toHaveCount(0);
  // 저절로 이어진 곡이 틀 수 없는 영상이면 그 곡에 표시하고 다음 곡으로 넘어간다
  await player(page).locator('#end').click();
  await expect(player(page).locator('#v')).toHaveText(B);
  await player(page).locator('#block').click();
  await expect(player(page).locator('#v')).toHaveText(C);
  await expect(now).toContainText('3 / 3');
  await expect(songs(page).nth(1)).toContainText('유튜브에서 열어야 들을 수 있어요');
  await expect(songs(page).nth(2)).not.toContainText('유튜브에서 열어야');
  await expect(now.getByText('이 영상은 여기서 틀 수 없어요.')).toHaveCount(0);
  // 화면을 읽어 주는 기기에도 알린다: 건너뛴 까닭, 그리고 그 곡 단추의 이름
  await expect(now.getByRole('status').filter({ hasText: '2번 곡 「둘째 곡」: 여기서 틀 수 없어 다음 곡으로 넘어갔어요.' })).toHaveCount(1);
  await expect(page.getByRole('button', { name: '2번 둘째 곡 듣기 (유튜브에서 열어야 들을 수 있어요)' })).toBeVisible();
});

test('재생기가 아직 답하기 전에 곡을 누르면 재생 틀을 새로 열어 바로 튼다', async ({ page }) => {
  await seed(async (db) => {
    await setDoc(doc(db, 'rejoice', COMING), {
      date: COMING, updatedBy: 'seed', updatedAt: new Date(), songs: [{ title: '첫째 곡', videoId: A }, { title: '둘째 곡', videoId: B }],
    });
  });
  // 답하지 않는 재생기: 처음 연 틀만 인사를 받지 않는다
  await page.route('https://www.youtube-nocookie.com/**', (route) => route.fulfill({
    contentType: 'text/html',
    body: route.request().url().includes('autoplay=1') ? FAKE_PLAYER : '<!doctype html><title>silent</title>',
  }));
  await page.goto('#/rejoice');
  const now = page.locator('[data-part="rejoice"]');
  await page.getByRole('button', { name: '2번 둘째 곡 듣기' }).click();
  await expect(page.locator('iframe[title^="찬양 영상"]')).toHaveAttribute('src', new RegExp(`/embed/${B}\\?.*autoplay=1`));
  // 새 틀은 열리면서 이미 틀고 있다: 목록도 「멈추기」로 바뀐다
  await expect(page.getByRole('button', { name: '2번 둘째 곡 멈추기' })).toBeVisible();
  await expect(now).toContainText('지금 듣는 곡');
  // 그 뒤로는 같은 틀에서 이어 튼다
  await page.getByRole('button', { name: '1번 첫째 곡 듣기' }).click();
  await expect(player(page).locator('#v')).toHaveText(A);
  await expect(page.locator('iframe[title^="찬양 영상"]')).toHaveAttribute('src', new RegExp(`/embed/${B}\\?`));
});

test('지난 찬양은 남고, 다가오는 주일보다 먼 주일 것은 그 주가 될 때까지 보이지 않는다', async ({ page }) => {
  const week = (date: string, title: string, videoId: string) => ({
    date, updatedBy: 'seed', updatedAt: new Date(), songs: [{ title, videoId }],
  });
  await seed(async (db) => {
    await setDoc(doc(db, 'rejoice', FAR), week(FAR, '아직 먼 곡', C));
    await setDoc(doc(db, 'rejoice', LAST), week(LAST, '지난주 곡', B));
    await setDoc(doc(db, 'rejoice', OLDER), week(OLDER, '두 주 전 곡', OLD));
  });
  await fakeYouTube(page);
  await page.goto('#/rejoice');
  const past = page.locator('[data-part="rejoice-past"]');
  await expect(past.getByRole('heading', { name: '지난 찬양' })).toBeVisible();
  await expect(page.getByText('아직 먼 곡')).toHaveCount(0);

  if (COMING === THIS_SUNDAY) {
    // 금·토·일: 이번 주일 것이 아직 없다
    await expect(page.getByText('이번 주 찬양이 아직 없어요')).toBeVisible();
    await expect(past.getByRole('link')).toHaveText([new RegExp(`${formatMonthDay(LAST)} 주일.*지난주 곡`), new RegExp(`${formatMonthDay(OLDER)} 주일.*두 주 전 곡`)]);
  } else {
    // 월~목: 다가오는 주일 것이 아직 없으면 지난 주일(주보의 이번 주) 것이 맨 위에 남는다
    await expect(page.locator('[data-part="rejoice"]')).toContainText(`${formatMonthDay(LAST)} 주일 · 1곡`);
    await expect(past.getByRole('link')).toHaveText([new RegExp(`${formatMonthDay(OLDER)} 주일.*두 주 전 곡`)]);
  }

  // 지난 주일을 누르면 그 주일의 찬양을 다시 듣는다
  await past.getByRole('link', { name: new RegExp(`${formatMonthDay(OLDER)} 주일`) }).click();
  await expect(page).toHaveURL(new RegExp(`#/rejoice/${OLDER}$`));
  await expect(page.getByRole('heading', { level: 1, name: formatMonthDay(OLDER) })).toBeVisible();
  await expect(songs(page)).toHaveText([/두 주 전 곡/]);
  await expect(player(page).locator('#v')).toHaveText(OLD);
  await page.getByRole('link', { name: '리조이스' }).first().click();
  await expect(page).toHaveURL(/#\/rejoice$/);

  // 먼 주일은 주소로 열어도 보이지 않는다
  await page.goto(`#/rejoice/${FAR}`);
  await expect(page.getByText('이 주일의 찬양을 찾지 못했어요')).toBeVisible();
});

test('올리는 화면: 지난 곡을 가져오고, 고치다 주일을 옮기면 묻고, 곡을 다 지워 저장하면 그 주일이 비워진다', async ({ page }) => {
  await seed(async (db) => {
    await setDoc(doc(db, 'rejoice', LAST), {
      date: LAST, updatedBy: 'seed', updatedAt: new Date(), songs: [{ title: '지난주 곡', videoId: B }],
    });
  });
  await fakeYouTube(page);
  await loginAsEmu(page, ADMIN, '관리자');
  await page.goto('#/t/admin/rejoice');
  const stepper = page.getByRole('group', { name: '찬양을 부를 주일' });
  await expect(stepper.getByRole('status').first()).toHaveText(`${formatMonthDay(COMING)} 주일`);

  // 지난 찬양에서 가져오기: 빈 줄을 채운다
  await page.getByRole('button', { name: /지난 찬양에서 가져오기/ }).click();
  await page.getByRole('button', { name: /지난주 곡/ }).click();
  await expect(page.getByLabel('1번 곡 제목')).toHaveValue('지난주 곡');
  await expect(page.getByLabel('1번 유튜브 링크')).toHaveValue(`https://www.youtube.com/watch?v=${B}`);
  // 누른 단추는 목록에서 빠진다: 초점은 채운 줄로 간다
  await expect(page.getByLabel('1번 곡 제목')).toBeFocused();

  // 저장하지 않고 주일을 옮기려 하면 묻는다
  await stepper.getByRole('button', { name: '지난 주일' }).click();
  await expect(page.getByText('날짜를 옮기면 지금 고친 곡이 사라져요.')).toBeVisible();
  await page.getByRole('button', { name: '저장하지 않고 옮기기' }).click();
  await expect(stepper.getByRole('status').first()).toHaveText(`${formatMonthDay(LAST)} 주일`);
  // 월~목에는 다가오는 주일 것을 올리기 전까지 지난 주일 것이 탭 맨 위에 서 있다
  await expect(page.getByText(COMING === THIS_SUNDAY
    ? '지난 주일이에요. 「리조이스」 탭의 「지난 찬양」에 남아요.'
    : `지난 주일이에요. ${formatMonthDay(COMING)} 주일 찬양을 올리기 전까지는 「리조이스」 탭 맨 위에 나와요.`)).toBeVisible();
  await expect(page.getByLabel('1번 곡 제목')).toHaveValue('지난주 곡');
  expect(await readRaw(`rejoice/${COMING}`)).toBeUndefined();

  // 먼 주일은 언제부터 보이는지 알려 준다
  await stepper.getByRole('button', { name: '다음 주일' }).click();
  await stepper.getByRole('button', { name: '다음 주일' }).click();
  await expect(page.getByText(`${formatMonthDay(shiftDateId(FAR, -6))}(월)부터 「리조이스」 탭 맨 위에 나와요.`)).toBeVisible();
  await stepper.getByRole('button', { name: '지난 주일' }).click();
  await stepper.getByRole('button', { name: '지난 주일' }).click();

  // 곡을 다 지우고 저장하면 그 주일의 찬양이 지워진다
  await page.getByRole('button', { name: '1번 곡 지우기' }).click();
  await expect(page.getByText('저장하면 이 주일 찬양이 지워져요')).toBeVisible();
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expectToast(page, `${formatMonthDay(LAST)} 주일 찬양을 비웠어요`);
  expect(await readRaw(`rejoice/${LAST}`)).toBeUndefined();
});

test('그 사이 다른 분이 같은 주일을 고쳤으면 덮어쓰지 않고 알린다. 한 번 더 누르면 지금 적은 곡으로 바꾼다', async ({ page }) => {
  await fakeYouTube(page);
  await loginAsEmu(page, ADMIN, '관리자');
  await page.goto('#/t/admin/rejoice');
  await page.getByLabel('1번 곡 제목').fill('내가 적은 곡');
  await page.getByLabel('1번 유튜브 링크').fill(`https://youtu.be/${A}`);
  // 이 화면을 연 뒤에 다른 분이 같은 주일에 곡을 올렸다
  const theirs = [{ title: '다른 분이 올린 곡', videoId: B }];
  await seed(async (db) => {
    await setDoc(doc(db, 'rejoice', COMING), { date: COMING, updatedBy: 'other', updatedAt: new Date(), songs: theirs });
  });
  const save = page.getByRole('button', { name: '저장', exact: true });
  await save.click();
  await expectToast(page, '그 사이 다른 분이 이 주일 찬양을 고쳤어요. 적은 곡은 그대로 두었어요. 저장을 한 번 더 누르면 지금 적은 곡으로 바꿔요.', 'error');
  expect((await readRaw(`rejoice/${COMING}`))?.songs).toEqual(theirs);
  await expect(page.getByLabel('1번 곡 제목')).toHaveValue('내가 적은 곡');
  // 다른 분의 곡은 「지난 찬양에서 가져오기」가 아니라 이 주일의 것이므로 가져오기 목록에는 없다. 알고서 한 번 더 누르면 바꾼다
  await expect(save).toBeEnabled();
  await save.click();
  await expectToast(page, `저장했어요. ${formatMonthDay(COMING)} 주일 찬양 1곡을 올렸어요`);
  expect((await readRaw(`rejoice/${COMING}`))?.songs).toEqual([{ title: '내가 적은 곡', videoId: A }]);
});
