import { expect, test } from 'vitest';
import { rememberReading, storyRouteChanged, takeReadingPosition } from '../../src/app/storyOrigin';

const student = '#/s/testStudentToken_00004';
const date = '2026-12-20';
const other = '2026-12-27';

function visitSermon(destination: string) {
  const story = student + '/bulletin/read';
  const sermon = student + '/sermon/' + date;
  rememberReading(date, 'order', 124);
  storyRouteChanged(story, sermon);
  storyRouteChanged(sermon, student + '/bulletin/' + destination);
}

test('설교에서 같은 호로 돌아오면 장과 위치를 한 번만 꺼낼 수 있다', () => {
  visitSermon('read');
  expect(takeReadingPosition(date)).toEqual({ date, key: 'order', top: 124 });
  expect(takeReadingPosition(date)).toBeUndefined();
});

test('같은 읽기 주소에서 주일이 바뀌면 이전 호의 위치를 폐기한다', () => {
  visitSermon('read');
  expect(takeReadingPosition(other)).toBeUndefined();
  expect(takeReadingPosition(date)).toBeUndefined();
});

test('다른 날짜의 주보로 이동하면 복원 요청을 버린다', () => {
  visitSermon(other);
  expect(takeReadingPosition(date)).toBeUndefined();
});
