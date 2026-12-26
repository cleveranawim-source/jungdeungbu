import { expect, test } from 'vitest';
import { classesForName, classStaff, nameKey, teacherNames } from '../../src/lib/classTeachers';

test('이름은 가운뎃점·쉼표·빗금·줄바꿈으로 나누고 적은 순서와 호칭은 유지한다', () => {
  expect(teacherNames('  윤새봄 선생님 · 고 하늘, / 박가을\r\n 이다온 / ')).toEqual([
    '윤새봄 선생님', '고 하늘', '박가을', '이다온',
  ]);
  expect(classStaff({ homeroom: '주별, 고하늘', assistant: '안봄 · 차바다' })).toEqual({
    homeroom: ['주별', '고하늘'], assistant: ['안봄', '차바다'],
  });
  expect(classStaff({})).toEqual({ homeroom: [], assistant: [] });
});

test('모든 공백을 없애고 끝의 호칭 한 개만 뺀다', () => {
  for (const title of ['선생님', '쌤', '전도사님', '목사님', '부장님', '집사님', '권사님', '장로님', '간사님']) {
    expect(nameKey(' 윤\t새 봄 ' + title + ' ')).toBe('윤새봄');
  }
  expect(nameKey('윤새봄 선생님 쌤')).toBe('윤새봄선생님');
  expect(nameKey('고선생님별')).toBe('고선생님별');
  expect(nameKey('고하늘님')).toBe('고하늘님');
});

test('반 순서로 한 번씩만 연결하고 일치한 칸을 알려 준다', () => {
  const classes = [
    { id: 'b', name: '1-2', order: 2, homeroom: '김빛 · 고 하늘 선생님', assistant: '고하늘' },
    { id: 'a', name: '1-1', order: 1, assistant: '구바다, 고하늘' },
    { id: 'c', name: '1-3', order: 3, homeroom: '고하늘별 · 쌤' },
  ];
  expect(classesForName('고하 늘쌤', classes)).toEqual([
    { id: 'a', name: '1-1', part: '부담임' },
    { id: 'b', name: '1-2', part: '담임' },
  ]);
  expect(classesForName('선생님', classes)).toEqual([]);
  expect(classesForName('고하', classes)).toEqual([]);
  expect(classes[0].id).toBe('b');
});
