import { expect, test, vi } from 'vitest';
import { birthdayCalendar, community, lineStarts, offeringNames, servantsTables, servantWidths } from '../../src/print/layout';

test('일요일부터 5주·6주를 만들고 같은 날 세 명과 달의 빈칸을 보존한다', () => {
  const names = ['고하늘', '도나비', '안다솜'].map((name) => ({ name, day: 9, grade: '1-2' }));
  const jan = birthdayCalendar('2027-01-03', names);
  expect(jan.weeks).toBe(6);
  expect(jan.cells).toHaveLength(42);
  expect(jan.cells[4]).toBeNull();
  expect(jan.cells[5]?.day).toBe(1);
  expect(jan.cells[13]?.names).toEqual(names);
  expect(jan.cells[35]?.day).toBe(31);
  expect(jan.cells[36]).toBeNull();
  expect(birthdayCalendar('2027-03-07', []).cells).toHaveLength(35);
  expect(birthdayCalendar('2028-02-06', []).cells.filter(Boolean).at(-1)?.day).toBe(29);
});

test('반 순서·활성·출석·교사와 대기 초대만 반영하고 식별자를 버린다', () => {
  const classId = 'secretClass';
  const common = { active: true, classId, birthday: '01-09', streak: 0, lastPresent: null };
  const staff = { role: 'teacher' as const, classIds: [classId] };
  const result = community(
    '2027-01-03',
    [{ id: classId, name: '1-2', grade: 1, order: 2 }, { id: 'secretOther', name: '1-1', grade: 1, order: 1 }],
    [
      { ...common, id: 'secretToken1', name: '도나비' },
      { ...common, id: 'secretToken2', name: '고하늘', birthday: '02-15' },
      { ...common, id: 'secretToken3', name: '안다솜', active: false },
    ],
    [{ ...staff, email: 'Teacher@example.com', name: '윤솔' }],
    [{ ...staff, id: 'teacher@example.com', name: '지난 이름' }, { ...staff, id: 'new@example.com', name: '강별' }],
    new Map([['secretToken1', true], ['secretToken2', false]]),
  );
  expect(result.roster).toEqual([
    { name: '1-1', teachers: [], students: [] },
    { name: '1-2', teachers: ['강별', '윤솔'], students: [{ name: '도나비', present: true }, { name: '고하늘', present: false }] },
  ]);
  expect(result.calendar.cells[13]?.names).toEqual([{ day: 9, name: '도나비', grade: '1-2' }]);
  expect(JSON.stringify(result)).not.toMatch(/secret|example\.com/);
});

test('섬기는 분들은 1~12명을 가로로 3칸씩 채우고 팀은 왼쪽 단부터 나눈다', () => {
  for (let count = 1; count <= 12; count++) {
    const people = Array.from({ length: count }, () => ({ role: '담당', names: '고하늘 선생님' }));
    const { rows, columns } = servantsTables(people);
    expect(rows).toHaveLength(Math.ceil(count / 3));
    expect(rows.every((row) => !row.wide)).toBe(true);
    expect(rows.flatMap((row) => row.cells)).toHaveLength(count);
    expect(columns).toEqual([]);
  }
  const { rows, columns } = servantsTables(['·', ',', '/', ' · ', ' / '].map((sep, i) => ({
    role: String(i), names: '가나비' + sep + '도하늘',
  })));
  expect(rows).toEqual([]);
  expect(columns.map((c) => c.role)).toEqual(['0', '3', '1', '4', '2']);
  for (const entry of columns) expect(entry.names).toEqual(['가나비', '도하늘']);
});

test('위 표에 여러 분을 적은 줄은 적은 자리에서 한 줄 전체를 쓰고 앞뒤 줄은 다시 세 칸씩 채운다', () => {
  const one = (role: string) => ({ role, names: '고하늘 선생님', group: 'people' as const });
  const { rows, columns } = servantsTables([
    one('담당'), one('부장'), one('부감'), one('총무'),
    { role: '찬양팀', names: '도나비 선생님 · 가나비, 안다솜', group: 'people' },
    one('서기'), one('회계'),
  ]);
  expect(rows.map((row) => [row.wide, row.cells.map((c) => c.role).join()])).toEqual([
    [false, '담당,부장,부감'], [false, '총무'], [true, '찬양팀'], [false, '서기,회계'],
  ]);
  expect(rows[2].cells[0].names).toEqual(['도나비 선생님', '가나비', '안다솜']);
  expect(columns).toEqual([]);
});

test('예물 이름은 쉼표와 줄바꿈으로 나눈다. 띄어쓰기와 동명이인은 그대로 둔다', () => {
  expect(offeringNames(' , 고하늘,\r\n 도나비 선생님 \n고하늘,,')).toEqual(['고하늘', '도나비 선생님', '고하늘']);
  expect(offeringNames(' , \n')).toEqual([]);
  // 금액은 인쇄물에도 싣지 않는다: 숫자가 든 이름은 뺀다
  expect(offeringNames('고하늘, 무명 50000원\n도나비 ５만')).toEqual(['고하늘']);
});

test('직책과 이름은 세 칸의 폭을 넘지 않으며 짧은 직책에 7.3mm를 배정한다', () => {
  const { role, block } = servantWidths(4.6, 15);
  expect(role).toBe(7.3);
  expect(block).toBeCloseTo(22.34);
  expect(servantWidths(30, 60).block * 3).toBeCloseTo(116.5);
});

test('가운뎃점까지 딱 맞는 줄을 채우고 새 줄에서 구분자를 빼며 긴 이름은 단독으로 둔다', () => {
  expect([...lineStarts([3, 4, 3, 3, 10, 2], 1, 8)]).toEqual([2, 4, 5]);
  expect([...lineStarts([4, 4, 4], 1, 8)]).toEqual([1, 2]);
  expect([...lineStarts([], 1, 8)]).toEqual([]);
});

test('인쇄 화면을 불러오는 것만으로는 앱 Firebase가 초기화되지 않는다', async () => {
  vi.doMock('../../src/lib/firebase', () => { throw new Error('인쇄 모듈의 앱 Firebase 직접 참조'); });
  try {
    expect((await import('../../src/print/PrintBulletin')).default).toBeTypeOf('function');
  } finally {
    vi.doUnmock('../../src/lib/firebase');
  }
});

test('인쇄 명단은 반에 적은 담임 다음 부담임을 싣고 두 칸 다 비어야 연결된 이름을 쓴다', () => {
  const staff = { role: 'teacher' as const, classIds: ['secretA', 'secretB', 'secretC'] };
  const result = community(
    '2027-01-03',
    [
      { id: 'secretA', name: '1-1', grade: 1, order: 1, homeroom: '윤새봄, 차바다', assistant: '남가을 · 고하늘' },
      { id: 'secretB', name: '1-2', grade: 1, order: 2, assistant: '임여름' },
      { id: 'secretC', name: '1-3', grade: 1, order: 3, homeroom: ' ', assistant: '' },
    ],
    [], [{ ...staff, email: 'sun@example.com', name: '정하루' }],
    [{ ...staff, id: 'moon@example.com', name: '도나래' }], new Map(),
  );
  expect(result.roster.map((row) => row.teachers)).toEqual([
    ['윤새봄', '차바다', '남가을', '고하늘'], ['임여름'], ['도나래', '정하루'],
  ]);
  expect(JSON.stringify(result)).not.toMatch(/secret|@example/);
});
