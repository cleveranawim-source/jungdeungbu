import { expect, test } from 'vitest';
import { qrDrawing } from '../../src/lib/qr';
import { cardPages } from '../../src/print/qrCardsLayout';

test('hello의 QR은 21칸에 사방 네 칸씩 여백을 두고 214개 칸을 그린다', () => {
  const { size, path } = qrDrawing('hello');
  expect(size).toBe(29);
  const cells = [...path.matchAll(/M(\d+),(\d+)h1v1h-1z/g)];
  expect(cells).toHaveLength(214);
  expect(cells.map(([d]) => d).join('')).toBe(path);
  for (const axis of [1, 2]) {
    const values = cells.map((cell) => Number(cell[axis]));
    expect(Math.min(...values)).toBe(4);
    expect(Math.max(...values)).toBe(size - 5);
  }
});

const classes = [{ id: 'a', name: '나반', order: 2, grade: 2 }, { id: 'b', name: '가반', order: 1, grade: 1 }];
const students = Array.from({ length: 18 }, (_, i) => ({
  id: String(i), name: '하늘' + (9 - i % 9), classId: i < 9 ? 'a' : 'b',
  active: i !== 8, birthday: null, streak: 0, lastPresent: null,
}));

test('반 순서와 이름 순으로 활성 학생만 여덟 장씩 묶는다', () => {
  const pages = cardPages(classes, students, false);
  expect(pages.map((p) => p.length)).toEqual([8, 8, 1]);
  expect(pages[0][0]).toEqual({ id: '17', name: '하늘1', className: '가반' });
  expect(pages[1][1]).toEqual({ id: '7', name: '하늘2', className: '나반' });
});

test('반마다 새 쪽을 시작하고 반 하나만 고를 수도 있다', () => {
  expect(cardPages(classes, students, true).map((p) => p.length)).toEqual([8, 1, 8]);
  expect(cardPages(classes, students, true, 'a').map((p) => p.length)).toEqual([8]);
  expect(cardPages(classes, [], false)).toEqual([]);
});
