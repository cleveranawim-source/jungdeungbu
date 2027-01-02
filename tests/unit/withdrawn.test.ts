// 게시를 내린 주보의 옛 사본을 이 기기가 다시 먼저 보여 주지 않게 하는 표시(날짜만 적는다).
import { expect, test } from 'vitest';
import type { KeyValueStorage } from '../../src/lib/deviceData';
import { isWithdrawn, noteBulletinAnswer, WITHDRAWN_BULLETIN_KEY } from '../../src/lib/withdrawn';

function fakeStorage(): KeyValueStorage {
  const map = new Map<string, string>();
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => { map.set(k, v); }, removeItem: (k) => { map.delete(k); } };
}

test('서버가 그 날의 게시된 주보가 없다고 답하면 그 날짜를 적고, 다시 게시되면 지운다', () => {
  const st = fakeStorage();
  expect(isWithdrawn('2027-01-03', st)).toBe(false);
  noteBulletinAnswer('2027-01-03', false, st);
  expect(isWithdrawn('2027-01-03', st)).toBe(true);
  // 적는 것은 날짜 하나뿐
  expect(st.getItem(WITHDRAWN_BULLETIN_KEY)).toBe('2027-01-03');
  noteBulletinAnswer('2027-01-03', true, st);
  expect(isWithdrawn('2027-01-03', st)).toBe(false);
  expect(st.getItem(WITHDRAWN_BULLETIN_KEY)).toBeNull();
});

test('다른 날짜의 답은 이 날짜의 표시를 지우지 않고, 새 주의 답이 오면 그 날짜로 바뀐다', () => {
  const st = fakeStorage();
  noteBulletinAnswer('2027-01-03', false, st);
  noteBulletinAnswer('2027-01-10', true, st);
  expect(isWithdrawn('2027-01-03', st)).toBe(true);
  noteBulletinAnswer('2027-01-10', false, st);
  expect(isWithdrawn('2027-01-03', st)).toBe(false);
  expect(isWithdrawn('2027-01-10', st)).toBe(true);
});

test('저장소가 없거나 막혀 있어도 던지지 않는다', () => {
  expect(isWithdrawn('2027-01-03', null)).toBe(false);
  expect(() => noteBulletinAnswer('2027-01-03', false, null)).not.toThrow();
  const blocked: KeyValueStorage = {
    getItem: () => { throw new Error('blocked'); },
    setItem: () => { throw new Error('blocked'); },
    removeItem: () => { throw new Error('blocked'); },
  };
  expect(isWithdrawn('2027-01-03', blocked)).toBe(false);
  expect(() => noteBulletinAnswer('2027-01-03', false, blocked)).not.toThrow();
  expect(() => noteBulletinAnswer('2027-01-03', true, blocked)).not.toThrow();
});
