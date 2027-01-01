import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing'
import { Bytes, collection, collectionGroup, deleteDoc, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where } from 'firebase/firestore'
import { beforeEach, describe, expect, test } from 'vitest'
import { createDeck, deleteDeck, getSlides, listDecks, renameDeck } from '../../src/data/decks'
import { addSong, changePlan, clearSermon, getPlan, savePlan, setSermon } from '../../src/data/worshipPlans'
import { ADMIN, asAnon, asStudent, asUser, OUTSIDER, seed, STUDENT_A_UID, TEACHER_A, useRulesEnv } from './setup'

const env = useRulesEnv()

const SUNDAY = '2027-01-03'
const DECK = 'decks/song1'
const SLIDE = `${DECK}/slides/0`
const PLAN = `worshipPlans/${SUNDAY}`
const bytes = (n = 8) => new Uint8Array(n).fill(7)

const deck = (uid = ADMIN.uid) => ({
  kind: 'song', title: '지어낸 노래', date: null, pages: 2, look: 'ink', made: 'pages', box: null, ready: false,
  createdBy: uid, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
})
const slide = (n = 0, data = bytes()) => ({ n, mode: 'ink', w: 1440, h: 1080, data: Bytes.fromUint8Array(data) })
const plan = (uid = ADMIN.uid) => ({
  date: SUNDAY, rows: [{ key: '찬송#0', deckIds: ['song1'] }], sermonDeckId: null, updatedBy: uid, updatedAt: serverTimestamp(),
})
// 로그인 없는 사람 · 예전 학생 기기 · 초대 없는 계정 · 권한 없는(예전 반 선생님) 계정
const others = () => [asAnon(env()), asStudent(env(), STUDENT_A_UID), asUser(env(), OUTSIDER), asUser(env(), TEACHER_A)]
// 쓰기 거절은 각자 자기 이름으로 써 본다: 남의 이름이라서가 아니라 관리자가 아니라서 거절돼야 한다
const writers = () => [
  { db: asAnon(env()), uid: 'anon' }, { db: asStudent(env(), STUDENT_A_UID), uid: STUDENT_A_UID },
  { db: asUser(env(), OUTSIDER), uid: OUTSIDER.uid }, { db: asUser(env(), TEACHER_A), uid: TEACHER_A.uid },
]

// docs/intent/worship-screen.md: 악보와 설교 자료는 로그인한 담당자(관리자)와 예배실 화면에서만 열린다.
// 이 사이트는 누구나 들어오므로, 악보 그림이 관리자 아닌 사람에게 읽히는 길이 하나도 없어야 한다.
describe('찬양 악보·설교 자료: decks', () => {
  beforeEach(async () => {
    await seed(env(), async (db) => {
      await setDoc(doc(db, DECK), { ...deck(), ready: true, createdAt: new Date(), updatedAt: new Date() })
      await setDoc(doc(db, SLIDE), slide())
    })
  })

  test('관리자만 읽는다: 자료의 겉 정보도, 악보 그림도, 목록도', async () => {
    for (const db of others()) {
      await assertFails(getDoc(doc(db, DECK)))
      await assertFails(getDoc(doc(db, SLIDE)))
      await assertFails(getDocs(collection(db, 'decks')))
      await assertFails(getDocs(query(collection(db, 'decks'), where('kind', '==', 'song'))))
      await assertFails(getDocs(collection(db, DECK, 'slides')))
    }
    // 묶음 질의로 모든 곡의 그림을 한꺼번에 읽는 길은 관리자에게도 열지 않는다(앱이 쓰지 않는다)
    for (const db of [...others(), asUser(env(), ADMIN)]) {
      await assertFails(getDocs(collectionGroup(db, 'slides')))
      await assertFails(getDocs(collectionGroup(db, 'decks')))
    }
    const admin = asUser(env(), ADMIN)
    expect((await assertSucceeds(getDoc(doc(admin, DECK)))).data()?.title).toBe('지어낸 노래')
    expect((await assertSucceeds(getDoc(doc(admin, SLIDE)))).data()?.data.toUint8Array()).toEqual(bytes())
  })

  test('관리자만 올리고 고치고 지운다', async () => {
    for (const { db, uid } of writers()) {
      await assertFails(setDoc(doc(db, 'decks/x'), deck(uid)))
      await assertFails(setDoc(doc(db, 'decks/x/slides/0'), slide()))
      await assertFails(setDoc(doc(db, SLIDE), slide()))
      await assertFails(updateDoc(doc(db, DECK), { title: '바꿈', updatedAt: serverTimestamp() }))
      await assertFails(deleteDoc(doc(db, DECK)))
      await assertFails(deleteDoc(doc(db, SLIDE)))
    }
    const admin = asUser(env(), ADMIN)
    await assertSucceeds(setDoc(doc(admin, 'decks/new'), deck()))
    await assertSucceeds(setDoc(doc(admin, 'decks/new/slides/0'), slide()))
    await assertSucceeds(updateDoc(doc(admin, 'decks/new'), { ready: true, updatedAt: serverTimestamp() }))
    await assertSucceeds(deleteDoc(doc(admin, 'decks/new/slides/0')))
    await assertSucceeds(deleteDoc(doc(admin, 'decks/new')))
  })

  test('겉 정보는 정해진 칸과 값만: 모르는 칸·빈 제목·남의 이름으로 올리기는 관리자도 거절', async () => {
    const admin = asUser(env(), ADMIN)
    const at = doc(admin, 'decks/new')
    await assertFails(setDoc(at, { ...deck(), lyrics: '가사 전문' }))
    await assertFails(setDoc(at, { ...deck(), title: '   ' }))
    await assertFails(setDoc(at, { ...deck(), title: '가'.repeat(61) }))
    await assertFails(setDoc(at, { ...deck(), kind: 'video' }))
    await assertFails(setDoc(at, { ...deck(), made: 'scan' }))
    await assertFails(setDoc(at, { ...deck(), pages: 0 }))
    await assertFails(setDoc(at, { ...deck(), pages: 201 }))
    await assertFails(setDoc(at, { ...deck(), date: '다음 주' }))
    await assertFails(setDoc(at, { ...deck(), createdBy: 'someone-else' }))
    await assertFails(setDoc(at, { ...deck(), createdAt: new Date(2020, 0, 1) }))
    await assertSucceeds(setDoc(at, { ...deck(), kind: 'sermon', date: SUNDAY, look: 'plain', box: [0, 0, 1, 1] }))
    // 잉크 네모는 0~1 사이의 수 넷(왼쪽 < 오른쪽, 위 < 아래)
    await assertFails(setDoc(at, { ...deck(), box: [0, 0, 1] }))
    await assertFails(setDoc(at, { ...deck(), box: ['가', '나', '다', '라'] }))
    await assertFails(setDoc(at, { ...deck(), box: [0, 0, 2, 1] }))
    await assertFails(setDoc(at, { ...deck(), box: [0.6, 0, 0.4, 1] }))
    await assertSucceeds(setDoc(doc(admin, 'decks/new2'), { ...deck(), box: [0.1, 0.2, 0.9, 0.8] }))
  })

  test('올린 사람과 종류는 나중에 바꾸지 못한다', async () => {
    const admin = asUser(env(), ADMIN)
    await assertFails(updateDoc(doc(admin, DECK), { createdBy: 'someone-else', updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(doc(admin, DECK), { kind: 'sermon', updatedAt: serverTimestamp() }))
    await assertSucceeds(updateDoc(doc(admin, DECK), { title: '새 제목', updatedAt: serverTimestamp() }))
  })

  test('그림 한 장은 정해진 칸과 크기만: 950KB 를 넘거나 글자를 넣으면 거절', async () => {
    const admin = asUser(env(), ADMIN)
    await assertFails(setDoc(doc(admin, `${DECK}/slides/1`), { ...slide(1), note: '메모' }))
    await assertFails(setDoc(doc(admin, `${DECK}/slides/1`), { ...slide(1), data: '그림 대신 글자' }))
    await assertFails(setDoc(doc(admin, `${DECK}/slides/1`), { ...slide(1), mode: 'video' }))
    await assertFails(setDoc(doc(admin, `${DECK}/slides/1`), { ...slide(1), w: 5000 }))
    await assertFails(setDoc(doc(admin, `${DECK}/slides/1`), slide(2))) // 문서 이름과 장 번호가 다름
    await assertFails(setDoc(doc(admin, `${DECK}/slides/first`), slide(1)))
    await assertFails(setDoc(doc(admin, `${DECK}/slides/1`), slide(1, bytes(950_001))))
    await assertFails(setDoc(doc(admin, `${DECK}/slides/1`), slide(1, bytes(0)))) // 빈 그림
    await assertSucceeds(setDoc(doc(admin, `${DECK}/slides/1`), slide(1, bytes(950_000))))
  })

  test('그림은 있는 자료 아래, 그 장수 안의 번호에만 올린다(지운 자료 아래에 주인 없는 그림이 남지 않게)', async () => {
    const admin = asUser(env(), ADMIN)
    await assertFails(setDoc(doc(admin, `${DECK}/slides/2`), slide(2))) // 이 곡은 두 장(0·1)
    await assertFails(setDoc(doc(admin, 'decks/gone/slides/0'), slide())) // 없는 자료
    await assertSucceeds(deleteDoc(doc(admin, SLIDE)))
    await assertSucceeds(deleteDoc(doc(admin, DECK)))
    await assertFails(setDoc(doc(admin, SLIDE), slide())) // 지운 뒤에는 올리지 못한다
  })

  test('자료 함수: 한 장이 실패하면 올리기를 멈추고 올린 것을 거둔다', async () => {
    const admin = asUser(env(), ADMIN)
    const slides = [0, 1, 2, 3, 4, 5].map((n) => ({ mode: 'ink' as const, w: n === 1 ? 5000 : 1440, h: 1080, bytes: bytes(10) })) // 둘째 장은 규칙이 거절(너비)
    await expect(createDeck(admin, ADMIN.uid, { kind: 'sermon', title: '끊긴 자료', date: SUNDAY, made: 'pages', box: null }, slides)).rejects.toThrow()
    expect(await listDecks(admin, 'sermon')).toEqual([])
  })

  test('자료 함수: 지우기는 먼저 「다 올림」 표시를 내린다. 이미 없는 자료는 남은 그림만 치운다', async () => {
    const admin = asUser(env(), ADMIN)
    await deleteDeck(admin, 'song1')
    expect((await getDoc(doc(admin, DECK))).exists()).toBe(false)
    expect(await getSlides(admin, 'song1')).toEqual([])
    await deleteDeck(admin, 'song1') // 없는 자료를 다시 지워도 오류가 아니다
  })

  test('자료 함수: 올리면 장마다 저장되고 다 올린 것으로 표시된다. 이름을 고치고, 그림까지 함께 지운다', async () => {
    const admin = asUser(env(), ADMIN)
    const seen: number[] = []
    const id = await createDeck(admin, ADMIN.uid, { kind: 'song', title: '새 노래', date: null, made: 'sheet', box: [0.1, 0.1, 0.9, 0.9] }, [
      { mode: 'ink', w: 1440, h: 1080, bytes: bytes(10) },
      { mode: 'plain', w: 1024, h: 768, bytes: bytes(20) },
    ], (done) => seen.push(done))
    expect(seen.sort()).toEqual([1, 2])
    const made = (await listDecks(admin, 'song')).find((d) => d.id === id)
    expect(made).toMatchObject({ title: '새 노래', pages: 2, look: 'mixed', made: 'sheet', ready: true, createdBy: ADMIN.uid })
    expect((await getSlides(admin, id)).map((s) => [s.n, s.mode, s.bytes.byteLength])).toEqual([[0, 'ink', 10], [1, 'plain', 20]])
    await renameDeck(admin, id, '고친 이름')
    expect((await listDecks(admin, 'song')).find((d) => d.id === id)?.title).toBe('고친 이름')
    expect(await listDecks(admin, 'sermon')).toEqual([])
    await deleteDeck(admin, id)
    expect((await listDecks(admin, 'song')).some((d) => d.id === id)).toBe(false)
    expect(await getSlides(admin, id)).toEqual([])
    // 권한 없는 계정은 자료 함수로도 읽지 못한다
    await assertFails(listDecks(asUser(env(), TEACHER_A), 'song'))
    await assertFails(getSlides(asAnon(env()), 'song1'))
  })
})

describe('예배 화면 준비: worshipPlans', () => {
  beforeEach(async () => {
    await seed(env(), (db) => setDoc(doc(db, PLAN), { ...plan(), updatedAt: new Date() }))
  })

  test('관리자만 읽고 쓴다', async () => {
    for (const { db, uid } of writers()) {
      await assertFails(getDoc(doc(db, PLAN)))
      await assertFails(getDocs(collection(db, 'worshipPlans')))
      await assertFails(setDoc(doc(db, PLAN), plan(uid)))
      await assertFails(changePlan(db, uid, SUNDAY, addSong('찬송#0', 'x')))
      await assertFails(deleteDoc(doc(db, PLAN)))
    }
    const admin = asUser(env(), ADMIN)
    await assertSucceeds(getDoc(doc(admin, PLAN)))
    await assertSucceeds(setDoc(doc(admin, PLAN), plan()))
    await assertSucceeds(deleteDoc(doc(admin, PLAN)))
  })

  test('주일 날짜 문서에만, 정해진 칸만, 자기 이름으로만 저장한다', async () => {
    const admin = asUser(env(), ADMIN)
    await assertFails(setDoc(doc(admin, 'worshipPlans/next-week'), { ...plan(), date: 'next-week' }))
    await assertFails(setDoc(doc(admin, PLAN), { ...plan(), date: '2027-01-10' }))
    await assertFails(setDoc(doc(admin, PLAN), { ...plan(), sheet: '악보 그림' }))
    await assertFails(setDoc(doc(admin, PLAN), { ...plan(), rows: '찬송' }))
    await assertFails(setDoc(doc(admin, PLAN), { ...plan(), sermonDeckId: 3 }))
    await assertFails(setDoc(doc(admin, PLAN), plan('someone-else')))
    await assertSucceeds(setDoc(doc(admin, PLAN), { ...plan(), sermonDeckId: 'sermonA' }))
  })

  test('자료 함수: 없는 주일은 빈 준비로 열리고, 곡이 없는 줄은 저장하지 않는다', async () => {
    const admin = asUser(env(), ADMIN)
    expect(await getPlan(admin, '2027-02-07')).toEqual({ rows: [], sermonDeckId: null })
    await savePlan(admin, ADMIN.uid, SUNDAY, {
      rows: [{ key: '경배와 찬양#0', deckIds: ['a', 'b'] }, { key: '봉헌#0', deckIds: [] }], sermonDeckId: 's1',
    })
    expect(await getPlan(admin, SUNDAY)).toEqual({ rows: [{ key: '경배와 찬양#0', deckIds: ['a', 'b'] }], sermonDeckId: 's1' })
    await assertFails(getPlan(asUser(env(), TEACHER_A), SUNDAY))
  })
})

// 총무가 곡을 넣는 동안 목사님이 설교 자료를 올린다: 서로의 것을 덮지 않아야 한다
describe('예배 화면 준비를 함께 고치기: changePlan', () => {
  test('없는 주일에도 바로 고친다. 곡 넣기와 설교 자료 잇기는 서로를 지우지 않는다', async () => {
    const admin = asUser(env(), ADMIN)
    expect(await changePlan(admin, ADMIN.uid, SUNDAY, addSong('경배와 찬양#0', 'a'))).toEqual({ rows: [{ key: '경배와 찬양#0', deckIds: ['a'] }], sermonDeckId: null })
    // 동시에 두 가지를 고쳐도 둘 다 남는다
    await Promise.all([
      changePlan(admin, ADMIN.uid, SUNDAY, addSong('경배와 찬양#0', 'b')),
      changePlan(admin, ADMIN.uid, SUNDAY, setSermon('s1')),
    ])
    expect(await getPlan(admin, SUNDAY)).toEqual({ rows: [{ key: '경배와 찬양#0', deckIds: ['a', 'b'] }], sermonDeckId: 's1' })
  })

  test('설교 자료 빼기: 그 사이 다른 분이 새 자료로 바꿨으면 그 연결은 그대로 둔다', async () => {
    const admin = asUser(env(), ADMIN)
    await changePlan(admin, ADMIN.uid, SUNDAY, setSermon('s2'))
    expect((await changePlan(admin, ADMIN.uid, SUNDAY, clearSermon('s1'))).sermonDeckId).toBe('s2')
    expect((await changePlan(admin, ADMIN.uid, SUNDAY, clearSermon('s2'))).sermonDeckId).toBeNull()
  })

  test('손으로 잘못 고친 문서도 열리고 다시 고칠 수 있다', async () => {
    await seed(env(), (db) => setDoc(doc(db, PLAN), { date: SUNDAY, rows: [null, {}, { key: '찬송#0', deckIds: ['a'] }], sermonDeckId: null, updatedBy: ADMIN.uid, updatedAt: new Date() }))
    const admin = asUser(env(), ADMIN)
    expect(await getPlan(admin, SUNDAY)).toEqual({ rows: [{ key: '찬송#0', deckIds: ['a'] }], sermonDeckId: null })
    expect((await changePlan(admin, ADMIN.uid, SUNDAY, addSong('찬송#0', 'b'))).rows).toEqual([{ key: '찬송#0', deckIds: ['a', 'b'] }])
  })
})
