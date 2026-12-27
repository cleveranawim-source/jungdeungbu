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
  sendPrayer,
} from '../../src/data/prayers'
import { ADMIN, asAnon, asUser, seed, TEACHER_A, useRulesEnv, type TestUser } from '../rules/setup'

const env = useRulesEnv()

/** 기도 읽는 사람이 될 두 번째 관리자 */
const READER: TestUser = { uid: 'reader1', email: 'reader@example.com' }
const reader = () => asUser(env(), READER)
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

test('sendPrayer: 로그인 없이 보내고, 읽는 사람만 최신순으로 읽는다', async () => {
  await seedReaderAccount()
  await claimPrayerReader(reader(), READER.uid, '읽는 사람')
  const anon = asAnon(env())
  await sendPrayer(anon, { name: ' 가온 ', text: '  시험 잘 보게  ' })
  await sendPrayer(anon, { name: '', text: '이름 없이 보낸 글' })
  const list = await listInboxPrayers(reader())
  expect(list.map((p) => [p.name, p.text])).toEqual(
    expect.arrayContaining([['가온', '시험 잘 보게'], ['', '이름 없이 보낸 글']]),
  )
  expect(list).toHaveLength(2)
  expect(Object.keys(list[0]).sort()).toEqual(['createdAt', 'id', 'name', 'text'])
  expect(list[0].createdAt).toBeInstanceOf(Timestamp)
  expect(list[0].createdAt.toMillis()).toBeGreaterThanOrEqual(list[1].createdAt.toMillis())
  // 보낸 사람·다른 관리자·권한 없는 계정은 못 읽는다
  for (const db of [anon, asUser(env(), ADMIN), asUser(env(), TEACHER_A)]) {
    await expect(listInboxPrayers(db)).rejects.toMatchObject(denied)
  }
})

test('sendPrayer: 길이를 넘는 이름·글은 잘라 보낸다(규칙에 막혀 사라지지 않게)', async () => {
  await seedReaderAccount()
  await claimPrayerReader(reader(), READER.uid, '읽는 사람')
  await sendPrayer(asAnon(env()), { name: '가'.repeat(PRAYER_NAME_MAX + 5), text: '나'.repeat(PRAYER_TEXT_MAX + 5) })
  const [p] = await listInboxPrayers(reader())
  expect(p.name).toHaveLength(PRAYER_NAME_MAX)
  expect(p.text).toHaveLength(PRAYER_TEXT_MAX)
})

test('sendPrayer: 빈 글은 규칙이 거절한다', async () => {
  await expect(sendPrayer(asAnon(env()), { name: '가온', text: '   ' })).rejects.toMatchObject(denied)
})

test('deleteInboxPrayer: 읽는 사람만 지운다', async () => {
  await seedReaderAccount()
  await claimPrayerReader(reader(), READER.uid, '읽는 사람')
  await sendPrayer(asAnon(env()), { name: '', text: '지울 글' })
  const [p] = await listInboxPrayers(reader())
  await expect(deleteInboxPrayer(asUser(env(), ADMIN), p.id)).rejects.toMatchObject(denied)
  await deleteInboxPrayer(reader(), p.id)
  expect(await listInboxPrayers(reader())).toEqual([])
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

test('기도함 문서에는 이름·글·시각만 남는다(보낸 기기를 알 수 있는 값이 없다)', async () => {
  await sendPrayer(asUser(env(), ADMIN), { name: '가온', text: '로그인한 채 보낸 글' })
  await seed(env(), async (db) => {
    const snap = await getDocs(collection(db, 'prayerInbox'))
    expect(snap.docs).toHaveLength(1)
    expect(Object.keys(snap.docs[0].data()).sort()).toEqual(['createdAt', 'name', 'text'])
  })
})
