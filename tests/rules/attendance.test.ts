import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing'
import {
  collection,
  collectionGroup,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore'
import { describe, expect, test } from 'vitest'
import {
  ADMIN,
  asAnon,
  asStudent,
  asUser,
  OUTSIDER,
  seed,
  STUDENT_A_UID,
  TEACHER_A,
  TOKEN_A,
  TOKEN_B,
  type TestUser,
  useRulesEnv,
} from './setup'

const env = useRulesEnv()

const DATE = '2026-11-08'
const att = (token: string, date = DATE) => `students/${token}/attendance/${date}`
const record = (u: TestUser, date = DATE) => ({ date, present: true, by: u.uid, at: serverTimestamp() })

// 관리자가 아닌 모든 사람. TEACHER_A 는 예전에 classA 를 맡았던 계정(이제 권한 없음).
const others = () => [asAnon(env()), asStudent(env(), STUDENT_A_UID), asUser(env(), OUTSIDER), asUser(env(), TEACHER_A)]

async function seedAttendance() {
  await seed(env(), async (db) => {
    const at = Timestamp.fromDate(new Date('2026-11-08T01:00:00Z'))
    await setDoc(doc(db, att(TOKEN_A, '2026-11-01')), { date: '2026-11-01', present: true, by: 'tA', at })
    await setDoc(doc(db, att(TOKEN_A, DATE)), { date: DATE, present: true, by: 'tA', at })
    await setDoc(doc(db, att(TOKEN_B, DATE)), { date: DATE, present: false, by: 'tB', at })
  })
}

describe('attendance 쓰기: 관리자가 모든 반을', () => {
  test('관리자는 어느 반 학생이든 출석을 기록한다', async () => {
    const admin = asUser(env(), ADMIN)
    await assertSucceeds(setDoc(doc(admin, att(TOKEN_A)), record(ADMIN)))
    await assertSucceeds(setDoc(doc(admin, att(TOKEN_B)), record(ADMIN)))
  })

  test('data 계층의 출석 배치(출석 문서 + streak·lastPresent)가 통과한다', async () => {
    const admin = asUser(env(), ADMIN)
    const batch = writeBatch(admin)
    batch.set(doc(admin, att(TOKEN_A)), record(ADMIN))
    batch.update(doc(admin, `students/${TOKEN_A}`), { streak: 1, lastPresent: DATE })
    await assertSucceeds(batch.commit())
  })

  test('예전에 그 반을 맡았던 계정을 포함해 관리자가 아니면 기록하지 못한다', async () => {
    await assertFails(setDoc(doc(asAnon(env()), att(TOKEN_A)), { date: DATE, present: true, by: 'anon', at: serverTimestamp() }))
    await assertFails(setDoc(doc(asStudent(env(), STUDENT_A_UID), att(TOKEN_A)), { date: DATE, present: true, by: STUDENT_A_UID, at: serverTimestamp() }))
    await assertFails(setDoc(doc(asUser(env(), OUTSIDER), att(TOKEN_A)), record(OUTSIDER)))
    await assertFails(setDoc(doc(asUser(env(), TEACHER_A), att(TOKEN_A)), record(TEACHER_A)))
    const a = asUser(env(), TEACHER_A)
    const batch = writeBatch(a)
    batch.set(doc(a, att(TOKEN_A)), record(TEACHER_A))
    batch.update(doc(a, `students/${TOKEN_A}`), { streak: 1, lastPresent: DATE })
    await assertFails(batch.commit())
  })

  test('by가 본인 uid가 아니면 거부', async () => {
    await assertFails(setDoc(doc(asUser(env(), ADMIN), att(TOKEN_A)), record(TEACHER_A)))
  })

  test('date 필드와 문서 ID가 다르거나 날짜 형식이 아니면 거부', async () => {
    const admin = asUser(env(), ADMIN)
    await assertFails(setDoc(doc(admin, att(TOKEN_A)), record(ADMIN, '2026-11-01')))
    await assertFails(setDoc(doc(admin, att(TOKEN_A, 'today')), record(ADMIN, 'today')))
  })

  test('present가 bool이 아니거나, at이 서버 시각이 아니거나, 여분 키가 있으면 거부', async () => {
    const admin = asUser(env(), ADMIN)
    const ref = doc(admin, att(TOKEN_A))
    await assertFails(setDoc(ref, { ...record(ADMIN), present: 'yes' }))
    await assertFails(setDoc(ref, { ...record(ADMIN), at: Timestamp.fromDate(new Date('2020-01-01T00:00:00Z')) }))
    await assertFails(setDoc(ref, { ...record(ADMIN), note: 'x' }))
    await assertFails(setDoc(ref, { date: DATE, present: true, by: ADMIN.uid }))
  })

  test('update로 by를 남의 uid로 바꾸면 거부', async () => {
    await seedAttendance()
    const admin = asUser(env(), ADMIN)
    await assertFails(updateDoc(doc(admin, att(TOKEN_A)), { by: 'someoneElse' }))
    await assertSucceeds(setDoc(doc(admin, att(TOKEN_A)), { ...record(ADMIN), present: false }))
  })

  test('출석 삭제는 관리자만', async () => {
    await seedAttendance()
    for (const db of others()) await assertFails(deleteDoc(doc(db, att(TOKEN_A))))
    await assertSucceeds(deleteDoc(doc(asUser(env(), ADMIN), att(TOKEN_A))))
  })
})

describe('attendance 읽기: 관리자만', () => {
  test('관리자는 학생별 출석과 그 주일 전체 출석을 읽는다', async () => {
    await seedAttendance()
    const admin = asUser(env(), ADMIN)
    expect((await assertSucceeds(getDocs(collection(admin, `students/${TOKEN_A}/attendance`)))).size).toBe(2)
    await assertSucceeds(getDoc(doc(admin, att(TOKEN_A))))
    const group = await assertSucceeds(getDocs(query(collectionGroup(admin, 'attendance'), where('date', '==', DATE))))
    expect(group.size).toBe(2)
  })

  test('예전 개인 링크의 토큰을 알아도 출석을 읽지 못한다', async () => {
    await seedAttendance()
    for (const db of others()) {
      await assertFails(getDoc(doc(db, att(TOKEN_A))))
      await assertFails(getDocs(collection(db, `students/${TOKEN_A}/attendance`)))
      await assertFails(getDocs(query(collectionGroup(db, 'attendance'), where('date', '==', DATE))))
    }
  })
})
