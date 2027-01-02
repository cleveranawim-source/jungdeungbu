import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing'
import { collection, deleteDoc, doc, getDoc, getDocs, serverTimestamp, setDoc } from 'firebase/firestore'
import { beforeEach, describe, expect, test } from 'vitest'
import { getRejoice, listRejoice, RejoiceChanged, saveRejoice } from '../../src/data/rejoice'
import { REJOICE_MAX_SONGS } from '../../src/lib/rejoice'
import { ADMIN, asAnon, asStudent, asUser, OUTSIDER, seed, STUDENT_A_UID, TEACHER_A, useRulesEnv } from './setup'

const env = useRulesEnv()

const SUNDAY = '2027-01-10'
const PATH = `rejoice/${SUNDAY}`
const A = 'aaaaaaaaaaa'
const B = 'bbbbbbbbbbb'
const songs = [{ title: '은혜 아니면', videoId: A }, { title: '주의 집에 거하는 자', videoId: B }]
const record = (uid = ADMIN.uid, date = SUNDAY, list: unknown = songs) => ({ date, songs: list, updatedBy: uid, updatedAt: serverTimestamp() })
const others = () => [asAnon(env()), asStudent(env(), STUDENT_A_UID), asUser(env(), OUTSIDER), asUser(env(), TEACHER_A)]

// docs/intent/rejoice-tab.md: 누구나 미리 듣고, 올리는 것은 관리하는 분들만(새 권한을 만들지 않는다).
describe('리조이스: rejoice', () => {
  beforeEach(async () => {
    await seed(env(), (db) => setDoc(doc(db, PATH), { date: SUNDAY, songs, updatedBy: ADMIN.uid, updatedAt: new Date() }))
  })

  test('누구나 읽는다: 로그인 없는 사람도 한 주일 것과 목록을 읽는다', async () => {
    for (const db of [...others(), asUser(env(), ADMIN)]) {
      expect((await assertSucceeds(getDoc(doc(db, PATH)))).data()?.songs).toEqual(songs)
      expect((await assertSucceeds(getDocs(collection(db, 'rejoice')))).size).toBe(1)
    }
  })

  test('관리자만 쓰고 지운다: 로그인 없는 사람·예전 학생 기기·초대 없는 계정·권한 없는 계정은 못 한다', async () => {
    // 모양은 다 맞게(updatedBy 도 제 uid 로) 써도 관리자가 아니면 거절된다 — isAdmin() 이 빠지면 이 시험이 잡는다
    const uids = [undefined, STUDENT_A_UID, OUTSIDER.uid, TEACHER_A.uid]
    for (const [i, db] of others().entries()) {
      const uid = uids[i] ?? 'nobody'
      await assertFails(setDoc(doc(db, PATH), record(uid)))
      await assertFails(setDoc(doc(db, 'rejoice/2027-01-17'), record(uid, '2027-01-17')))
      await assertFails(deleteDoc(doc(db, PATH)))
    }
    const admin = asUser(env(), ADMIN)
    await assertSucceeds(setDoc(doc(admin, PATH), record()))
    await assertSucceeds(setDoc(doc(admin, 'rejoice/2027-01-17'), record(ADMIN.uid, '2027-01-17')))
    await assertSucceeds(deleteDoc(doc(admin, PATH)))
  })

  test('모양이 다르면 관리자도 거절: 날짜가 아닌 문서 ID, 다른 date, 남의 uid, 임의 시각, 다른 칸', async () => {
    const admin = asUser(env(), ADMIN)
    await assertFails(setDoc(doc(admin, 'rejoice/abc'), record(ADMIN.uid, 'abc')))
    await assertFails(setDoc(doc(admin, PATH), record(ADMIN.uid, '2027-01-17')))
    await assertFails(setDoc(doc(admin, PATH), record('someone-else')))
    await assertFails(setDoc(doc(admin, PATH), { ...record(), updatedAt: new Date(2020, 0, 1) }))
    await assertFails(setDoc(doc(admin, PATH), { ...record(), note: '메모' }))
    await assertFails(setDoc(doc(admin, PATH), { date: SUNDAY, updatedBy: ADMIN.uid, updatedAt: serverTimestamp() }))
  })

  test('곡 목록: 1~12곡, 곡마다 제목(1~60자)과 영상 ID(11자)만', async () => {
    const admin = asUser(env(), ADMIN)
    const put = (list: unknown) => setDoc(doc(admin, PATH), record(ADMIN.uid, SUNDAY, list))
    const many = (n: number) => Array.from({ length: n }, (_, i) => ({ title: `곡 ${i + 1}`, videoId: A }))
    await assertSucceeds(put(many(REJOICE_MAX_SONGS)))
    await assertFails(put(many(REJOICE_MAX_SONGS + 1)))
    await assertFails(put([]))
    await assertFails(put('은혜 아니면'))
    await assertFails(put({ 0: songs[0] }))
    await assertSucceeds(put([{ title: '가'.repeat(60), videoId: 'abc_DEF-123' }]))
    for (const bad of [
      { title: '가'.repeat(61), videoId: A },
      { title: '', videoId: A },
      { title: '   ', videoId: A },
      { title: 3, videoId: A },
      { videoId: A },
      { title: '제목만' },
      { title: '주소를 통째로', videoId: 'https://youtu.be/aaaaaaaaaaa' },
      { title: '짧은 ID', videoId: 'aaaaaaaaaa' },
      { title: '긴 ID', videoId: 'aaaaaaaaaaaa' },
      { title: '따옴표', videoId: 'aaaa"aaaaaa' },
      { title: '빗금', videoId: 'aaaa/aaaaaa' },
      { title: '다른 칸', videoId: A, url: 'https://example.com' },
      '은혜 아니면',
      null,
    ]) {
      // 첫 줄에서도, 마지막 줄(열두 번째)에서도 거절한다
      await assertFails(put([bad]))
      await assertFails(put([...many(REJOICE_MAX_SONGS - 1), bad]))
    }
  })

  test('자료 함수: 저장하고 읽고, 곡이 없으면 문서를 지운다', async () => {
    const admin = asUser(env(), ADMIN)
    const anon = asAnon(env())
    await saveRejoice(admin, ADMIN.uid, '2027-01-03', [{ title: '  지난주 곡  ', videoId: B }])
    await saveRejoice(admin, ADMIN.uid, '2027-01-17', [{ title: '다음 주 곡', videoId: A }])
    expect(await getRejoice(anon, '2027-01-03')).toEqual([{ title: '지난주 곡', videoId: B }])
    expect(await getRejoice(anon, '2026-12-27')).toEqual([])
    // 누구나 보는 탭은 이번 주일까지만 받는다(미리 올린 다음 주 것은 아직)
    expect((await listRejoice(anon, { upTo: SUNDAY })).map((w) => w.date)).toEqual([SUNDAY, '2027-01-03'])
    expect((await listRejoice(admin)).map((w) => w.date)).toEqual(['2027-01-17', SUNDAY, '2027-01-03'])
    expect(await saveRejoice(admin, ADMIN.uid, SUNDAY, [])).toEqual([])
    expect((await getDoc(doc(anon, PATH))).exists()).toBe(false)
    // 로그인 없는 사람은 자료 함수로도 쓰지 못한다
    await assertFails(saveRejoice(anon, 'x', SUNDAY, songs))
    await assertFails(saveRejoice(anon, 'x', '2027-01-03', []))
  })

  test('그 사이 다른 분이 고친 주일은 덮어쓰지 않는다: 본 것과 저장된 것이 다르면 알리고 그대로 둔다', async () => {
    const admin = asUser(env(), ADMIN)
    const mine = [{ title: '내가 적은 곡', videoId: B }]
    // 화면이 빈 주일로 알고 있었는데 그 사이 곡이 올라와 있다
    const stale = await saveRejoice(admin, ADMIN.uid, SUNDAY, mine, []).catch((e: unknown) => e)
    expect(stale).toBeInstanceOf(RejoiceChanged)
    expect((stale as RejoiceChanged).now).toEqual(songs)
    expect(await getRejoice(admin, SUNDAY)).toEqual(songs)
    // 곡을 다 지우는 저장도 마찬가지
    await expect(saveRejoice(admin, ADMIN.uid, SUNDAY, [], [songs[0]])).rejects.toBeInstanceOf(RejoiceChanged)
    expect(await getRejoice(admin, SUNDAY)).toEqual(songs)
    // 본 것이 저장된 것과 같으면 저장한다. 없던 주일도(본 것 = 빈 목록) 저장한다
    expect(await saveRejoice(admin, ADMIN.uid, SUNDAY, mine, songs)).toEqual(mine)
    expect(await saveRejoice(admin, ADMIN.uid, '2027-01-17', mine, [])).toEqual(mine)
    expect(await getRejoice(admin, SUNDAY)).toEqual(mine)
    expect(await saveRejoice(admin, ADMIN.uid, SUNDAY, [], mine)).toEqual([])
    expect((await getDoc(doc(admin, PATH))).exists()).toBe(false)
  })

  test('손으로 고쳐 모양이 어긋난 문서도 화면을 막지 않는다: 읽을 수 있는 곡만 돌려준다', async () => {
    await seed(env(), async (db) => {
      await setDoc(doc(db, 'rejoice/2027-01-03'), { date: '2027-01-03', songs: [{ title: '나쁜 주소', videoId: 'javascript:alert(1)' }, songs[0]] })
      await setDoc(doc(db, 'rejoice/2026-12-27'), { date: '2026-12-27', songs: 'x' })
    })
    const anon = asAnon(env())
    expect(await getRejoice(anon, '2027-01-03')).toEqual([songs[0]])
    expect((await listRejoice(anon, { upTo: SUNDAY })).map((w) => w.date)).toEqual([SUNDAY, '2027-01-03'])
  })
})
