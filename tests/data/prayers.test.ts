import { collection, doc, getDocs, setDoc, Timestamp } from 'firebase/firestore'
import { expect, test } from 'vitest'
import {
  claimPrayerReader,
  deleteClassPrayer,
  deleteInboxPrayer,
  deletePrivatePrayer,
  getPrayerReader,
  listClassPrayers,
  listInboxPrayers,
  listPrivatePrayers,
  PRAYER_NAME_MAX,
  PRAYER_TEXT_MAX,
  purgeInboxPrayersBefore,
  sendPrayer,
} from '../../src/data/prayers'
import { ADMIN, asAnon, asSignedIn, asUser, seed, TEACHER_A, useRulesEnv, type TestUser } from '../rules/setup'

const env = useRulesEnv()

/** 기도 읽는 사람이 될 두 번째 관리자 */
const READER: TestUser = { uid: 'reader1', email: 'reader@example.com' }
const reader = () => asUser(env(), READER)
/** 기도 제목을 보내는 사람: 초대받지 않은 Google 계정 */
const SENDER: TestUser = { uid: 'sender1', email: 'sender@example.com' }
const sender = () => asSignedIn(env(), SENDER)
const denied = { code: 'permission-denied' }

async function seedReaderAccount() {
  await seed(env(), async (db) => {
    await setDoc(doc(db, 'invites/reader@example.com'), { name: '읽는 사람', role: 'admin', classIds: [] })
    await setDoc(doc(db, 'teachers/reader1'), { email: READER.email, name: '읽는 사람', role: 'admin', classIds: [] })
  })
}

test('읽는 사람 정하기: 처음 한 번만, 그 뒤에는 다른 관리자가 바꾸지 못한다', async () => {
  await seedReaderAccount()
  expect(await getPrayerReader(asUser(env(), ADMIN))).toBeNull()
  await claimPrayerReader(reader(), READER.uid, '읽는 사람')
  expect(await getPrayerReader(asUser(env(), ADMIN))).toEqual({ uid: READER.uid, name: '읽는 사람' })
  await expect(claimPrayerReader(asUser(env(), ADMIN), ADMIN.uid, '관리자')).rejects.toMatchObject(denied)
  expect(await getPrayerReader(reader())).toEqual({ uid: READER.uid, name: '읽는 사람' })
})

test('sendPrayer: Google 계정으로 보내고, 읽는 사람만 최신순으로 읽는다(이메일이 함께 간다)', async () => {
  await seedReaderAccount()
  await claimPrayerReader(reader(), READER.uid, '읽는 사람')
  const me = sender()
  await sendPrayer(me, { name: ' 가온 ', email: SENDER.email, text: '  시험 잘 보게  ' })
  await sendPrayer(me, { name: '나래', email: SENDER.email, text: '두 번째 글' })
  const list = await listInboxPrayers(reader())
  expect(list.map((p) => [p.name, p.email, p.text])).toEqual(
    expect.arrayContaining([['가온', SENDER.email, '시험 잘 보게'], ['나래', SENDER.email, '두 번째 글']]),
  )
  expect(list).toHaveLength(2)
  expect(Object.keys(list[0]).sort()).toEqual(['createdAt', 'email', 'id', 'name', 'text'])
  expect(list[0].createdAt).toBeInstanceOf(Timestamp)
  expect(list[0].createdAt.toMillis()).toBeGreaterThanOrEqual(list[1].createdAt.toMillis())
  // 보낸 사람·다른 관리자·권한 없는 계정은 못 읽는다
  for (const db of [me, asAnon(env()), asUser(env(), ADMIN), asUser(env(), TEACHER_A)]) {
    await expect(listInboxPrayers(db)).rejects.toMatchObject(denied)
  }
})

test('sendPrayer: 로그인 없이, 남의 이메일로, 이름 없이는 규칙이 거절한다', async () => {
  await expect(sendPrayer(asAnon(env()), { name: '가온', email: SENDER.email, text: '로그인 없이' })).rejects.toMatchObject(denied)
  await expect(sendPrayer(sender(), { name: '가온', email: ADMIN.email, text: '남의 주소로' })).rejects.toMatchObject(denied)
  await expect(sendPrayer(sender(), { name: '  ', email: SENDER.email, text: '이름 없이' })).rejects.toMatchObject(denied)
})

test('sendPrayer: 길이를 넘는 이름·글은 잘라 보낸다(규칙에 막혀 사라지지 않게)', async () => {
  await seedReaderAccount()
  await claimPrayerReader(reader(), READER.uid, '읽는 사람')
  await sendPrayer(sender(), { name: '가'.repeat(PRAYER_NAME_MAX + 5), email: SENDER.email, text: '나'.repeat(PRAYER_TEXT_MAX + 5) })
  const [p] = await listInboxPrayers(reader())
  expect(p.name).toHaveLength(PRAYER_NAME_MAX)
  expect(p.text).toHaveLength(PRAYER_TEXT_MAX)
})

test('sendPrayer: 빈 글은 규칙이 거절한다', async () => {
  await expect(sendPrayer(sender(), { name: '가온', email: SENDER.email, text: '   ' })).rejects.toMatchObject(denied)
})

test('deleteInboxPrayer: 읽는 사람만 지운다', async () => {
  await seedReaderAccount()
  await claimPrayerReader(reader(), READER.uid, '읽는 사람')
  await sendPrayer(sender(), { name: '가온', email: SENDER.email, text: '지울 글' })
  const [p] = await listInboxPrayers(reader())
  await expect(deleteInboxPrayer(asUser(env(), ADMIN), p.id)).rejects.toMatchObject(denied)
  await deleteInboxPrayer(reader(), p.id)
  expect(await listInboxPrayers(reader())).toEqual([])
})

test('purgeInboxPrayersBefore: 기준 시각보다 먼저 온 글만 지우고, 읽는 사람만 할 수 있다', async () => {
  await seedReaderAccount()
  await claimPrayerReader(reader(), READER.uid, '읽는 사람')
  const day = 86_400_000
  const now = Date.now()
  await seed(env(), async (db) => {
    const put = (id: string, daysAgo: number, email?: string) => setDoc(doc(db, 'prayerInbox', id), {
      name: '가온', text: id, createdAt: Timestamp.fromMillis(now - daysAgo * day), ...(email ? { email } : {}),
    })
    await put('old-with-email', 100, 'old@example.com')
    await put('old-before-login', 95)
    await put('kept-89', 89, 'kept@example.com')
    await put('kept-today', 0, 'today@example.com')
  })
  const cutoff = new Date(now - 90 * day)
  // 읽는 사람이 아니면 찾지도 지우지도 못한다
  await expect(purgeInboxPrayersBefore(asUser(env(), ADMIN), cutoff)).rejects.toMatchObject(denied)
  await expect(purgeInboxPrayersBefore(sender(), cutoff)).rejects.toMatchObject(denied)
  await expect(purgeInboxPrayersBefore(asAnon(env()), cutoff)).rejects.toMatchObject(denied)
  expect(await purgeInboxPrayersBefore(reader(), cutoff)).toBe(2)
  expect((await listInboxPrayers(reader())).map((p) => p.text)).toEqual(['kept-today', 'kept-89'])
  // 다시 불러도 더 지울 것이 없다
  expect(await purgeInboxPrayersBefore(reader(), cutoff)).toBe(0)
})

test('예전 기도 글: 읽는 사람만 읽고 지운다', async () => {
  await seedReaderAccount()
  await claimPrayerReader(reader(), READER.uid, '읽는 사람')
  const at = (iso: string) => Timestamp.fromDate(new Date(iso))
  await seed(env(), async (db) => {
    await setDoc(doc(db, 'classes/classA/prayers/p1'), { authorUid: 'stuA', studentName: '김하늘', text: '반 글 1', createdAt: at('2026-11-01T01:00:00Z') })
    await setDoc(doc(db, 'classes/classA/prayers/p2'), { authorUid: 'stuA', studentName: '김하늘', text: '반 글 2', createdAt: at('2026-11-08T01:00:00Z') })
    await setDoc(doc(db, 'prayers/t1'), { authorUid: 'stuA', studentName: '김하늘', classId: 'classA', text: '선생님께만 1', createdAt: at('2026-11-01T01:00:00Z') })
    await setDoc(doc(db, 'prayers/t2'), { authorUid: 'stuB', studentName: '이바다', classId: 'classB', text: '선생님께만 2', createdAt: at('2026-11-08T01:00:00Z') })
  })
  expect((await listClassPrayers(reader(), 'classA')).map((p) => p.text)).toEqual(['반 글 2', '반 글 1'])
  expect((await listPrivatePrayers(reader())).map((p) => p.text)).toEqual(['선생님께만 2', '선생님께만 1'])
  for (const db of [asAnon(env()), asUser(env(), ADMIN), asUser(env(), TEACHER_A)]) {
    await expect(listClassPrayers(db, 'classA')).rejects.toMatchObject(denied)
    await expect(listPrivatePrayers(db)).rejects.toMatchObject(denied)
    await expect(deleteClassPrayer(db, 'classA', 'p1')).rejects.toMatchObject(denied)
    await expect(deletePrivatePrayer(db, 't1')).rejects.toMatchObject(denied)
  }
  await deleteClassPrayer(reader(), 'classA', 'p1')
  await deletePrivatePrayer(reader(), 't1')
  expect((await listClassPrayers(reader(), 'classA')).map((p) => p.id)).toEqual(['p2'])
  expect((await listPrivatePrayers(reader())).map((p) => p.id)).toEqual(['t2'])
})

test('기도함 문서에는 이름·이메일·글·시각만 남는다(계정 ID 같은 다른 값은 없다)', async () => {
  await sendPrayer(sender(), { name: '가온', email: SENDER.email, text: '로그인한 채 보낸 글' })
  await seed(env(), async (db) => {
    const snap = await getDocs(collection(db, 'prayerInbox'))
    expect(snap.docs).toHaveLength(1)
    expect(Object.keys(snap.docs[0].data()).sort()).toEqual(['createdAt', 'email', 'name', 'text'])
  })
})
