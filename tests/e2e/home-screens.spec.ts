import { expect, test } from '@playwright/test';
import { doc, setDoc, Timestamp } from 'firebase/firestore';
import { nearestSunday, toDateId } from '../../src/lib/dates';
import { loginAsEmu } from './helpers';
import { clear, seed } from './seed';

const token = 'homeScreenStudent00001';
const email = 'home-teacher@example.com';
const sunday = toDateId(nearestSunday(new Date()));
const verse = '사람아 주께서 선한 것이 무엇임을 네게 보이셨나니 여호와께서 네게 구하시는 것은 오직 정의를 행하며 인자를 사랑하며 겸손히 네 하나님과 함께 행하는 것이 아니냐';
const motto = { title: '동행하는 자', subtitle: '하나님과 동행하며 내 이웃과 동행하는 사람', verse, ref: '미가 6:8' };

test.beforeEach(async () => {
  await clear();
  await seed(async db => {
    await setDoc(doc(db, 'settings/info'), { motto });
    await setDoc(doc(db, 'students', token), { name: '은물결', classId: 'classA', active: true, birthday: null, streak: 0, lastPresent: null });
  });
});

test('360px 첫 화면에 표어·말씀 전체와 장절이 있고 이번 주가 이어진다', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto(`#/s/${token}`);
  const face = page.getByRole('region', { name: '우리 중등부' });
  await expect(face.getByRole('heading', { name: motto.title })).toBeInViewport({ ratio: 1 });
  await expect(face.getByText(verse)).toBeInViewport({ ratio: 1 });
  await expect(face.getByText(motto.ref)).toBeInViewport({ ratio: 1 });
  const next = page.getByRole('heading', { name: '이번 주 주보가 아직 없어요' });
  await expect(next).toBeVisible();
  const nav = await page.getByRole('tablist').boundingBox();
  const citation = await face.getByText(motto.ref).boundingBox();
  expect(citation!.y + citation!.height).toBeLessThan(nav!.y);
  expect((await next.boundingBox())!.y).toBeLessThan(nav!.y);
});

test('빈 구절은 인용 자리와 장절도 생략하고 제목이 비면 중등부 이름을 쓴다', async ({ page }) => {
  await seed(db => setDoc(doc(db, 'settings/info'), { motto: { ...motto, verse: '  ' } }));
  await page.goto(`#/s/${token}`);
  const face = page.getByRole('region', { name: '우리 중등부' });
  await expect(face.getByRole('heading', { name: motto.title })).toBeVisible();
  await expect(face.locator('figure')).toHaveCount(0);
  await expect(face.getByText(motto.ref)).toHaveCount(0);
  await seed(db => setDoc(doc(db, 'settings/info'), { motto: { ...motto, title: '', subtitle: '' } }));
  await page.reload();
  await expect(face.getByText(motto.ref)).toBeVisible();
  await expect(face.getByRole('heading', { name: '명지대학교교회 중등부' })).toBeVisible();
});

test('교사 홈의 세 카드는 담당 반 합계로 열리고 출석을 찍어 돌아오면 갱신된다', async ({ page }) => {
  await seed(async db => {
    await setDoc(doc(db, 'invites', email), { name: '한이솔', role: 'teacher', classIds: ['classA','classB'] });
    for (const [id, name, order] of [['classA','새싹반',1],['classB','햇살반',2],['otherClass','다른반',3]] as const)
      await setDoc(doc(db, 'classes', id), { name, order, grade: 1 });
    await setDoc(doc(db, 'bulletins', sunday), { date: sunday, published: true, sermonTitle: '함께 걷는 길' });
    const prayer = { createdAt: Timestamp.now(), text: '예시 기도', studentName: '은물결', authorUid: 'seed' };
    await setDoc(doc(db, 'classes/classB/prayers/new'), prayer);
    await setDoc(doc(db, 'prayers/private'), { ...prayer, classId: 'classA' });
    await setDoc(doc(db, 'prayers/other'), { ...prayer, classId: 'otherClass' });
    await setDoc(doc(db, 'classes/classA/prayers/old'), { ...prayer, createdAt: Timestamp.fromMillis(Date.now() - 8*86400000) });
  });
  await loginAsEmu(page, email, '한이솔');
  const home = page.getByRole('tab', { name: '홈' });
  await expect(page.getByRole('tab').first()).toHaveText('홈');
  await expect(home).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('한이솔 선생님, 반가워요');
  await expect(page.getByRole('blockquote')).toHaveText(verse);
  const attendance = page.getByRole('link', { name: /우리 반 출석/ });
  await expect(attendance).toContainText('새싹반아직 출석 전 · 전체 1명');
  await expect(attendance).toContainText('햇살반');
  await expect(attendance).not.toContainText('다른반');
  expect(await page.locator('html').innerHTML()).not.toMatch(/\b(classA|classB|otherClass)\b/);
  const bulletin = page.getByRole('link', { name: /이번 주 주보/ });
  await expect(bulletin).toContainText('게시됨');
  await bulletin.click();
  await expect(page).toHaveURL(/#\/t\/bulletin$/);
  await home.click();
  const prayers = page.getByRole('link', { name: /새 기도 제목/ });
  await expect(prayers).toContainText('최근 7일 새 기도 2개');
  await prayers.click();
  await expect(page).toHaveURL(/#\/t\/prayer$/);
  await home.click();
  await attendance.click();
  await expect(page).toHaveURL(/#\/t\/attendance$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('출석');
  const student = page.getByRole('button', { name: /은물결/ });
  await student.click();
  await expect(student).toHaveAttribute('aria-pressed', 'true');
  await expect(student).not.toHaveAttribute('aria-busy', 'true');
  await home.click();
  await expect(attendance).toContainText('새싹반1 / 전체 1명');
});

test('세 반을 보는 관리자는 첫 화면에서 전체 출석·입력한 반·주보·기도를 확인한다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await seed(async db => {
    await setDoc(doc(db, 'invites', email), { name: '한이솔', role: 'admin', classIds: [] });
    const classIds = ['classA', 'classB', 'classC'];
    for (const [index, id] of classIds.entries()) {
      await setDoc(doc(db, 'classes', id), { name: `새봄 ${index + 1}반`, order: index, grade: 1 });
    }
    const students = [
      { id: token, name: '은물결', classId: 'classA', active: true, present: true },
      { id: 'homeScreenStudent00002', name: '소나린', classId: 'classB', active: true, present: false },
      { id: 'homeScreenStudent00003', name: '온여울', classId: 'classC', active: false, present: true },
    ];
    for (const { id, name, classId, active, present } of students) {
      await setDoc(doc(db, 'students', id), { name, classId, active, birthday: null, streak: 0, lastPresent: null });
      await setDoc(doc(db, 'students', id, 'attendance', sunday), { date: sunday, present });
    }
  });
  await loginAsEmu(page, email, '한이솔');
  const attendance = page.getByRole('link', { name: /우리 반 출석/ });
  await expect(attendance).toContainText('전체 1 / 2명');
  await expect(attendance).toContainText('출석 입력한 반 2 / 3');
  await expect(attendance).toContainText('미입력 1개 반');
  await expect(attendance).not.toContainText('새봄');
  const prayer = page.getByRole('link', { name: /새 기도 제목/ });
  await expect(prayer).toContainText('새 기도 없음');
  await expect(page.getByRole('link', { name: /이번 주 주보/ })).toContainText('아직 게시 전');
  await expect(page.getByRole('blockquote')).toHaveText(verse);
  await page.evaluate(() => document.fonts.ready);
  const card = await prayer.boundingBox();
  const menu = await page.getByRole('tablist').boundingBox();
  expect(card!.y + card!.height).toBeLessThanOrEqual(menu!.y);
});
