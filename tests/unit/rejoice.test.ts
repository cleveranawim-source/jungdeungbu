import { expect, test } from 'vitest';
import {
  cleanSongs, comingSunday, moveRow, pastSongs, readSongs, REJOICE_MAX_SONGS, REJOICE_TITLE_MAX, rowProblem, rowsFromSongs,
  rowsProblem, rowsSnapshot, sameSongs, songsFromRows, splitWeeks, withWeek, type SongRow,
} from '../../src/lib/rejoice';

const A = 'aaaaaaaaaaa';
const B = 'bbbbbbbbbbb';
const C = 'ccccccccccc';
const row = (title: string, link: string, k = `${title}-${link}`): SongRow => ({ k, title, link });

test('저장된 값을 읽는다: 모양이 어긋난 곡은 버린다', () => {
  expect(readSongs({ songs: [{ title: ' 은혜 ', videoId: A }, { title: '찬양', videoId: B }] })).toEqual([
    { title: '은혜', videoId: A }, { title: '찬양', videoId: B },
  ]);
  expect(readSongs(undefined)).toEqual([]);
  expect(readSongs({})).toEqual([]);
  expect(readSongs({ songs: '은혜' })).toEqual([]);
  expect(readSongs({ songs: [null, 3, 'x', { title: '제목만' }, { videoId: A }, { title: '', videoId: A },
    { title: '나쁜 주소', videoId: 'https://evil.example/' }, { title: '따옴표', videoId: 'aaaa"aaaaaa' }, { title: '좋은 곡', videoId: C }] }))
    .toEqual([{ title: '좋은 곡', videoId: C }]);
});

test('저장할 모양: 제목을 다듬고 길이와 곡 수를 맞춘다', () => {
  const long = '가'.repeat(REJOICE_TITLE_MAX + 10);
  expect(cleanSongs([{ title: `  ${long}  `, videoId: A }])).toEqual([{ title: '가'.repeat(REJOICE_TITLE_MAX), videoId: A }]);
  const many = Array.from({ length: REJOICE_MAX_SONGS + 3 }, (_, i) => ({ title: `곡 ${i}`, videoId: A }));
  expect(cleanSongs(many)).toHaveLength(REJOICE_MAX_SONGS);
  // 같은 영상을 두 번 넣어도 그대로 둔다(한 곡을 두 번 부르는 주일)
  expect(cleanSongs([{ title: '처음', videoId: A }, { title: '다시', videoId: A }])).toHaveLength(2);
});

test('적는 줄에서 저장할 곡으로: 빈 줄은 빼고, 주소에서 ID를 꺼낸다', () => {
  expect(songsFromRows([
    row('은혜 아니면', `https://youtu.be/${A}?si=x`), row('', ''), row('  ', '  '),
    row('주의 집에', `https://www.youtube.com/watch?v=${B}`),
  ])).toEqual([{ title: '은혜 아니면', videoId: A }, { title: '주의 집에', videoId: B }]);
});

test('줄마다 무엇이 모자란지 알려 준다', () => {
  expect(rowProblem(row('', ''))).toBeNull(); // 빈 줄은 저장할 때 빠진다
  expect(rowProblem(row('은혜', `https://youtu.be/${A}`))).toBeNull();
  expect(rowProblem(row('은혜', ''))).toBe('link-missing');
  expect(rowProblem(row('은혜', 'https://example.com/a'))).toBe('link-invalid');
  expect(rowProblem(row('', `https://youtu.be/${A}`))).toBe('title-missing');
  expect(rowsProblem([row('은혜', `https://youtu.be/${A}`), row('', '')])).toBeNull();
  expect(rowsProblem([row('은혜', `https://youtu.be/${A}`), row('찬양', 'x')])).toEqual({ n: 2, problem: 'link-invalid' });
});

test('한 칸 위아래로 옮긴다', () => {
  const rows = [row('가', '1', 'a'), row('나', '2', 'b'), row('다', '3', 'c')];
  expect(moveRow(rows, 'b', -1).map((r) => r.k)).toEqual(['b', 'a', 'c']);
  expect(moveRow(rows, 'b', 1).map((r) => r.k)).toEqual(['a', 'c', 'b']);
  expect(moveRow(rows, 'a', -1)).toBe(rows);
  expect(moveRow(rows, 'c', 1)).toBe(rows);
  expect(moveRow(rows, 'zz', 1)).toBe(rows);
});

const weeks = [
  { date: '2027-01-17', songs: [{ title: '다다음 주', videoId: C }] },
  { date: '2027-01-10', songs: [{ title: '이번 주 곡', videoId: A }] },
  { date: '2027-01-03', songs: [{ title: '지난주 곡', videoId: B }] },
  { date: '2026-12-27', songs: [{ title: '이번 주 곡', videoId: A }, { title: '옛 곡', videoId: C }] },
];

test('이번 주일 것이 맨 위, 지난 것은 아래. 이번 주 것이 없으면 비워 둔다', () => {
  // 금·토·일: 다가오는 주일 = 주보의 「이번 주」
  const { now, past } = splitWeeks(weeks.filter((w) => w.date <= '2027-01-10'), '2027-01-10', '2027-01-10');
  expect(now?.date).toBe('2027-01-10');
  expect(past.map((w) => w.date)).toEqual(['2027-01-03', '2026-12-27']);
  // 이번 주 것이 아직 없으면 비워 둔다(지난 것을 이번 주 것처럼 보이지 않는다)
  const none = splitWeeks(weeks.filter((w) => w.date < '2027-01-10'), '2027-01-10');
  expect(none.now).toBeNull();
  expect(none.past.map((w) => w.date)).toEqual(['2027-01-03', '2026-12-27']);
});

test('월~목: 다가오는 주일 것을 미리 올려 두었으면 그것이 맨 위, 아직이면 지난 주일(주보의 이번 주) 것', () => {
  // 1월 6일(수): 주보의 이번 주는 1월 3일, 다가오는 주일은 1월 10일
  expect(comingSunday('2027-01-03', '2027-01-06')).toBe('2027-01-10');
  expect(comingSunday('2027-01-10', '2027-01-08')).toBe('2027-01-10'); // 금요일
  expect(comingSunday('2027-01-10', '2027-01-10')).toBe('2027-01-10'); // 주일 당일
  const upTo = (id: string) => weeks.filter((w) => w.date <= id);
  const early = splitWeeks(upTo('2027-01-10'), '2027-01-03', '2027-01-10');
  expect(early.now?.date).toBe('2027-01-10');
  expect(early.past.map((w) => w.date)).toEqual(['2027-01-03', '2026-12-27']);
  const notYet = splitWeeks(upTo('2027-01-10').filter((w) => w.date !== '2027-01-10'), '2027-01-03', '2027-01-10');
  expect(notYet.now?.date).toBe('2027-01-03');
  expect(notYet.past.map((w) => w.date)).toEqual(['2026-12-27']);
  // 그보다 먼 주일(1월 17일)은 받아 왔더라도 맨 위에 서지 않는다
  expect(splitWeeks(weeks, '2027-01-03', '2027-01-10').now?.date).toBe('2027-01-10');
});

test('저장된 곡을 적는 줄로 옮기고, 고친 것이 있는지 견준다', () => {
  let n = 0;
  const rows = rowsFromSongs([{ title: '은혜', videoId: A }], () => `k${++n}`);
  expect(rows).toEqual([{ k: 'k1', title: '은혜', link: `https://www.youtube.com/watch?v=${A}` }]);
  expect(songsFromRows(rows)).toEqual([{ title: '은혜', videoId: A }]);
  const base = rowsSnapshot(rows);
  expect(rowsSnapshot([...rows, row('', ''), row(' ', ' ')])).toBe(base);
  expect(rowsSnapshot([{ ...rows[0], title: ' 은혜 ' }])).toBe(base);
  expect(rowsSnapshot([{ ...rows[0], title: '은혜 아니면' }])).not.toBe(base);
  expect(rowsSnapshot([])).toBe(rowsSnapshot([row('', '')]));
});

test('지난 찬양에서 가져올 곡: 같은 영상은 한 번만, 가장 최근에 부른 날과 함께', () => {
  const picked = pastSongs(weeks, '2027-01-17', [{ title: '다다음 주', videoId: C }]);
  // 고르고 있는 주일의 것과 이미 넣은 영상은 뺀다
  expect(picked).toEqual([
    { title: '이번 주 곡', videoId: A, date: '2027-01-10' },
    { title: '지난주 곡', videoId: B, date: '2027-01-03' },
  ]);
  expect(pastSongs(weeks, '2027-01-03', []).map((x) => x.videoId)).toEqual([C, A]);
});

test('두 곡 목록이 같은지: 순서·제목·영상까지', () => {
  const list = [{ title: '하나', videoId: A }, { title: '둘', videoId: B }];
  expect(sameSongs(list, [{ title: '하나', videoId: A }, { title: '둘', videoId: B }])).toBe(true);
  expect(sameSongs([], [])).toBe(true);
  expect(sameSongs(list, [...list].reverse())).toBe(false);
  expect(sameSongs(list, list.slice(0, 1))).toBe(false);
  expect(sameSongs(list, [{ title: '하나 ', videoId: A }, list[1]])).toBe(false);
  expect(sameSongs(list, [{ title: '하나', videoId: C }, list[1]])).toBe(false);
});

test('주일 목록에서 한 주일만 바꾼다: 없던 주일은 날짜 순서에 맞게 끼우고, 곡이 없으면 뺀다', () => {
  const weeks = [{ date: '2027-01-17', songs: [{ title: '다음', videoId: A }] }, { date: '2027-01-03', songs: [{ title: '지난', videoId: B }] }];
  const song = [{ title: '새 곡', videoId: C }];
  expect(withWeek(weeks, '2027-01-10', song).map((w) => w.date)).toEqual(['2027-01-17', '2027-01-10', '2027-01-03']);
  expect(withWeek(weeks, '2027-01-03', song)).toEqual([weeks[0], { date: '2027-01-03', songs: song }]);
  expect(withWeek(weeks, '2027-01-17', [])).toEqual([weeks[1]]);
  expect(withWeek(weeks, '2027-01-24', [])).toEqual(weeks);
  expect(weeks).toHaveLength(2);
});
