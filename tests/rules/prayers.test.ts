import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing'
import {
  addDoc,
  collection,
  collectionGroup,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore'
import { beforeEach, describe, expect, test } from 'vitest'
import { ADMIN, asAnon, asSignedIn, asStudent, asUser, OUTSIDER, seed, STUDENT_A_UID, TEACHER_A, type TestUser, useRulesEnv } from './setup'

const env = useRulesEnv()

/** 기도 읽는 사람(관리자이기도 하다). 다른 관리자 ADMIN 과 구분해 "관리자라도 못 읽는다"를 시험한다. */
const READER: TestUser = { uid: 'reader1', email: 'reader@example.com' }
const READER_DOC = 'roles/prayerReader'

type Fields = Record<string, unknown>
/** 기도 제목을 보내는 사람: 초대받지 않은 Google 계정(학생·학부모) */
const SENDER: TestUser = { uid: 'sender1', email: 'sender@example.com' }
const sender = () => asSignedIn(env(), SENDER)
const inbox = (over: Fields = {}): Fields => ({ name: '가온', email: SENDER.email, text: '시험 잘 보게 해주세요', createdAt: serverTimestamp(), ...over })
const AT = Timestamp.fromDate(new Date('2026-11-08T01:00:00Z'))

async function seedReader() {
  await seed(env(), (db) => setDoc(doc(db, READER_DOC), { uid: READER.uid, name: '읽는 사람' }))
}

beforeEach(async () => {
  await seed(env(), async (db) => {
    await setDoc(doc(db, 'invites/reader@example.com'), { name: '읽는 사람', role: 'admin', classIds: [] })
    await setDoc(doc(db, 'teachers/reader1'), { email: READER.email, name: '읽는 사람', role: 'admin', classIds: [] })
    await setDoc(doc(db, 'prayerInbox/i1'), { name: '가온', text: '감기가 빨리 낫게', createdAt: AT })
    // 개인 링크 시절의 글
    await setDoc(doc(db, 'classes/classA/prayers/p1'), { authorUid: STUDENT_A_UID, studentName: '김하늘', text: '반 기도', createdAt: AT })
    await setDoc(doc(db, 'prayers/t1'), { authorUid: STUDENT_A_UID, studentName: '김하늘', classId: 'classA', text: '선생님께만', createdAt: AT })
  })
})

const everyoneElse = () => [
  asAnon(env()),
  sender(),
  asStudent(env(), STUDENT_A_UID),
  asUser(env(), OUTSIDER),
  asUser(env(), TEACHER_A),
  asUser(env(), ADMIN),
]

describe('기도함 쓰기: Google 계정으로 로그인한 사람', () => {
  test('초대받지 않은 Google 계정도 보낸다(학생·학부모)', async () => {
    await assertSucceeds(addDoc(collection(sender(), 'prayerInbox'), inbox()))
  })

  test('관리자·예전 반 선생님도 자기 Google 계정으로 보낸다', async () => {
    for (const u of [ADMIN, TEACHER_A]) {
      await assertSucceeds(addDoc(collection(asSignedIn(env(), u), 'prayerInbox'), inbox({ email: u.email })))
    }
  })

  test('로그인 없이는 보내지 못한다', async () => {
    const col = collection(asAnon(env()), 'prayerInbox')
    await assertFails(addDoc(col, inbox()))
    await assertFails(addDoc(col, { name: '가온', text: '이메일 칸 없이', createdAt: serverTimestamp() }))
    await assertFails(addDoc(col, { name: '', text: '예전 모양', createdAt: serverTimestamp() }))
  })

  test('익명 로그인·Google 이 아닌 로그인·이메일을 확인하지 않은 계정은 보내지 못한다', async () => {
    await assertFails(addDoc(collection(asStudent(env(), STUDENT_A_UID), 'prayerInbox'), inbox()))
    await assertFails(addDoc(collection(asStudent(env(), STUDENT_A_UID), 'prayerInbox'), { name: '가온', text: '글', createdAt: serverTimestamp() }))
    for (const provider of ['password', 'custom', 'anonymous', 'facebook.com']) {
      await assertFails(addDoc(collection(asSignedIn(env(), SENDER, provider), 'prayerInbox'), inbox()))
    }
    await assertFails(addDoc(collection(asSignedIn(env(), SENDER, 'google.com', false), 'prayerInbox'), inbox()))
  })

  test('이메일은 로그인한 계정의 것 그대로여야 한다: 남의 주소·빈 주소·빠진 칸은 거절', async () => {
    const col = collection(sender(), 'prayerInbox')
    await assertFails(addDoc(col, inbox({ email: ADMIN.email })))
    await assertFails(addDoc(col, inbox({ email: '' })))
    await assertFails(addDoc(col, inbox({ email: null })))
    await assertFails(addDoc(col, inbox({ email: SENDER.email.toUpperCase() })))
    await assertFails(addDoc(col, { name: '가온', text: '이메일 칸 없음', createdAt: serverTimestamp() }))
  })

  test('빈 글·500자 넘는 글·빈 이름·20자 넘는 이름은 거절', async () => {
    const col = collection(sender(), 'prayerInbox')
    await assertFails(addDoc(col, inbox({ text: '' })))
    await assertSucceeds(addDoc(col, inbox({ text: '가'.repeat(500) })))
    await assertFails(addDoc(col, inbox({ text: '가'.repeat(501) })))
    await assertFails(addDoc(col, inbox({ name: '' })))
    // 띄어쓰기뿐인 글·이름도 빈 것으로 본다(화면을 거치지 않고 직접 쓰는 경우)
    await assertFails(addDoc(col, inbox({ text: '   ' })))
    await assertFails(addDoc(col, inbox({ text: '\n \t' })))
    await assertFails(addDoc(col, inbox({ name: '  ' })))
    await assertSucceeds(addDoc(col, inbox({ name: ' 가온 ', text: ' 앞뒤에 빈칸이 있는 글 ' })))
    await assertSucceeds(addDoc(col, inbox({ name: '가' })))
    await assertSucceeds(addDoc(col, inbox({ name: '가'.repeat(20) })))
    await assertFails(addDoc(col, inbox({ name: '가'.repeat(21) })))
  })

  test('글자가 아닌 값·빠진 칸·여분 칸·클라이언트 시각은 거절', async () => {
    const col = collection(sender(), 'prayerInbox')
    await assertFails(addDoc(col, inbox({ text: 1 })))
    await assertFails(addDoc(col, inbox({ name: null })))
    await assertFails(addDoc(col, { email: SENDER.email, text: '이름 칸 없음', createdAt: serverTimestamp() }))
    await assertFails(addDoc(col, { name: '가온', email: SENDER.email, text: '시각 없음' }))
    await assertFails(addDoc(col, inbox({ classId: 'classA' })))
    await assertFails(addDoc(col, inbox({ authorUid: SENDER.uid })))
    await assertFails(addDoc(col, inbox({ createdAt: Timestamp.fromDate(new Date('2020-01-01T00:00:00Z')) })))
  })

  test('있는 글 위에 다시 쓰기·고치기는 누구도 못 한다(읽는 사람도)', async () => {
    await seedReader()
    for (const db of [sender(), asAnon(env()), asUser(env(), ADMIN), asUser(env(), READER)]) {
      await assertFails(setDoc(doc(db, 'prayerInbox/i1'), inbox()))
      await assertFails(updateDoc(doc(db, 'prayerInbox/i1'), { text: '고침' }))
    }
  })
})

describe('기도 읽기·지우기: 읽는 사람 한 명만', () => {
  test('읽는 사람이 정해지기 전에는 아무도(관리자도) 못 읽는다', async () => {
    for (const db of [...everyoneElse(), asUser(env(), READER)]) {
      await assertFails(getDoc(doc(db, 'prayerInbox/i1')))
      await assertFails(getDocs(collection(db, 'prayerInbox')))
      await assertFails(getDocs(collection(db, 'classes/classA/prayers')))
      await assertFails(getDocs(collection(db, 'prayers')))
    }
  })

  test('읽는 사람이 정해지기 전에는 아무도 지우지 못한다', async () => {
    for (const db of [...everyoneElse(), asUser(env(), READER)]) {
      await assertFails(deleteDoc(doc(db, 'prayerInbox/i1')))
      await assertFails(deleteDoc(doc(db, 'classes/classA/prayers/p1')))
      await assertFails(deleteDoc(doc(db, 'prayers/t1')))
    }
  })

  test('읽는 사람이 관리자에서 빠지면 더는 읽지도 지우지도 못한다', async () => {
    await seedReader()
    for (const change of [
      (db: Parameters<Parameters<typeof seed>[1]>[0]) => setDoc(doc(db, 'teachers/reader1'), { email: READER.email, name: '읽는 사람', role: 'teacher', classIds: [] }),
      (db: Parameters<Parameters<typeof seed>[1]>[0]) => deleteDoc(doc(db, 'teachers/reader1')),
    ]) {
      await seed(env(), async (db) => { await change(db) })
      const db = asUser(env(), READER)
      await assertFails(getDocs(collection(db, 'prayerInbox')))
      await assertFails(getDoc(doc(db, 'prayerInbox/i1')))
      await assertFails(getDocs(collection(db, 'classes/classA/prayers')))
      await assertFails(getDocs(collection(db, 'prayers')))
      await assertFails(deleteDoc(doc(db, 'prayerInbox/i1')))
      await assertFails(deleteDoc(doc(db, 'prayers/t1')))
    }
  })

  test('읽는 사람은 기도함과 예전 글을 모두 읽는다', async () => {
    await seedReader()
    const db = asUser(env(), READER)
    const list = await assertSucceeds(getDocs(query(collection(db, 'prayerInbox'), orderBy('createdAt', 'desc'), limit(200))))
    expect(list.docs.map((d) => d.id)).toEqual(['i1'])
    await assertSucceeds(getDoc(doc(db, 'prayerInbox/i1')))
    expect((await assertSucceeds(getDocs(query(collection(db, 'classes/classA/prayers'), orderBy('createdAt', 'desc'), limit(50))))).size).toBe(1)
    expect((await assertSucceeds(getDocs(query(collection(db, 'prayers'), orderBy('createdAt', 'desc'), limit(200))))).size).toBe(1)
  })

  test('다른 관리자·권한 없는 계정·보낸 사람·로그인 없는 사람은 읽지 못한다', async () => {
    await seedReader()
    for (const db of everyoneElse()) {
      await assertFails(getDoc(doc(db, 'prayerInbox/i1')))
      await assertFails(getDocs(collection(db, 'prayerInbox')))
      await assertFails(getDoc(doc(db, 'classes/classA/prayers/p1')))
      await assertFails(getDocs(collection(db, 'classes/classA/prayers')))
      await assertFails(getDoc(doc(db, 'prayers/t1')))
      await assertFails(getDocs(collection(db, 'prayers')))
    }
  })

  test('방금 보낸 사람도 자기 글을 다시 읽지 못한다', async () => {
    await seedReader()
    const me = sender()
    const ref = await assertSucceeds(addDoc(collection(me, 'prayerInbox'), inbox()))
    await assertFails(getDoc(doc(me, `prayerInbox/${ref.id}`)))
    await assertFails(getDocs(collection(me, 'prayerInbox')))
    await assertFails(deleteDoc(doc(me, `prayerInbox/${ref.id}`)))
  })

  test('지우기도 읽는 사람만', async () => {
    await seedReader()
    for (const db of everyoneElse()) {
      await assertFails(deleteDoc(doc(db, 'prayerInbox/i1')))
      await assertFails(deleteDoc(doc(db, 'classes/classA/prayers/p1')))
      await assertFails(deleteDoc(doc(db, 'prayers/t1')))
    }
    const db = asUser(env(), READER)
    await assertSucceeds(deleteDoc(doc(db, 'prayerInbox/i1')))
    await assertSucceeds(deleteDoc(doc(db, 'classes/classA/prayers/p1')))
    await assertSucceeds(deleteDoc(doc(db, 'prayers/t1')))
  })

  test('예전 기도 자리에는 누구도 새로 쓰지 못한다(읽는 사람도)', async () => {
    await seedReader()
    const old = { authorUid: STUDENT_A_UID, studentName: '김하늘', text: '새 글', createdAt: serverTimestamp() }
    for (const db of [...everyoneElse(), asUser(env(), READER)]) {
      await assertFails(addDoc(collection(db, 'classes/classA/prayers'), old))
      await assertFails(addDoc(collection(db, 'prayers'), { ...old, classId: 'classA' }))
      await assertFails(updateDoc(doc(db, 'classes/classA/prayers/p1'), { text: '고침' }))
      await assertFails(updateDoc(doc(db, 'prayers/t1'), { text: '고침' }))
    }
  })

  test("collectionGroup('prayers')는 읽는 사람도 거절", async () => {
    await seedReader()
    for (const db of [asUser(env(), READER), asUser(env(), ADMIN)]) {
      await assertFails(getDocs(collectionGroup(db, 'prayers')))
    }
  })
})

describe('기도 읽는 사람 정하기: roles/prayerReader', () => {
  const mine = (u: TestUser, over: Fields = {}): Fields => ({ uid: u.uid, name: '읽는 사람', ...over })

  test('아직 없을 때 관리자가 자기 자신으로 한 번 정한다', async () => {
    await assertSucceeds(setDoc(doc(asUser(env(), READER), READER_DOC), mine(READER)))
    await assertSucceeds(getDocs(collection(asUser(env(), READER), 'prayerInbox')))
  })

  test('남의 uid·여분 칸·40자 넘는 이름·다른 문서 ID 로는 못 정한다', async () => {
    const db = asUser(env(), READER)
    await assertFails(setDoc(doc(db, READER_DOC), mine(ADMIN)))
    await assertFails(setDoc(doc(db, READER_DOC), mine(READER, { admin: true })))
    await assertFails(setDoc(doc(db, READER_DOC), mine(READER, { name: '가'.repeat(41) })))
    await assertFails(setDoc(doc(db, READER_DOC), { uid: READER.uid }))
    await assertFails(setDoc(doc(db, 'roles/other'), mine(READER)))
  })

  test('관리자가 아니면 정하지 못한다', async () => {
    await assertFails(setDoc(doc(asAnon(env()), READER_DOC), { uid: 'anon', name: '' }))
    await assertFails(setDoc(doc(asStudent(env(), STUDENT_A_UID), READER_DOC), { uid: STUDENT_A_UID, name: '' }))
    await assertFails(setDoc(doc(asUser(env(), OUTSIDER), READER_DOC), mine(OUTSIDER)))
    await assertFails(setDoc(doc(asUser(env(), TEACHER_A), READER_DOC), mine(TEACHER_A)))
  })

  test('한 번 정해지면 다른 관리자가 자기로 바꾸거나 지우지 못한다(읽는 사람 본인도)', async () => {
    await seedReader()
    const other = asUser(env(), ADMIN)
    await assertFails(setDoc(doc(other, READER_DOC), mine(ADMIN)))
    await assertFails(updateDoc(doc(other, READER_DOC), { uid: ADMIN.uid }))
    await assertFails(deleteDoc(doc(other, READER_DOC)))
    await assertFails(getDocs(collection(other, 'prayerInbox')))
    const me = asUser(env(), READER)
    await assertFails(updateDoc(doc(me, READER_DOC), { name: '새 이름' }))
    await assertFails(deleteDoc(doc(me, READER_DOC)))
  })

  test('누가 읽는지는 관리자만 본다', async () => {
    await seedReader()
    await assertSucceeds(getDoc(doc(asUser(env(), ADMIN), READER_DOC)))
    await assertSucceeds(getDoc(doc(asUser(env(), READER), READER_DOC)))
    for (const db of [asAnon(env()), asUser(env(), OUTSIDER), asUser(env(), TEACHER_A)]) {
      await assertFails(getDoc(doc(db, READER_DOC)))
    }
    await assertFails(getDocs(collection(asUser(env(), ADMIN), 'roles')))
  })

  test('정해지기 전에도 관리자는 "아직 없음"을 읽을 수 있다', async () => {
    const snap = await assertSucceeds(getDoc(doc(asUser(env(), ADMIN), READER_DOC)))
    expect(snap.exists()).toBe(false)
  })
})
