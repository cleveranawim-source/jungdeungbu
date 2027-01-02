// 관리에서 「학생 화면에서 보기」로 건너갔다가 돌아오는 길(docs/intent/view-as-student.md).
import { expect, test } from 'vitest';
import { ADMIN_SECTIONS } from '../../src/admin/sections';
import {
  adminReturnHref, forgetAdminPlace, isAdminDevice, markAdmin, rememberAdminPlace, STUDENT_TAB, studentHref, unmarkAdmin,
} from '../../src/admin/studentView';
import { parseHash } from '../../src/app/router';
import { ADMIN_MARK_KEY, ADMIN_PLACE_KEY, clearDeviceData, type KeyValueStorage } from '../../src/lib/deviceData';

function fakeStorage(): KeyValueStorage & { key(i: number): string | null; readonly length: number } {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => { map.set(k, v); },
    removeItem: (k) => { map.delete(k); },
    key: (i) => [...map.keys()][i] ?? null,
    get length() { return map.size; },
  };
}
const blocked: KeyValueStorage = {
  getItem: () => { throw new Error('blocked'); },
  setItem: () => { throw new Error('blocked'); },
  removeItem: () => { throw new Error('blocked'); },
};

test('학생 화면에 짝이 있는 관리 화면만 학생 탭으로 이어진다', () => {
  expect(STUDENT_TAB).toEqual({
    bulletin: 'bulletin',
    sermon: 'bulletin',
    announcements: 'news',
    info: 'guide',
    roster: 'class',
    classes: 'class',
    offerings: 'class',
    rejoice: 'rejoice',
  });
  expect(studentHref('bulletin')).toBe('#/');
  expect(studentHref('sermon')).toBe('#/');
  expect(studentHref('announcements')).toBe('#/news');
  expect(studentHref('info')).toBe('#/guide');
  expect(studentHref('roster')).toBe('#/class');
  expect(studentHref('classes')).toBe('#/class');
  expect(studentHref('offerings')).toBe('#/class');
  expect(studentHref('rejoice')).toBe('#/rejoice');
  // 짝이 없는 화면: 기도 제목 · 곡 보관함 · 출석 현황 · 예배 화면
  for (const key of ['prayers', 'songs', 'attendance', 'worship'] as const) expect(studentHref(key), key).toBeNull();
});

test('짝 맞춤은 있는 관리 화면만 가리키고, 열리는 주소는 누구나 보는 화면의 아래 탭이다', () => {
  const keys = new Set<string>(ADMIN_SECTIONS.map((x) => x.key));
  for (const key of Object.keys(STUDENT_TAB)) expect(keys.has(key), key).toBe(true);
  for (const x of ADMIN_SECTIONS) {
    const href = studentHref(x.key);
    if (href === null) continue;
    const route = parseHash(href);
    expect(route.kind, x.key).toBe('open');
    expect(route.sub, x.key).toBeUndefined();
  }
});

test('이 기기에서 관리자로 들어온 계정만 「관리로 돌아가기」를 본다', () => {
  const st = fakeStorage();
  expect(isAdminDevice('admin-uid', st)).toBe(false);
  markAdmin('admin-uid', st);
  expect(st.getItem(ADMIN_MARK_KEY)).toBe('admin-uid');
  expect(isAdminDevice('admin-uid', st)).toBe(true);
  // 관리자가 아닌 다른 계정으로 로그인한 사람, 로그인하지 않은 사람
  expect(isAdminDevice('someone-else', st)).toBe(false);
  expect(isAdminDevice(null, st)).toBe(false);
  expect(isAdminDevice('', st)).toBe(false);
  // 관리자가 아닌 계정으로 확인되거나 로그인한 사람이 없으면: 표시도 돌아갈 곳도 지운다
  const session = fakeStorage();
  rememberAdminPlace('rejoice', session);
  unmarkAdmin(st, session);
  expect(st.getItem(ADMIN_MARK_KEY)).toBeNull();
  expect(session.getItem(ADMIN_PLACE_KEY)).toBeNull();
  expect(isAdminDevice('admin-uid', st)).toBe(false);
});

test('돌아갈 곳은 마지막에 있던 관리 화면, 기억한 것이 없으면 관리 메뉴', () => {
  const session = fakeStorage();
  expect(adminReturnHref(session)).toBe('#/t/admin');
  rememberAdminPlace('rejoice', session);
  expect(session.getItem(ADMIN_PLACE_KEY)).toBe('rejoice');
  expect(adminReturnHref(session)).toBe('#/t/admin/rejoice');
  rememberAdminPlace('info', session);
  expect(adminReturnHref(session)).toBe('#/t/admin/info');
  // 관리 화면을 떠나 주보 · 출석 · 관리 메뉴로 가면 잊는다
  forgetAdminPlace(session);
  expect(session.getItem(ADMIN_PLACE_KEY)).toBeNull();
  expect(adminReturnHref(session)).toBe('#/t/admin');
});

test('기억한 값이 관리 화면 이름이 아니면 쓰지 않는다(주소로 그대로 쓰지 않는다)', () => {
  const session = fakeStorage();
  for (const bad of ['javascript:alert(1)', '#/t/admin/rejoice', '../x', 'nope', '']) {
    session.setItem(ADMIN_PLACE_KEY, bad);
    expect(adminReturnHref(session), bad).toBe('#/t/admin');
  }
});

test('저장소가 막혀 있어도(사파리 개인 정보 보호 등) 던지지 않는다', () => {
  expect(() => markAdmin('u', blocked)).not.toThrow();
  expect(() => unmarkAdmin(blocked, blocked)).not.toThrow();
  expect(() => forgetAdminPlace(blocked)).not.toThrow();
  expect(isAdminDevice('u', blocked)).toBe(false);
  expect(() => rememberAdminPlace('rejoice', blocked)).not.toThrow();
  expect(adminReturnHref(blocked)).toBe('#/t/admin');
  expect(() => markAdmin('u', null)).not.toThrow();
  expect(isAdminDevice('u', null)).toBe(false);
  expect(adminReturnHref(null)).toBe('#/t/admin');
});

test('로그아웃하면 관리자 표시와 돌아갈 곳도 이 기기에서 지운다', async () => {
  const st = fakeStorage();
  const session = fakeStorage();
  markAdmin('admin-uid', st);
  rememberAdminPlace('rejoice', session);
  await clearDeviceData(async () => {}, st, session);
  expect(st.getItem(ADMIN_MARK_KEY)).toBeNull();
  expect(session.getItem(ADMIN_PLACE_KEY)).toBeNull();
  expect(isAdminDevice('admin-uid', st)).toBe(false);
  expect(adminReturnHref(session)).toBe('#/t/admin');
});
