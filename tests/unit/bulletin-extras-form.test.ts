import { expect, test } from 'vitest';
import { attToForm, extrasFromSaved, isRosterForm, readExtras } from '../../src/admin/bulletinExtrasForm';

const summary = {
  sunday: '2026-11-08',
  classes: [{ name: '1-1', present: 2, total: 3 }, { name: '1-2', present: 1, total: 1 }],
  students: { present: 3, total: 4 },
  teachers: null,
};

test('readExtras: 저장할 출석의 반 줄은 이름·인원뿐이다(반 ID 없음)', () => {
  const form = attToForm(summary);
  // sessionStorage 에 남은 옛 임시본처럼 반 ID가 붙어 와도 저장값에는 실리지 않는다
  const old = { ...form, classes: form.classes.map((c) => ({ ...c, classId: 'classA' })) };
  const r = readExtras({ att: old, newFriends: '', birthdays: '' });
  expect(r.errors).toBeNull();
  expect(r.attendance?.classes).toEqual([{ name: '1-1', present: 2, total: 3 }, { name: '1-2', present: 1, total: 1 }]);
  expect(JSON.stringify(r.attendance)).not.toContain('classA');
  expect(JSON.stringify(r.compare)).not.toContain('classA');
});

test('readExtras: 반 줄이 하나도 없으면 출석을 싣지 않는다(학생 0/0 금지)', () => {
  const r = readExtras({
    att: { sunday: '2026-11-08', classes: [], teachersPresent: '3', teachersTotal: '4' }, newFriends: '', birthdays: '',
  });
  expect(r.errors).toBeNull();
  expect(r.attendance).toBeNull();
});

test('readExtras: 틀린 반 칸은 그 줄의 폼 key 로 알려 준다', () => {
  const form = attToForm(summary);
  form.classes[1] = { ...form.classes[1], present: '9' };
  const r = readExtras({ att: form, newFriends: '', birthdays: '' });
  expect(r.errors?.classes).toEqual([form.classes[1].k]);
});

test('extrasFromSaved → readExtras 가 저장값을 그대로 돌려준다', () => {
  const r = readExtras(extrasFromSaved({ ...summary, teachers: { present: 13, total: 15 } }, { newFriends: ['새봄'], birthdays: [] }));
  expect(r.attendance).toEqual({ ...summary, teachers: { present: 13, total: 15 } });
  expect(r.members).toEqual({ newFriends: ['새봄'], birthdays: [], roster: null });
});

const roster = {
  sunday: '2026-11-08',
  classes: [{ name: '1-1', teachers: ['한담임'], students: [{ name: '김하늘', present: true }, { name: '이바다', present: false }] }],
};

test('반별 명단은 출석과 함께 저장값으로 오가고, 손댄 것으로 비교된다', () => {
  const form = extrasFromSaved(summary, { newFriends: [], birthdays: [], roster });
  expect(readExtras(form).members.roster).toEqual(roster);
  // 명단이 달라지면 저장 안 한 내용으로 잡힌다(불러오기로 명단만 바뀐 경우)
  expect(JSON.stringify(readExtras(form).compare)).not.toBe(JSON.stringify(readExtras({ ...form, roster: null }).compare));
});

test('출석을 싣지 않으면 명단도 싣지 않는다', () => {
  expect(extrasFromSaved(null, { newFriends: [], birthdays: [], roster }).roster).toBeNull();
  const form = extrasFromSaved(summary, { newFriends: [], birthdays: [], roster });
  expect(readExtras({ ...form, att: null }).members.roster).toBeNull();
});

test('명단 칸이 없는 옛 복구본도 읽는다', () => {
  const { roster: _gone, ...old } = extrasFromSaved(summary, null);
  expect(readExtras(old).members.roster).toBeNull();
  expect(isRosterForm(undefined)).toBe(true);
  expect(isRosterForm(null)).toBe(true);
  expect(isRosterForm(roster)).toBe(true);
  expect(isRosterForm({ sunday: '2026-11-08' })).toBe(false);
  expect(isRosterForm({ sunday: '2026-11-08', classes: [{ name: '1-1' }] })).toBe(false);
});
