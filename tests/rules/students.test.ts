import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing'
import { collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, updateDoc, where } from 'firebase/firestore'
import { describe, expect, test } from 'vitest'
import {
  ADMIN,
  asAnon,
  asStudent,
  asUser,
  OUTSIDER,
  seed,
  STUDENT_A,
  STUDENT_A_UID,
  TEACHER_A,
  TOKEN_A,
  TOKEN_B,
  useRulesEnv,
} from './setup'

const env = useRulesEnv()

const NEW_TOKEN = 'Tok3n_N-newStudent0001'
const NEW_STUDENT = { name: '박새봄', classId: 'classA', birthday: null, active: true, streak: 0, lastPresent: null }

// 관리자가 아닌 모든 사람: 로그인 없음, 예전 개인 링크의 익명 기기, 초대 없는 계정, 예전에 초대받은 반 선생님(권한 없음)
const others = () => [asAnon(env()), asStudent(env(), STUDENT_A_UID), asUser(env(), OUTSIDER), asUser(env(), TEACHER_A)]

describe('students: 관리자만', () => {
  test('관리자는 학생을 하나씩도, 목록으로도 읽는다', async () => {
    const admin = asUser(env(), ADMIN)
    expect((await assertSucceeds(getDoc(doc(admin, `students/${TOKEN_A}`)))).data()).toEqual(STUDENT_A)
    expect((await assertSucceeds(getDocs(collection(admin, 'students')))).size).toBe(2)
    const byClass = await assertSucceeds(getDocs(query(collection(admin, 'students'), where('classId', '==', 'classB'))))
    expect(byClass.docs.map((d) => d.id)).toEqual([TOKEN_B])
  })

  test('예전 개인 링크의 토큰을 알아도 학생 문서를 읽지 못한다', async () => {
    for (const db of others()) {
      await assertFails(getDoc(doc(db, `students/${TOKEN_A}`)))
      await assertFails(getDocs(collection(db, 'students')))
      await assertFails(getDocs(query(collection(db, 'students'), where('classId', '==', 'classA'))))
    }
  })

  test('학생 생성·수정·삭제는 관리자만', async () => {
    for (const db of others()) {
      await assertFails(setDoc(doc(db, `students/${NEW_TOKEN}`), NEW_STUDENT))
      await assertFails(updateDoc(doc(db, `students/${TOKEN_A}`), { streak: 1, lastPresent: '2026-11-08' }))
      await assertFails(updateDoc(doc(db, `students/${TOKEN_A}`), { name: '바꿈' }))
      await assertFails(deleteDoc(doc(db, `students/${TOKEN_A}`)))
    }
    const admin = asUser(env(), ADMIN)
    await assertSucceeds(setDoc(doc(admin, `students/${NEW_TOKEN}`), NEW_STUDENT))
    await assertSucceeds(updateDoc(doc(admin, `students/${TOKEN_A}`), { classId: 'classB', active: false }))
    await assertSucceeds(deleteDoc(doc(admin, `students/${NEW_TOKEN}`)))
  })

  test('학생 문서 ID가 정해진 형식이 아니면 관리자도 만들지 못한다', async () => {
    const admin = asUser(env(), ADMIN)
    await assertFails(setDoc(doc(admin, 'students/short'), NEW_STUDENT))
    await assertFails(setDoc(doc(admin, 'students/has.dots.in.the.id.here'), NEW_STUDENT))
  })
})

describe('classes: 관리자만', () => {
  test('반 이름·담임 이름은 관리자만 읽고 쓴다(공개 주보에는 반 이름과 인원 숫자만 실린다)', async () => {
    for (const db of others()) {
      await assertFails(getDoc(doc(db, 'classes/classA')))
      await assertFails(getDocs(collection(db, 'classes')))
      await assertFails(setDoc(doc(db, 'classes/classC'), { name: '1학년 3반', grade: 1, order: 3 }))
      await assertFails(updateDoc(doc(db, 'classes/classA'), { name: '바꿈' }))
      await assertFails(deleteDoc(doc(db, 'classes/classA')))
    }
    const admin = asUser(env(), ADMIN)
    await assertSucceeds(getDoc(doc(admin, 'classes/classA')))
    expect((await assertSucceeds(getDocs(collection(admin, 'classes')))).size).toBe(2)
    await assertSucceeds(setDoc(doc(admin, 'classes/classC'), { name: '1학년 3반', grade: 1, order: 3 }))
    await assertSucceeds(updateDoc(doc(admin, 'classes/classA'), { homeroom: '윤새봄' }))
    await assertSucceeds(deleteDoc(doc(admin, 'classes/classC')))
  })
})

describe('studentSessions: 더 쓰지 않는다', () => {
  test('예전 익명 기기의 세션은 읽지도 쓰지도 못한다(관리자도)', async () => {
    const mine = asStudent(env(), STUDENT_A_UID)
    await assertFails(getDoc(doc(mine, `studentSessions/${STUDENT_A_UID}`)))
    await assertFails(setDoc(doc(mine, `studentSessions/${STUDENT_A_UID}`), { token: TOKEN_A }))
    await assertFails(setDoc(doc(asStudent(env(), 'newDevice'), 'studentSessions/newDevice'), { token: TOKEN_A }))
    const admin = asUser(env(), ADMIN)
    await assertFails(getDoc(doc(admin, `studentSessions/${STUDENT_A_UID}`)))
    await assertFails(getDocs(collection(admin, 'studentSessions')))
  })

  test('남아 있는 세션 문서는 아무 권한도 주지 않는다', async () => {
    // seedBase 가 studentSessions/stuA → TOKEN_A 를 심어 둔다
    await seed(env(), (db) => setDoc(doc(db, 'bulletins/2026-11-15'), { date: '2026-11-15', published: false }))
    const old = asStudent(env(), STUDENT_A_UID)
    await assertFails(getDoc(doc(old, `students/${TOKEN_A}`)))
    await assertFails(getDocs(collection(old, `students/${TOKEN_A}/attendance`)))
    await assertFails(getDoc(doc(old, 'bulletins/2026-11-15')))
  })
})
