import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing'
import { collection, deleteDoc, doc, getDoc, getDocs, serverTimestamp, setDoc } from 'firebase/firestore'
import { beforeEach, describe, expect, test } from 'vitest'
import { getBulletinMembers } from '../../src/data/content'
import { publishBulletin } from '../../src/data/bulletinDrafts'
import { getOfferings, saveOfferings } from '../../src/data/offerings'
import type { BulletinContent } from '../../src/types'
import { ADMIN, asAnon, asStudent, asUser, OUTSIDER, seed, STUDENT_A_UID, TEACHER_A, useRulesEnv } from './setup'

const env = useRulesEnv()

// 주일 12/6 에 드린 예물은 12/13 주보에 실린다.
const SUNDAY = '2026-12-06'
const NEXT = '2026-12-13'
const OFFERING = `offerings/${SUNDAY}`
const MEMBERS = `bulletins/${NEXT}/members/main`

const names = { tithe: ['김하늘'], thanks: ['이바다', '무명'], weekly: [] as string[] }
const record = (uid = ADMIN.uid, date = SUNDAY) => ({ date, ...names, updatedBy: uid, updatedAt: serverTimestamp() })
const roster = {
  sunday: SUNDAY,
  classes: [{ name: '1학년 1반', teachers: ['선생님A'], students: [{ name: '김하늘', present: true }] }],
}
const content: BulletinContent = {
  date: NEXT, order: [], hymns: [], scripture: '', sermonTitle: '', issue: '', leader: '',
  opening: { text: '', ref: '' }, nextServers: [], attendance: null,
}
const others = () => [asAnon(env()), asStudent(env(), STUDENT_A_UID), asUser(env(), OUTSIDER), asUser(env(), TEACHER_A)]

// docs/intent/four-faces-and-records.md: 담당자(관리자)가 적는 원본은 관리자만 읽고,
// 누구나 보는 것은 게시된 주보에 복사된 이름뿐이다. 금액을 둘 칸은 어디에도 없다.
describe('헌금 명단 원본: offerings', () => {
  beforeEach(async () => {
    await seed(env(), (db) => setDoc(doc(db, OFFERING), { date: SUNDAY, ...names, updatedBy: ADMIN.uid, updatedAt: new Date() }))
  })

  test('관리자만 읽는다: 로그인 없는 사람·예전 학생 기기·초대 없는 계정·권한 없는 계정은 못 읽는다', async () => {
    for (const db of others()) {
      await assertFails(getDoc(doc(db, OFFERING)))
      await assertFails(getDocs(collection(db, 'offerings')))
    }
    expect((await assertSucceeds(getDoc(doc(asUser(env(), ADMIN), OFFERING)))).data()?.tithe).toEqual(['김하늘'])
  })

  test('관리자만 쓰고 지운다', async () => {
    for (const db of others()) {
      await assertFails(setDoc(doc(db, OFFERING), record('x')))
      await assertFails(deleteDoc(doc(db, OFFERING)))
    }
    await assertSucceeds(setDoc(doc(asUser(env(), ADMIN), OFFERING), record()))
    await assertSucceeds(deleteDoc(doc(asUser(env(), ADMIN), OFFERING)))
  })

  test('금액 같은 다른 칸은 관리자도 두지 못한다', async () => {
    const admin = asUser(env(), ADMIN)
    await assertFails(setDoc(doc(admin, OFFERING), { ...record(), amounts: { 김하늘: 10000 } }))
    await assertFails(setDoc(doc(admin, OFFERING), { ...record(), total: 30000 }))
  })

  // 금액이 이름 칸을 타고 들어오는 길: 「이름 5만」, 전각 숫자, 이름 대신 넣은 맵·숫자
  test('이름 칸에 숫자를 곁들이거나 글자가 아닌 것을 넣으면 관리자도 거절', async () => {
    const admin = asUser(env(), ADMIN)
    for (const bad of [['김하늘 5만'], ['김하늘', '무명 10000원'], ['김하늘 ５만'], [{ name: '김하늘', amount: 50000 }], ['김하늘', 50000]]) {
      await assertFails(setDoc(doc(admin, OFFERING), { ...record(), tithe: bad }))
      await assertFails(setDoc(doc(admin, OFFERING), { ...record(), weekly: bad }))
    }
    await assertFails(setDoc(doc(admin, OFFERING), { ...record(), thanks: ['가'.repeat(31).concat('\n').repeat(300)] }))
    await assertSucceeds(setDoc(doc(admin, OFFERING), { ...record(), tithe: [], thanks: ['무명', '김 하늘(감사)'] }))
  })

  test('모양이 다르면 거절: 날짜가 아닌 문서 ID, 문서 ID 와 다른 date, 목록이 아닌 칸, 남의 uid, 임의 시각', async () => {
    const admin = asUser(env(), ADMIN)
    await assertFails(setDoc(doc(admin, 'offerings/abc'), record(ADMIN.uid, 'abc')))
    await assertFails(setDoc(doc(admin, OFFERING), record(ADMIN.uid, NEXT)))
    await assertFails(setDoc(doc(admin, OFFERING), { ...record(), tithe: '김하늘' }))
    await assertFails(setDoc(doc(admin, OFFERING), { date: SUNDAY, tithe: [], thanks: [], updatedBy: ADMIN.uid, updatedAt: serverTimestamp() }))
    await assertFails(setDoc(doc(admin, OFFERING), record('someone-else')))
    await assertFails(setDoc(doc(admin, OFFERING), { ...record(), updatedAt: new Date(2020, 0, 1) }))
    // 숫자 없는 이름으로 센다(숫자가 들면 그 이유로 거절되어 300명 제한을 지워도 통과해 버린다)
    const people = (n: number) => Array.from({ length: n }, (_, i) => `무명${String.fromCharCode(0xAC00 + i)}`)
    await assertFails(setDoc(doc(admin, OFFERING), { ...record(), weekly: people(301) }))
    await assertSucceeds(setDoc(doc(admin, OFFERING), { ...record(), weekly: people(300) }))
  })
})

describe('공개 주보에 실리는 반별 명단과 헌금 명단: members', () => {
  beforeEach(async () => {
    await seed(env(), async (db) => {
      await setDoc(doc(db, `bulletins/${NEXT}`), { date: NEXT, published: true })
      await setDoc(doc(db, MEMBERS), { newFriends: [], birthdays: [], roster, offerings: { sunday: SUNDAY, ...names } })
    })
  })

  test('게시된 주보의 명단과 헌금하신 분 이름은 누구나 읽는다', async () => {
    for (const db of others()) {
      const data = (await assertSucceeds(getDoc(doc(db, MEMBERS)))).data()
      expect(data?.roster.classes[0].students[0]).toEqual({ name: '김하늘', present: true })
      expect(data?.offerings.thanks).toEqual(['이바다', '무명'])
    }
  })

  test('게시 전 주보의 명단은 관리자만 읽는다', async () => {
    await seed(env(), (db) => setDoc(doc(db, `bulletins/${NEXT}`), { date: NEXT, published: false }))
    for (const db of others()) await assertFails(getDoc(doc(db, MEMBERS)))
    await assertSucceeds(getDoc(doc(asUser(env(), ADMIN), MEMBERS)))
  })

  test('관리자는 명단과 헌금 명단을 싣고, 둘 다 null 로 비울 수 있다', async () => {
    const admin = asUser(env(), ADMIN)
    await assertSucceeds(setDoc(doc(admin, MEMBERS), { newFriends: [], birthdays: [], roster, offerings: { sunday: SUNDAY, ...names } }))
    await assertSucceeds(setDoc(doc(admin, MEMBERS), { newFriends: [], birthdays: [], roster: null, offerings: null }))
  })

  test('명단에 다른 칸(금액·낯선 키)을 섞으면 거절', async () => {
    const admin = asUser(env(), ADMIN)
    const base = { newFriends: [], birthdays: [] }
    await assertFails(setDoc(doc(admin, MEMBERS), { ...base, offerings: { sunday: SUNDAY, ...names, amounts: [1] } }))
    await assertFails(setDoc(doc(admin, MEMBERS), { ...base, offerings: ['김하늘'] }))
    await assertFails(setDoc(doc(admin, MEMBERS), { ...base, offerings: { sunday: SUNDAY, ...names, tithe: ['김하늘 5만'] } }))
    await assertFails(setDoc(doc(admin, MEMBERS), { ...base, offerings: { sunday: SUNDAY, ...names, weekly: [{ name: '김하늘', amount: 1 }] } }))
    await assertFails(setDoc(doc(admin, MEMBERS), { ...base, offerings: { sunday: 'x', ...names } }))
    await assertFails(setDoc(doc(admin, MEMBERS), { ...base, roster: { ...roster, classIds: ['classA'] } }))
    await assertFails(setDoc(doc(admin, MEMBERS), { ...base, roster: { sunday: SUNDAY, classes: 'x' } }))
    await assertFails(setDoc(doc(admin, MEMBERS), { ...base, roster: [] }))
  })

  test('관리자가 아니면 명단을 쓰지 못한다', async () => {
    for (const db of others()) {
      await assertFails(setDoc(doc(db, MEMBERS), { newFriends: [], birthdays: [], roster, offerings: null }))
    }
  })
})

describe('헌금 명단을 저장하고 게시하는 길: saveOfferings · publishBulletin', () => {
  test('게시 전에 적어 둔 명단은 원본에만 남고, 게시할 때 주보에 실린다', async () => {
    const admin = asUser(env(), ADMIN)
    expect(await saveOfferings(admin, ADMIN.uid, SUNDAY, names)).toBeNull()
    expect(await getOfferings(admin, SUNDAY)).toEqual(names)
    // 게시 전: 주보의 members 문서를 만들지 않는다(관리자로 직접 본다 — 로그인 없는 사람은 문서가 있어도 거절이라 구별이 안 된다)
    expect((await getDoc(doc(admin, MEMBERS))).exists()).toBe(false)
    expect(await getBulletinMembers(asAnon(env()), NEXT)).toBeNull()

    await publishBulletin(admin, ADMIN.uid, content, { newFriends: [], birthdays: [], roster })
    const seen = await getBulletinMembers(asAnon(env()), NEXT)
    expect(seen?.offerings).toEqual({ sunday: SUNDAY, ...names })
    expect(seen?.roster).toEqual(roster)
  })

  test('이미 게시된 주보가 있으면 저장하는 순간 그 주보의 명단도 바뀌고, 다른 칸은 그대로다', async () => {
    const admin = asUser(env(), ADMIN)
    await publishBulletin(admin, ADMIN.uid, content, { newFriends: ['윤새봄'], birthdays: [], roster })
    expect((await getBulletinMembers(asAnon(env()), NEXT))?.offerings).toBeNull()

    expect(await saveOfferings(admin, ADMIN.uid, SUNDAY, names)).toBe(NEXT)
    const seen = await getBulletinMembers(asAnon(env()), NEXT)
    expect(seen?.offerings).toEqual({ sunday: SUNDAY, ...names })
    expect(seen?.newFriends).toEqual(['윤새봄'])
    expect(seen?.roster).toEqual(roster)

    // 이름을 모두 지우면 주보에서도 빠진다
    await saveOfferings(admin, ADMIN.uid, SUNDAY, { tithe: [], thanks: [], weekly: [] })
    expect((await getBulletinMembers(asAnon(env()), NEXT))?.offerings).toBeNull()
  })

  test('게시를 내린 주보에는 저장해도 싣지 않는다', async () => {
    const admin = asUser(env(), ADMIN)
    await seed(env(), (db) => setDoc(doc(db, `bulletins/${NEXT}`), { date: NEXT, published: false }))
    expect(await saveOfferings(admin, ADMIN.uid, SUNDAY, names)).toBeNull()
    expect((await getDoc(doc(admin, MEMBERS))).exists()).toBe(false)
  })

  test('섞여 온 다른 칸과 빈 이름·같은 이름은 저장 전에 버린다', async () => {
    const admin = asUser(env(), ADMIN)
    const dirty = { tithe: [' 김하늘 ', '', '김하늘'], thanks: [], weekly: ['무명'], amounts: { 김하늘: 1 } }
    await saveOfferings(admin, ADMIN.uid, SUNDAY, dirty as never)
    const saved = (await getDoc(doc(admin, OFFERING))).data()!
    expect(Object.keys(saved).sort()).toEqual(['date', 'thanks', 'tithe', 'updatedAt', 'updatedBy', 'weekly'])
    expect(saved.tithe).toEqual(['김하늘'])
  })

  test('관리자가 아니면 저장하지 못한다', async () => {
    await expect(saveOfferings(asUser(env(), TEACHER_A), TEACHER_A.uid, SUNDAY, names)).rejects.toThrow()
    await expect(saveOfferings(asAnon(env()), 'x', SUNDAY, names)).rejects.toThrow()
  })
})
