// 예배 화면이 띄우는 이름(docs/intent/worship-screen.md): 예배실 화면은 방 전체가 본다.
// 생일·새 친구 이름은 게시된 주보의 것만 낸다 — 게시 전 초안과 게시를 내린 주보의 이름은 띄우지 않는다.
import { expect, test } from 'vitest'
import { publishBulletin, saveBulletinDraft, unpublishBulletin } from '../../src/data/bulletinDrafts'
import { loadOrderSource } from '../../src/data/show'
import { EMPTY_BULLETIN_EXTRAS, type BulletinContent, type BulletinMembers } from '../../src/types'
import { ADMIN, asUser, useRulesEnv } from '../rules/setup'

const env = useRulesEnv()
const DATE = '2027-01-03'
const admin = () => asUser(env(), ADMIN)

const content = (sermonTitle: string): BulletinContent => ({
  date: DATE,
  order: [
    { type: '기도', title: '대표기도', detail: '김집사' },
    { type: '성경봉독', title: '', detail: '' },
    { type: '설교', title: '', detail: '목사' },
    { type: '', title: '', detail: '' },
  ],
  hymns: [],
  scripture: '시편 23:1',
  sermonTitle,
  ...EMPTY_BULLETIN_EXTRAS,
})
const members = (friend: string): BulletinMembers => ({ newFriends: [friend], birthdays: [{ name: '가람', date: '01-05' }] })

test('주보가 없으면 기본 순서, 이름은 없다', async () => {
  const source = await loadOrderSource(admin(), DATE)
  expect(source).toMatchObject({ status: 'none', birthdays: [], newFriends: [], heldNames: 0, sermon: { title: '', scripture: '' } })
  expect(source.order.length).toBeGreaterThan(0)
})

test('게시 전 초안: 순서는 따르지만 이름은 내지 않고 몇 명인지만 알린다', async () => {
  await saveBulletinDraft(admin(), ADMIN.uid, content('초안'), members('새봄'))
  const source = await loadOrderSource(admin(), DATE)
  expect(source).toMatchObject({ status: 'draft', birthdays: [], newFriends: [], heldNames: 2 })
  expect(source.order[0].type).toBe('기도')
  // 표지의 딱지에 나오는 그날 설교 제목과 본문
  expect(source.sermon).toEqual({ title: '초안', scripture: '시편 23:1' })
})

test('게시한 주보: 게시된 이름이 나온다. 고치는 중인 초안의 이름은 나오지 않는다', async () => {
  await publishBulletin(admin(), ADMIN.uid, content('게시'), members('새봄'))
  expect(await loadOrderSource(admin(), DATE)).toMatchObject({
    status: 'published', newFriends: ['새봄'], birthdays: [{ name: '가람', date: '01-05' }], heldNames: 0,
  })
  await saveBulletinDraft(admin(), ADMIN.uid, content('고치는 중'), members('아직'))
  expect(await loadOrderSource(admin(), DATE)).toMatchObject({
    status: 'published', newFriends: ['새봄'], heldNames: 0, sermon: { title: '게시', scripture: '시편 23:1' },
  })
})

test('게시를 내린 주보: 이름을 다시 띄우지 않는다', async () => {
  await publishBulletin(admin(), ADMIN.uid, content('게시'), members('새봄'))
  await unpublishBulletin(admin(), ADMIN.uid, DATE)
  expect(await loadOrderSource(admin(), DATE)).toMatchObject({ status: 'draft', birthdays: [], newFriends: [], heldNames: 2 })
})

test('주보와 같은 순서 줄: 비어 있는 성경봉독·설교 줄은 본문과 설교 제목으로 채우고, 완전히 빈 줄은 뺀다', async () => {
  await publishBulletin(admin(), ADMIN.uid, content('지어낸 설교 제목'), members('새봄'))
  const { order } = await loadOrderSource(admin(), DATE)
  expect(order.map((row) => [row.type, row.title])).toEqual([['기도', '대표기도'], ['성경봉독', '시편 23:1'], ['설교', '지어낸 설교 제목']])
})
