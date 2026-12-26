import { expect, test } from '@playwright/test';
import { doc, setDoc, Timestamp } from 'firebase/firestore';
import { addDays, formatMonthDay, nearestSunday, toDateId } from '../../src/lib/dates';
import { clear, seed } from './seed';

const TOKEN = 'celebrateStudent000001';
const SUNDAY = nearestSunday(new Date());
const SUN = toDateId(SUNDAY);
const BIRTHDAY = '오한결, 생일을 축하해요';
const ACKNOWLEDGEMENT = /\d+주째 함께 예배했어요/;

async function seedStudent(streak: number, lastPresent: string | null, birthday: string | null) {
  await seed(async (db) => {
    await setDoc(doc(db, 'classes', 'classA'), { name: '1반', grade: 1, order: 1 });
    await setDoc(doc(db, 'students', TOKEN), {
      name: '오한결', classId: 'classA', birthday, active: true, streak, lastPresent,
    });
    if (lastPresent) {
      await setDoc(doc(db, 'students', TOKEN, 'attendance', lastPresent), {
        date: lastPresent, present: true, by: 'seed', at: Timestamp.now(),
      });
    }
  });
}

test.beforeEach(clear);

test('생일은 첫 화면에, 8주 축하는 나의 출석 기록에만 보여요', async ({ page }) => {
  await seedStudent(8, SUN, SUN.slice(5));
  await page.goto(`#/s/${TOKEN}`);
  await expect(page.getByText(BIRTHDAY)).toBeVisible();
  await expect(page.getByText(ACKNOWLEDGEMENT)).toHaveCount(0);
  await expect(page.getByText(/^연속 출석/)).toHaveCount(0);

  await page.getByRole('tab', { name: '나', exact: true }).click();
  const attendance = page.locator('section').filter({
    has: page.getByRole('heading', { name: '이번 학기 출석', exact: true }),
  });
  await expect(attendance.getByText('연속 출석 8주')).toBeVisible();
  await expect(attendance.getByText('8주째 함께 예배했어요')).toBeVisible();
  await expect(page.getByText(BIRTHDAY)).toHaveCount(0);
  await expect(page.getByText('이번 학기에 1번 왔어요')).toBeVisible();
  await expect(page.getByRole('img', { name: `${formatMonthDay(SUN)} 출석, 이번 주`, exact: true })).toBeVisible();

  await page.getByRole('tab', { name: '주보', exact: true }).click();
  await expect(page.getByText(BIRTHDAY)).toBeVisible();
  await expect(page.getByText(ACKNOWLEDGEMENT)).toHaveCount(0);
});

for (const sample of [
  { label: '출석 기록 없음', streak: 0, lastPresent: null, summary: null },
  { label: '3주 연속', streak: 3, lastPresent: SUN, summary: '연속 출석 3주' },
  { label: '두 주 전에 멈춘 8주', streak: 8, lastPresent: toDateId(addDays(SUNDAY, -14)), summary: null },
]) {
  test(`${sample.label}: 축하를 만들지 않고 학기 기록은 그대로 보여요`, async ({ page }) => {
    await seedStudent(sample.streak, sample.lastPresent, toDateId(addDays(SUNDAY, 10)).slice(5));
    await page.goto(`#/s/${TOKEN}`);
    // 주보가 없는 주에는 인사말이 화면 제목이다
    await expect(page.getByRole('heading', { level: 1, name: /오한결, 반가워요/ })).toBeVisible();
    await expect(page.getByRole('region', { name: '축하해요' })).toHaveCount(0);
    await expect(page.getByText(ACKNOWLEDGEMENT)).toHaveCount(0);

    await page.getByRole('tab', { name: '나', exact: true }).click();
    await expect(page.getByRole('heading', { name: '이번 학기 출석' })).toBeVisible();
    await expect(page.getByText(ACKNOWLEDGEMENT)).toHaveCount(0);
    await expect(page.getByText(BIRTHDAY)).toHaveCount(0);
    await expect(page.getByText('연속 출석 0주')).toHaveCount(0);
    if (sample.summary) {
      await expect(page.getByText(sample.summary)).toBeVisible();
    } else {
      await expect(page.getByText(/^연속 출석/)).toHaveCount(0);
    }
    const todayStatus = sample.lastPresent === SUN ? '출석' : '기록 없음';
    await expect(page.getByRole('img', { name: `${formatMonthDay(SUN)} ${todayStatus}, 이번 주`, exact: true })).toBeVisible();
    if (sample.streak === 0) {
      await expect(page.getByText('이번 학기 첫 출석을 기다리고 있어요')).toBeVisible();
    }
  });
}

for (const weeks of [0, 1, 3, 8, 14, 15, 28, 40]) {
  test(`${weeks}주 돌문은 날짜 순서를 지키고 움직임을 줄이면 바로 완성돼요`, async ({ page }) => {
    await seedStudent(weeks, weeks ? SUN : null, null);
    await page.setViewportSize({ width: 360, height: 740 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(`#/s/${TOKEN}/me`);
    const door = page.getByRole('region', { name: '함께 지어 가는 돌문' });
    await expect(door.getByRole('heading')).toHaveText(weeks ? `함께 쌓은 ${weeks}주` : '언제나 네 자리');
    await expect(door.getByRole('button', { name: /다시 보기/ })).toHaveCount(0);
    await expect(door.getByRole('list', { name: '완성한 돌문의 주일' })).toHaveCount(weeks ? Math.floor((weeks - 1) / 14) : 0);
    const dates = Array.from({ length: weeks }, (_, i) => toDateId(addDays(SUNDAY, -7 * (weeks - 1 - i))));
    expect(await door.locator('ol time').evaluateAll(nodes => nodes.map(el => el.getAttribute('datetime')))).toEqual(dates);
    const stones = door.getByRole('button');
    const count = weeks ? (weeks - 1) % 14 + 1 : 0;
    await expect(stones).toHaveCount(count);
    await expect(door.locator('[stroke-dasharray]')).toHaveCount(count && count < 14 ? 1 : 0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    if (weeks > 14) await expect(door.getByText(/^이번 문 · /)).toBeVisible();
    if (weeks) {
      await expect(door.locator('li:has(button)').last()).toHaveCSS('animation-name', 'none');
      await expect(stones.last()).toHaveAccessibleName(`${SUN.slice(0, 4)}년 ${formatMonthDay(SUN)}`);
      await stones.last().click();
      await expect(stones.last()).toHaveAttribute('aria-pressed', 'true');
      await expect(door.locator('p time')).toHaveAttribute('datetime', SUN);
      await stones.first().focus();
      await page.keyboard.press('Enter');
      await expect(stones.first()).toBeFocused();
      await expect(stones.first()).toHaveAttribute('aria-pressed', count === 1 ? 'false' : 'true');
    }
  });
}

test('다시 보기는 돌과 날짜를 차례로 짚은 뒤 기간으로 돌아와요', async ({ page }) => {
  await seedStudent(3, SUN, null);
  await page.goto(`#/s/${TOKEN}/me`);
  const door = page.getByRole('region', { name: '함께 지어 가는 돌문' });
  const replay = door.getByRole('button', { name: '다시 보기' });
  await replay.click();
  for (const days of [-14, -7, 0]) {
    const date = toDateId(addDays(SUNDAY, days));
    await expect(door.locator('button[aria-pressed="true"] time')).toHaveAttribute('datetime', date);
    await expect(door.locator('p time')).toHaveAttribute('datetime', date);
  }
  await expect(door.getByText(/^연속 출석/)).toBeVisible();
  await expect(door.locator('button[aria-pressed="true"]')).toHaveCount(0);
  await expect(replay).toBeFocused();
  await replay.click();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(door.getByRole('button')).toHaveCount(3);
  await expect(door.getByText(/^연속 출석/)).toBeVisible();
});

test('360px 밤에도 열네 돌의 펜선이 날짜와 떨어지고 키보드로 한 돌씩 짚어요', async ({ page }) => {
  await seedStudent(14, SUN, null);
  await page.setViewportSize({ width: 360, height: 740 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => localStorage.setItem('jd-theme', 'dark'));
  await page.goto(`#/s/${TOKEN}/me`);
  const door = page.getByRole('region', { name: '함께 지어 가는 돌문' });
  const stones = door.getByRole('list', { name: '이 돌문의 주일' }).getByRole('button');
  await expect(stones).toHaveCount(14);
  await page.evaluate(() => document.fonts.ready);
  // 각 돌의 마지막 path가 모서리 빗금이다. 그림 좌표를 날짜와 같은 화면 좌표로 바꿔 비교한다.
  const collisions = await stones.evaluateAll(buttons => buttons.filter(button => {
    const box = button.querySelector('time')!.getBoundingClientRect();
    const hatch = button.querySelector<SVGPathElement>('svg path:last-child')!;
    const matrix = hatch.getScreenCTM()!;
    const length = hatch.getTotalLength();
    for (let i = 0; i <= length; i += 0.5) {
      const { x, y } = hatch.getPointAtLength(i).matrixTransform(matrix);
      if (x > box.left - 2 && x < box.right + 2 && y > box.top - 2 && y < box.bottom + 2) return true;
    }
    return false;
  }).map(b => b.textContent));
  expect(collisions).toEqual([]);

  await stones.first().focus();
  for (const stone of await stones.all()) {
    await page.keyboard.press('Space');
    await expect(stone).toBeFocused();
    await expect(stone).toHaveAttribute('aria-pressed', 'true');
    await expect(door.locator('p time')).toHaveText((await stone.getAttribute('aria-label'))!);
    await page.keyboard.press('Tab');
  }
});

test('밤에 다시 보다가 Tab으로 돌에 들어가면 재생이 멈추고 밝은 초점 테두리가 보여요', async ({ page }) => {
  await seedStudent(8, SUN, null);
  await page.addInitScript(() => localStorage.setItem('jd-theme', 'dark'));
  await page.goto(`#/s/${TOKEN}/me`);
  const door = page.getByRole('region', { name: '함께 지어 가는 돌문' });
  const replay = door.getByRole('button', { name: '다시 보기' });
  await replay.click();
  await expect(door.getByRole('button', { name: '그만 보기' })).toBeVisible();
  await page.keyboard.press('Tab');
  const stones = door.getByRole('list').getByRole('button');
  await expect(stones.first()).toBeFocused();
  await expect(replay).toBeVisible({ timeout: 1000 });
  await expect(stones).toHaveCount(8);
  await expect(door.getByText(/^연속 출석/)).toBeVisible();
  await expect(stones.first().locator('path[stroke-width="8"]')).toHaveCSS('stroke', 'rgb(250, 255, 121)');
  await page.keyboard.press('Enter');
  await expect(stones.first()).toHaveAttribute('aria-pressed', 'true');
});
