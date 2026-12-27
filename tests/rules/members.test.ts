import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing'
import { collection, collectionGroup, deleteDoc, doc, getDoc, getDocs, setDoc } from 'firebase/firestore'
import { beforeEach, describe, expect, test } from 'vitest'
import { ADMIN, asAnon, asStudent, asUser, OUTSIDER, seed, STUDENT_A_UID, TEACHER_A, useRulesEnv } from './setup'

const env = useRulesEnv()

const DATE = '2026-11-15'
const MEMBERS = `bulletins/${DATE}/members/main`
const INFO = 'memberInfo/main'

// 누구나 들어오는 사이트(docs/intent/open-access.md): 게시된 주보의 새 친구·생일, 섬기는 분·연락처는 누구나 읽는다.
describe('주보에 실리는 이름: members · memberInfo', () => {
  beforeEach(async () => {
    await seed(env(), async (db) => {
      await setDoc(doc(db, `bulletins/${DATE}`), { date: DATE, published: true })
      await setDoc(doc(db, MEMBERS), { newFriends: ['윤새봄'], birthdays: [] })
      await setDoc(doc(db, INFO), { servants: [], contacts: [{ label: '담당 목사님', phone: '010-0000-0000' }] })
    })
  })

  test('로그인 없는 사람도 게시된 주보의 members 와 memberInfo 를 읽는다', async () => {
    const anon = asAnon(env())
    expect((await assertSucceeds(getDoc(doc(anon, MEMBERS)))).data()?.newFriends).toEqual(['윤새봄'])
    expect((await assertSucceeds(getDoc(doc(anon, INFO)))).data()?.contacts).toHaveLength(1)
  })

  test('예전 익명 기기·초대 없는 계정·권한 없는 계정도 똑같이 읽는다', async () => {
    for (const db of [asStudent(env(), STUDENT_A_UID), asUser(env(), OUTSIDER), asUser(env(), TEACHER_A)]) {
      await assertSucceeds(getDoc(doc(db, MEMBERS)))
      await assertSucceeds(getDoc(doc(db, INFO)))
    }
  })

  test('게시 전 주보의 members 는 관리자만 읽는다', async () => {
    await seed(env(), (db) => setDoc(doc(db, `bulletins/${DATE}`), { date: DATE, published: false }))
    for (const db of [asAnon(env()), asStudent(env(), STUDENT_A_UID), asUser(env(), OUTSIDER), asUser(env(), TEACHER_A)]) {
      await assertFails(getDoc(doc(db, MEMBERS)))
    }
    await assertSucceeds(getDoc(doc(asUser(env(), ADMIN), MEMBERS)))
  })

  test('부모 주보가 없는 members 는 관리자만 읽는다', async () => {
    const ORPHAN = '2026-11-22'
    await seed(env(), (db) => setDoc(doc(db, `bulletins/${ORPHAN}/members/main`), { newFriends: ['다온'], birthdays: [] }))
    await assertFails(getDoc(doc(asAnon(env()), `bulletins/${ORPHAN}/members/main`)))
    await assertFails(getDoc(doc(asUser(env(), TEACHER_A), `bulletins/${ORPHAN}/members/main`)))
    await assertSucceeds(getDoc(doc(asUser(env(), ADMIN), `bulletins/${ORPHAN}/members/main`)))
  })

  test('쓰기는 관리자만, main 문서에 정해진 키만', async () => {
    const admin = asUser(env(), ADMIN)
    await assertSucceeds(setDoc(doc(admin, MEMBERS), { newFriends: [], birthdays: [] }))
    await assertFails(setDoc(doc(admin, `bulletins/${DATE}/members/other`), { newFriends: [], birthdays: [] }))
    // 헌금 명단 같은 다른 칸은 관리자도 싣지 못한다
    await assertFails(setDoc(doc(admin, MEMBERS), { newFriends: [], birthdays: [], offerings: ['x'] }))
    await assertSucceeds(setDoc(doc(admin, INFO), { servants: [], contacts: [] }))
    await assertFails(setDoc(doc(admin, INFO), { servants: [], contacts: [], x: 1 }))
    await assertFails(setDoc(doc(admin, 'memberInfo/other'), { servants: [], contacts: [] }))
  })

  test('관리자가 아니면 아무도 쓰거나 지우지 못한다', async () => {
    for (const db of [asAnon(env()), asStudent(env(), STUDENT_A_UID), asUser(env(), OUTSIDER), asUser(env(), TEACHER_A)]) {
      await assertFails(setDoc(doc(db, INFO), { servants: [], contacts: [] }))
      await assertFails(setDoc(doc(db, MEMBERS), { newFriends: [], birthdays: [] }))
      await assertFails(deleteDoc(doc(db, MEMBERS)))
      await assertFails(deleteDoc(doc(db, INFO)))
    }
  })

  test('목록·컬렉션 그룹 질의는 누구도 안 된다', async () => {
    for (const db of [asAnon(env()), asUser(env(), TEACHER_A), asUser(env(), ADMIN)]) {
      await assertFails(getDocs(collection(db, 'memberInfo')))
      await assertFails(getDocs(collection(db, 'bulletins', DATE, 'members')))
      await assertFails(getDocs(collectionGroup(db, 'members')))
    }
  })

  test('관리자도 main 이 아닌 문서는 못 지우고, main 은 지운다', async () => {
    const admin = asUser(env(), ADMIN)
    await assertFails(deleteDoc(doc(admin, `bulletins/${DATE}/members/other`)))
    await assertFails(deleteDoc(doc(admin, 'memberInfo/other')))
    await assertSucceeds(deleteDoc(doc(admin, MEMBERS)))
    await assertSucceeds(deleteDoc(doc(admin, INFO)))
  })
})
