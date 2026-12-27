import { expect, test } from 'vitest';
import { clearDeviceData, clearLegacyStudentLink, LEGACY_STUDENT_TOKEN_KEY, type KeyValueStorage } from '../../src/lib/deviceData';

function fakeStorage(): KeyValueStorage {
  const map = new Map<string, string>();
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => { map.set(k, v); }, removeItem: (k) => { map.delete(k); } };
}

test('예전 앱이 남긴 학생 링크를 지운다. 저장소가 막혀 있어도 던지지 않는다', () => {
  const st = fakeStorage();
  st.setItem(LEGACY_STUDENT_TOKEN_KEY, 'abcdefghijklmnopqrstuv');
  clearLegacyStudentLink(st);
  expect(st.getItem(LEGACY_STUDENT_TOKEN_KEY)).toBeNull();
  expect(() => clearLegacyStudentLink(null)).not.toThrow();
  expect(() => clearLegacyStudentLink({ getItem: () => null, setItem: () => {}, removeItem: () => { throw new Error('blocked'); } })).not.toThrow();
});

test('로그아웃 정리: 예전 학생 링크를 지우고 Firestore 캐시 지우기를 부른다', async () => {
  const st = fakeStorage();
  st.setItem(LEGACY_STUDENT_TOKEN_KEY, 'abcdefghijklmnopqrstuv');
  let cleared = 0;
  await clearDeviceData(async () => { cleared++; }, st);
  expect(st.getItem(LEGACY_STUDENT_TOKEN_KEY)).toBeNull();
  expect(cleared).toBe(1);
});

test('Firestore 캐시를 못 지워도 던지지 않고, 학생 링크는 지워져 있다', async () => {
  const st = fakeStorage();
  st.setItem(LEGACY_STUDENT_TOKEN_KEY, 'abcdefghijklmnopqrstuv');
  await expect(clearDeviceData(async () => { throw new Error('failed-precondition'); }, st)).resolves.toBeUndefined();
  expect(st.getItem(LEGACY_STUDENT_TOKEN_KEY)).toBeNull();
});

function fakeSession(entries: Record<string, string>): Pick<Storage, 'key' | 'removeItem'> & { readonly length: number; keys(): string[] } {
  const map = new Map(Object.entries(entries));
  return {
    get length() { return map.size; },
    key: (i) => [...map.keys()][i] ?? null,
    removeItem: (k) => { map.delete(k); },
    keys: () => [...map.keys()],
  };
}

test('로그아웃 정리: 편집 임시본(jdb:draft:*)을 sessionStorage 에서 지우고 다른 키는 둔다', async () => {
  // 주보 임시본에는 새 친구 이름·생일이 들어 있다
  const session = fakeSession({
    'jdb:draft:bulletin:2026-11-15': '{"newFriends":"새봄"}',
    'jdb:draft:sermon:2026-11-15': '{}',
    'other:key': 'keep',
  });
  await clearDeviceData(async () => {}, fakeStorage(), session);
  expect(session.keys()).toEqual(['other:key']);
});
