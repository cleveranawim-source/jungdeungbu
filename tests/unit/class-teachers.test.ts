import { expect, test } from 'vitest';
import { classStaff, teacherNames } from '../../src/lib/classTeachers';

test('이름은 가운뎃점·쉼표·빗금·줄바꿈으로 나누고 적은 순서와 호칭은 유지한다', () => {
  expect(teacherNames('  윤새봄 선생님 · 고 하늘, / 박가을\r\n 이다온 / ')).toEqual([
    '윤새봄 선생님', '고 하늘', '박가을', '이다온',
  ]);
  expect(classStaff({ homeroom: '주별, 고하늘', assistant: '안봄 · 차바다' })).toEqual({
    homeroom: ['주별', '고하늘'], assistant: ['안봄', '차바다'],
  });
  expect(classStaff({})).toEqual({ homeroom: [], assistant: [] });
});
