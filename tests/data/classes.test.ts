import { expect, test } from 'vitest'
import { createClass, getClass, listClasses, updateClass } from '../../src/data/classes'
import { isToken } from '../../src/lib/token'
import { ADMIN, asAnon, asUser, TEACHER_A, useRulesEnv } from '../rules/setup'

const env = useRulesEnv()

test('listClasses는 order 순', async () => {
  const admin = asUser(env(), ADMIN)
  const id = await createClass(admin, { name: '0반', grade: 1, order: 0 })
  expect(isToken(id)).toBe(true)
  expect((await listClasses(admin)).map((c) => c.id)).toEqual([id, 'classA', 'classB'])
  // 반 목록(담임 이름이 들어 있다)은 관리자만 읽는다
  await expect(listClasses(asUser(env(), TEACHER_A))).rejects.toMatchObject({ code: 'permission-denied' })
  await expect(listClasses(asAnon(env()))).rejects.toMatchObject({ code: 'permission-denied' })
})

test('updateClass·getClass', async () => {
  const admin = asUser(env(), ADMIN)
  await updateClass(admin, 'classA', { name: '1학년 사랑반' })
  expect(await getClass(admin, 'classA')).toEqual({ name: '1학년 사랑반', grade: 1, order: 1 })
  expect(await getClass(admin, 'Tok3n_X-doesNotExist01')).toBeNull()
  await expect(getClass(asAnon(env()), 'classA')).rejects.toMatchObject({ code: 'permission-denied' })
  await expect(updateClass(asUser(env(), TEACHER_A), 'classA', { order: 9 })).rejects.toMatchObject({
    code: 'permission-denied',
  })
})
