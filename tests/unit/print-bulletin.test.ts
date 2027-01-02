import { expect, test, vi } from 'vitest';
import { birthdayCalendar, community, guideRowHeight, lineStarts, servantRoleWidth, servantsTables, splitMark, spreadColumns } from '../../src/print/layout';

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

test('섬기는 분들도 학생임원 및 팀장도 적은 순서대로 가로로 3칸씩 채운다', () => {
  for (let count = 1; count <= 12; count++) {
    const people = Array.from({ length: count }, () => ({ role: '담당', names: '고하늘 선생님' }));
    const { rows, teams } = servantsTables(people);
    expect(rows).toHaveLength(Math.ceil(count / 3));
    expect(rows.every((row) => !row.wide)).toBe(true);
    expect(rows.flatMap((row) => row.cells)).toHaveLength(count);
    expect(teams).toEqual([]);
  }
  const { rows, teams } = servantsTables(['·', ',', '/', ' · ', ' / '].map((sep, i) => ({
    role: String(i), names: '가나비' + sep + '도하늘',
  })));
  expect(rows).toEqual([]);
  // 아래 표는 한 칸에 두 명까지: 위 표와 같은 세 칸 틀을 적은 순서대로 채운다
  expect(teams.map((row) => [row.wide, row.cells.map((c) => c.role).join()])).toEqual([[false, '0,1,2'], [false, '3,4']]);
  for (const entry of teams.flatMap((row) => row.cells)) expect(entry.names).toEqual(['가나비', '도하늘']);
});

test('아래 표에서 세 명이 넘는 팀은 그 자리에서 한 줄 전체를 쓴다', () => {
  const team = (role: string, names: string) => ({ role, names, group: 'teams' as const });
  const { teams } = servantsTables([
    team('회장', '가나비'), team('찬양팀', '도하늘 · 안다솜 · 고바다'), team('서기', '윤솔'), team('회계', '강별'),
  ]);
  expect(teams.map((row) => [row.wide, row.cells.map((c) => c.role).join()])).toEqual([
    [false, '회장'], [true, '찬양팀'], [false, '서기,회계'],
  ]);
});

test('칸은 내용 폭만큼만 쓰고, 다 놓을 수 없으면 같은 너비 세 칸으로 돌아간다', () => {
  // 직책 9mm + 사이 2.4mm + 이름 + 여유 0.3mm
  const columns = spreadColumns([18, 20, 19], 9)!;
  expect(columns.map((mm) => Number(mm.toFixed(1)))).toEqual([29.7, 31.7, 30.7]);
  // 남는 자리는 칸 사이로 간다: 세 칸과 최소 간격을 더해도 표 너비(116.5mm) 안이다
  expect(columns.reduce((a, b) => a + b, 0) + 2 * 2).toBeLessThanOrEqual(116.5);
  expect(spreadColumns([18, 20], 9)).toHaveLength(2);
  expect(spreadColumns([40, 40, 40], 9)).toBeNull();
  expect(spreadColumns([], 9)).toBeNull();
});

test('위 표에 여러 분을 적은 줄은 적은 자리에서 한 줄 전체를 쓰고 앞뒤 줄은 다시 세 칸씩 채운다', () => {
  const one = (role: string) => ({ role, names: '고하늘 선생님', group: 'people' as const });
  const { rows, teams } = servantsTables([
    one('담당'), one('부장'), one('부감'), one('총무'),
    { role: '찬양팀', names: '도나비 선생님 · 가나비, 안다솜', group: 'people' },
    one('서기'), one('회계'),
  ]);
  expect(rows.map((row) => [row.wide, row.cells.map((c) => c.role).join()])).toEqual([
    [false, '담당,부장,부감'], [false, '총무'], [true, '찬양팀'], [false, '서기,회계'],
  ]);
  expect(rows[2].cells[0].names).toEqual(['도나비 선생님', '가나비', '안다솜']);
  expect(teams).toEqual([]);
});

test('직책 칸은 가장 긴 직책에 맞추되 짧아도 6.2mm, 길어도 한 칸의 45%를 넘지 않는다', () => {
  expect(servantRoleWidth(4.6)).toBe(6.2);
  expect(servantRoleWidth(10.6)).toBeCloseTo(10.7); // 「리조이스」만큼: 모든 줄의 이름이 같은 자리에서 시작한다
  expect(servantRoleWidth(30)).toBeCloseTo((116.5 / 3) * 0.45);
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

test('예배 에티켓 줄 머리의 기호는 글과 나눈다: 기호 뒤에 빈칸을 띄운 줄만', () => {
  expect(splitMark('† 휴대폰은 무음으로 바꿔 주세요.')).toEqual({ mark: '†', text: '휴대폰은 무음으로 바꿔 주세요.' });
  expect(splitMark(' - 먼저 인사해요. ')).toEqual({ mark: '-', text: '먼저 인사해요.' });
  expect(splitMark('휴대폰은 무음으로 해요.')).toEqual({ mark: '', text: '휴대폰은 무음으로 해요.' });
  expect(splitMark('-1도여도 와요')).toEqual({ mark: '', text: '-1도여도 와요' });
  expect(splitMark('†')).toEqual({ mark: '', text: '†' });
});

test('예배안내 두 목록의 줄 높이: 남으면 그림 위와 아래 상자 위의 틈이 같게, 모자라면 들어가는 만큼', () => {
  // 에티켓 3줄 + 그림 / 자기 점검 6줄: 오른쪽 6줄 + 틈 = 왼쪽 3줄 + 틈 + 그림 + 틈
  const row = guideRowHeight({ space: 123.5, left: 3, right: 6, art: 41.5, gap: 4, max: 19 });
  expect(row).toBeCloseTo(165 / 9);
  expect(123.5 - 6 * row).toBeCloseTo(3 * row - 41.5);
  // 자리가 넉넉해도 줄을 한없이 벌리지 않는다
  expect(guideRowHeight({ space: 200, left: 3, right: 6, art: 41.5, gap: 4, max: 19 })).toBe(19);
  // 에티켓이 많으면 왼쪽 단이 들어가는 만큼만: 5줄 + 그림 + 아래 틈이 자리를 꽉 채운다
  const tight = guideRowHeight({ space: 110, left: 5, right: 6, art: 43.5, gap: 4, max: 19 });
  expect(5 * tight + 43.5 + 4).toBeCloseTo(110);
  // 줄이 없거나 자리가 없을 때도 쓸 수 있는 값을 낸다
  expect(guideRowHeight({ space: 100, left: 0, right: 0, art: 0, gap: 4, max: 19 })).toBe(19);
  expect(guideRowHeight({ space: 10, left: 3, right: 6, art: 41.5, gap: 4, max: 19 })).toBe(0);
});

test('인쇄 생일 달력에는 선생님 생일도 든다: 이름 옆에 호칭, 음력은 그 해 양력 날짜의 칸에', () => {
  const student = { active: true, classId: 'secretA', birthday: '04-11', streak: 0, lastPresent: null };
  const result = community(
    '2027-04-04',
    [{ id: 'secretA', name: '1-1', grade: 1, order: 1 }],
    [{ ...student, id: 'secretToken1', name: '도나비' }],
    [], [], new Map(),
    [
      { name: '한가람', birthday: '04-02', lunar: false, title: '목사님' },
      // 음력 3월 5일은 2027년에 양력 4월 11일
      { name: '윤슬', birthday: '03-05', lunar: true },
      { name: '보미', birthday: '09-30', lunar: false },
    ],
  );
  const names = (day: number) => result.calendar.cells.find((cell) => cell?.day === day)?.names;
  expect(names(2)).toEqual([{ day: 2, name: '한가람', grade: '목사님', staff: true }]);
  expect(names(11)).toEqual([{ day: 11, name: '도나비', grade: '1-1' }, { day: 11, name: '윤슬', grade: '선생님', staff: true }]);
  expect(result.calendar.cells.flatMap((cell) => cell?.names ?? [])).toHaveLength(3);
  // 학생 수에는 선생님을 세지 않는다
  expect(result.count).toBe(1);
});
