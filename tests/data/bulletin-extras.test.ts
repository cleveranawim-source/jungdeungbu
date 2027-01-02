import { doc, getDoc, setDoc, Timestamp } from 'firebase/firestore'
import { expect, test } from 'vitest'
import { attToForm, readExtras } from '../../src/admin/bulletinExtrasForm'
import { loadBulletinExtras } from '../../src/data/bulletinExtras'
import { listStaffBirthdaysIfAllowed } from '../../src/data/staffBirthdays'
import { saveBulletin } from '../../src/data/content'
import { EMPTY_BULLETIN_EXTRAS } from '../../src/types'
import { ADMIN, asUser, OUTSIDER, seed, STUDENT_A, STUDENT_B, TOKEN_A, TOKEN_B, useRulesEnv, type TestDb } from '../rules/setup'

const env = useRulesEnv()

const DATE = '2026-11-15'
const NEW = 'Tok3n_N-newFriend00001'
const OLDNEW = 'Tok3n_O-oldNewFriend001'
const DEAD = 'Tok3n_D-deadToken000001'
const AT = Timestamp.fromDate(new Date('2026-11-01T02:00:00Z'))

const mark = (db: TestDb, token: string, date: string, present: boolean) =>
  setDoc(doc(db, `students/${token}/attendance/${date}`), { date, present, by: 'tA', at: AT })

async function prepare(opts: { sunday08?: boolean; sunday01?: boolean; sunday15?: boolean } = {}) {
  const { sunday08 = true, sunday01 = true, sunday15 = false } = opts
  await seed(env(), async (db) => {
    await setDoc(doc(db, `students/${NEW}`), { ...STUDENT_A, name: '새봄', birthday: '11-20', newcomer: true })
    await setDoc(doc(db, `students/${OLDNEW}`), { ...STUDENT_B, name: '다온', birthday: null, newcomer: true })
    await setDoc(doc(db, `students/${DEAD}`), { ...STUDENT_A, name: '지난링크', active: false })
    if (sunday01) {
      await mark(db, TOKEN_A, '2026-11-01', true)
      await mark(db, OLDNEW, '2026-11-01', true)
    }
    if (sunday08) {
      await mark(db, TOKEN_A, '2026-11-08', true)
      await mark(db, TOKEN_B, '2026-11-08', false)
      await mark(db, NEW, '2026-11-08', true)
      await mark(db, OLDNEW, '2026-11-08', true)
      await mark(db, DEAD, '2026-11-08', true)
    }
    if (sunday15) await mark(db, TOKEN_A, DATE, true)
  })
}

test('가장 최근 출석 주일로 반별 인원·새 친구·이번 달 생일을 채운다', async () => {
  await prepare()
  const r = await loadBulletinExtras(asUser(env(), ADMIN), DATE)
  expect(r.attendance).toEqual({
    sunday: '2026-11-08',
    classes: [
      { name: '1학년 1반', present: 2, total: 2 },
      { name: '1학년 2반', present: 1, total: 2 },
    ],
    students: { present: 3, total: 4 },
    teachers: null,
  })
  expect(r.members.newFriends).toEqual(['새봄'])
  expect(r.members.birthdays).toEqual([{ name: '새봄', date: '11-20' }])
})

test('바로 앞 주일에 기록이 없으면 그 앞 주일을 쓴다', async () => {
  await prepare({ sunday08: false })
  const r = await loadBulletinExtras(asUser(env(), ADMIN), DATE)
  expect(r.attendance?.sunday).toBe('2026-11-01')
})

test('8주 안에 출석 기록이 없으면 출석은 null, 새 친구는 빈 목록, 생일은 그대로', async () => {
  await prepare({ sunday08: false, sunday01: false })
  const r = await loadBulletinExtras(asUser(env(), ADMIN), DATE)
  expect(r.attendance).toBeNull()
  expect(r.members.newFriends).toEqual([])
  expect(r.members.birthdays).toEqual([{ name: '새봄', date: '11-20' }])
})

test('주보 날짜 당일·이후의 출석은 세지 않는다', async () => {
  await prepare({ sunday08: false, sunday01: false, sunday15: true })
  const r = await loadBulletinExtras(asUser(env(), ADMIN), DATE)
  expect(r.attendance).toBeNull()
})

test('죽은 토큰의 출석만 있는 주일은 기록 없음으로 본다', async () => {
  await seed(env(), async (db) => {
    await setDoc(doc(db, `students/${DEAD}`), { ...STUDENT_A, name: '지난링크', active: false })
    await mark(db, DEAD, '2026-11-08', true)
  })
  const r = await loadBulletinExtras(asUser(env(), ADMIN), DATE)
  expect(r.attendance).toBeNull()
})

test('불러오기 → 에디터 폼 → 저장한 공개 주보 문서에 반 문서 ID가 하나도 없다', async () => {
  // 반 ID는 그 반 기도 제목(classes/{id}/prayers)을 여는 열쇠라 누구나 읽는 주보에 실리면 안 된다.
  await prepare()
  const admin = asUser(env(), ADMIN)
  const r = await loadBulletinExtras(admin, DATE)
  expect(r.attendance).not.toBeNull()
  const read = readExtras({ att: attToForm(r.attendance!), newFriends: '', birthdays: '' })
  expect(read.errors).toBeNull()
  await saveBulletin(admin, ADMIN.uid, {
    date: DATE, order: [], hymns: [], scripture: '', sermonTitle: '', published: true,
    ...EMPTY_BULLETIN_EXTRAS, attendance: read.attendance,
  }, read.members)

  let raw = ''
  await env().withSecurityRulesDisabled(async (ctx) => {
    raw = JSON.stringify((await getDoc(doc(ctx.firestore() as unknown as TestDb, `bulletins/${DATE}`))).data())
  })
  expect(raw).toContain('1학년 1반') // 반 이름은 실린다
  for (const id of ['classA', 'classB']) expect(raw).not.toContain(id)
  expect(raw).not.toContain('classId')
})

test('선생님 생일도 함께 불러온다: 호칭을 붙이고, 음력은 그 해 양력 날짜로, 학생과 날짜순으로 섞는다', async () => {
  await prepare()
  await seed(env(), async (db) => {
    await setDoc(doc(db, 'staffBirthdays/s1'), { name: '한가람', birthday: '11-03', lunar: false })
    await setDoc(doc(db, 'staffBirthdays/s2'), { name: '도담', birthday: '11-20', lunar: false, title: '목사님' })
    // 음력 10월 20일은 2026년에 양력 11월 28일, 음력 11월 3일은 12월 11일
    await setDoc(doc(db, 'staffBirthdays/s3'), { name: '윤슬', birthday: '10-20', lunar: true })
    await setDoc(doc(db, 'staffBirthdays/s4'), { name: '마루', birthday: '11-03', lunar: true })
    await setDoc(doc(db, 'staffBirthdays/s5'), { name: '보미', birthday: '04-09', lunar: false })
  })
  const r = await loadBulletinExtras(asUser(env(), ADMIN), DATE)
  expect(r.members.birthdays).toEqual([
    { name: '한가람 선생님', date: '11-03' },
    { name: '도담 목사님', date: '11-20' },
    { name: '새봄', date: '11-20' },
    { name: '윤슬 선생님', date: '11-28' },
  ])
})

test('출석 기록이 없어도 선생님 생일은 불러온다', async () => {
  await seed(env(), async (db) => {
    await setDoc(doc(db, 'staffBirthdays/s1'), { name: '한가람', birthday: '11-03', lunar: false })
  })
  const r = await loadBulletinExtras(asUser(env(), ADMIN), DATE)
  expect(r.attendance).toBeNull()
  expect(r.members.birthdays).toEqual([{ name: '한가람 선생님', date: '11-03' }])
})

test('선생님 생일을 읽을 권한이 없으면 빈 목록으로 본다(규칙 배포 전에도 불러오기·인쇄가 멈추지 않게)', async () => {
  await seed(env(), async (db) => {
    await setDoc(doc(db, 'staffBirthdays/s1'), { name: '한가람', birthday: '11-02', lunar: false })
  })
  expect(await listStaffBirthdaysIfAllowed(asUser(env(), OUTSIDER))).toEqual([])
  expect((await listStaffBirthdaysIfAllowed(asUser(env(), ADMIN))).map((b) => b.name)).toEqual(['한가람'])
})
