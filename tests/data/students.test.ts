import { doc, getDoc, setDoc } from 'firebase/firestore'
import { expect, test } from 'vitest'
import {
  bulkCreateStudents,
  createStudent,
  deactivateStudent,
  getStudent,
  listStudents,
  updateStudent,
} from '../../src/data/students'
import { isToken } from '../../src/lib/token'
import { ADMIN, asAnon, asUser, seed, STUDENT_A, TEACHER_A, TOKEN_A, TOKEN_B, useRulesEnv } from '../rules/setup'

const env = useRulesEnv()

const TOKEN_INACTIVE = 'Tok3n_I-inactiveStud01'
const denied = { code: 'permission-denied' }

test('createStudent는 22자 문서 ID를 돌려주고 관리자의 getStudent로 읽힌다', async () => {
  const token = await createStudent(asUser(env(), ADMIN), { name: '박새벽', classId: 'classA', birthday: '07-01' })
  expect(token).toHaveLength(22)
  expect(isToken(token)).toBe(true)
  expect(await getStudent(asUser(env(), ADMIN), token)).toEqual({
    name: '박새벽',
    classId: 'classA',
    birthday: '07-01',
    active: true,
    streak: 0,
    lastPresent: null,
  })
})

test('관리자가 아니면 createStudent 불가', async () => {
  await expect(
    createStudent(asUser(env(), TEACHER_A), { name: '박새벽', classId: 'classA', birthday: null }),
  ).rejects.toMatchObject({ code: 'permission-denied' })
})

test('getStudent: 관리자에게 없는 문서는 null, 명단에서 뺀 학생은 그대로', async () => {
  await seed(env(), (db) => setDoc(doc(db, `students/${TOKEN_INACTIVE}`), { ...STUDENT_A, active: false }))
  const admin = asUser(env(), ADMIN)
  expect(await getStudent(admin, 'Tok3n_X-doesNotExist01')).toBeNull()
  expect(await getStudent(admin, TOKEN_INACTIVE)).toMatchObject({ active: false })
})

test('getStudent: 예전 개인 링크의 토큰을 알아도 관리자가 아니면 읽지 못한다', async () => {
  await expect(getStudent(asAnon(env()), TOKEN_A)).rejects.toMatchObject(denied)
  await expect(getStudent(asUser(env(), TEACHER_A), TOKEN_A)).rejects.toMatchObject(denied)
})

test('bulkCreateStudents 3명', async () => {
  const rows = [
    { name: '가', classId: 'classA', birthday: '01-02' },
    { name: '나', classId: 'classA', birthday: null },
    { name: '다', classId: 'classB', birthday: '12-31' },
  ]
  const tokens = await bulkCreateStudents(asUser(env(), ADMIN), rows)
  expect(tokens).toHaveLength(3)
  expect(new Set(tokens).size).toBe(3)
  expect(tokens.every(isToken)).toBe(true)
  const admin = asUser(env(), ADMIN)
  for (const [i, t] of tokens.entries()) {
    expect(await getStudent(admin, t)).toEqual({ ...rows[i], active: true, streak: 0, lastPresent: null })
  }
  expect(await listStudents(asUser(env(), ADMIN))).toHaveLength(5)
})

test('listStudents는 활성 학생만, 반으로 거른다', async () => {
  const admin = asUser(env(), ADMIN)
  await deactivateStudent(admin, TOKEN_B)
  expect((await listStudents(admin)).map((s) => s.id)).toEqual([TOKEN_A])
  expect(await listStudents(admin, 'classB')).toEqual([])
  const [a] = await listStudents(admin, 'classA')
  expect(a).toEqual({ id: TOKEN_A, ...STUDENT_A })
})

test('관리자가 아니면 listStudents 불가', async () => {
  await expect(listStudents(asAnon(env()))).rejects.toMatchObject(denied)
  await expect(listStudents(asUser(env(), TEACHER_A), 'classA')).rejects.toMatchObject(denied)
})

test('updateStudent로 반 이동', async () => {
  const admin = asUser(env(), ADMIN)
  await updateStudent(admin, TOKEN_A, { classId: 'classB', birthday: null })
  expect(await getStudent(admin, TOKEN_A)).toMatchObject({ classId: 'classB', birthday: null, name: STUDENT_A.name })
  await expect(updateStudent(asUser(env(), TEACHER_A), TOKEN_B, { name: '바꿈' })).rejects.toMatchObject({
    code: 'permission-denied',
  })
})

test('새 친구 표시는 켰을 때만 저장된다', async () => {
  const admin = asUser(env(), ADMIN)
  const t1 = await createStudent(admin, { name: '새봄', classId: 'classA', birthday: null, newcomer: true })
  expect((await getDoc(doc(admin, `students/${t1}`))).data()?.newcomer).toBe(true)
  const t2 = await createStudent(admin, { name: '다온', classId: 'classA', birthday: null })
  expect((await getDoc(doc(admin, `students/${t2}`))).data()).not.toHaveProperty('newcomer')
})
