import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing'
import { addDoc, collection, deleteDoc, doc, getDoc, getDocs, setDoc, updateDoc } from 'firebase/firestore'
import { beforeEach, describe, expect, test } from 'vitest'
import { ADMIN, asAnon, asStudent, asUser, OUTSIDER, seed, STUDENT_A_UID, TEACHER_A, useRulesEnv } from './setup'

const env = useRulesEnv()

// 이름·생일은 꾸며 낸 것이다.
const ONE = { name: '한가람', birthday: '03-05', lunar: false }
const NEW = { name: '윤슬', birthday: '11-25', lunar: true, title: '부장님' }

// 관리자가 아닌 모든 사람: 로그인 없음, 예전 개인 링크의 익명 기기, 초대 없는 계정, 권한 없는 계정
const others = () => [asAnon(env()), asStudent(env(), STUDENT_A_UID), asUser(env(), OUTSIDER), asUser(env(), TEACHER_A)]

beforeEach(async () => {
  await seed(env(), async (db) => {
    await setDoc(doc(db, 'staffBirthdays/one'), ONE)
  })
})

describe('staffBirthdays: 관리자만', () => {
  test('관리자는 하나씩도, 목록으로도 읽는다', async () => {
    const admin = asUser(env(), ADMIN)
    expect((await assertSucceeds(getDoc(doc(admin, 'staffBirthdays/one')))).data()).toEqual(ONE)
    expect((await assertSucceeds(getDocs(collection(admin, 'staffBirthdays')))).size).toBe(1)
  })

  test('관리자가 아니면 읽지도 쓰지도 지우지도 못한다', async () => {
    for (const db of others()) {
      await assertFails(getDoc(doc(db, 'staffBirthdays/one')))
      await assertFails(getDocs(collection(db, 'staffBirthdays')))
      await assertFails(addDoc(collection(db, 'staffBirthdays'), NEW))
      await assertFails(updateDoc(doc(db, 'staffBirthdays/one'), { birthday: '03-06' }))
      await assertFails(deleteDoc(doc(db, 'staffBirthdays/one')))
    }
  })

  test('관리자는 더하고 고치고 지운다', async () => {
    const admin = asUser(env(), ADMIN)
    const ref = await assertSucceeds(addDoc(collection(admin, 'staffBirthdays'), NEW))
    await assertSucceeds(updateDoc(ref, { birthday: '12-30', lunar: true }))
    await assertSucceeds(setDoc(doc(admin, 'staffBirthdays/one'), { name: '한가람', birthday: '03-06', lunar: false }))
    await assertSucceeds(deleteDoc(ref))
  })

  test('월-일과 이름·호칭만 둔다: 태어난 해·전화번호 같은 다른 칸은 관리자도 넣지 못한다', async () => {
    const admin = asUser(env(), ADMIN)
    const add = (data: Record<string, unknown>) => addDoc(collection(admin, 'staffBirthdays'), data)
    await assertFails(add({ ...ONE, year: 1979 }))
    await assertFails(add({ ...ONE, phone: '010-0000-0000' }))
    await assertFails(add({ ...ONE, birthday: '1979-03-05' }))
    await assertFails(add({ ...ONE, birthday: '79.03.05' }))
    await assertFails(add({ ...ONE, birthday: '13-01' }))
    await assertFails(add({ ...ONE, birthday: '03-32' }))
    await assertFails(add({ ...ONE, birthday: '3-5' }))
    await assertFails(updateDoc(doc(admin, 'staffBirthdays/one'), { year: 1979 }))
  })

  test('빠진 칸·틀린 모양은 받지 않는다', async () => {
    const admin = asUser(env(), ADMIN)
    const add = (data: Record<string, unknown>) => addDoc(collection(admin, 'staffBirthdays'), data)
    await assertFails(add({ name: '한가람', birthday: '03-05' }))
    await assertFails(add({ birthday: '03-05', lunar: false }))
    await assertFails(add({ name: '한가람', lunar: false }))
    await assertFails(add({ ...ONE, name: '' }))
    await assertFails(add({ ...ONE, name: '   ' }))
    await assertFails(add({ ...ONE, name: '가'.repeat(21) }))
    await assertFails(add({ ...ONE, name: 7 }))
    await assertFails(add({ ...ONE, lunar: 'yes' }))
    await assertFails(add({ ...ONE, title: '가'.repeat(11) }))
    // 호칭은 목사님·선생님·부장님·부감님 넷 가운데 하나
    await assertFails(add({ ...ONE, title: '전도사님' }))
    await assertFails(add({ ...ONE, title: '교사' }))
    await assertFails(add({ ...ONE, title: '' }))
    await assertFails(add({ ...ONE, title: 3 }))
    // 이름·호칭은 주보에 그대로 실리므로 값에 숫자(전화번호·태어난 해·반)를 곁들이지 못한다
    await assertFails(add({ ...ONE, name: '010-1234-5678' }))
    await assertFails(add({ ...ONE, name: '한가람 1979' }))
    await assertFails(add({ ...ONE, name: '한가람 ２반' }))
    await assertFails(add({ ...ONE, title: '2-1 담임' }))
    await assertFails(add({ ...ONE, title: '１９７９' }))
    // 음력 달은 길어야 30일
    await assertFails(add({ ...ONE, birthday: '03-31', lunar: true }))
    await assertSucceeds(add({ ...ONE, birthday: '03-30', lunar: true }))
    await assertSucceeds(add({ ...ONE, birthday: '03-31', lunar: false }))
  })
})
