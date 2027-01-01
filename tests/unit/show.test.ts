// 예배 화면의 차례(docs/intent/worship-screen.md): 주보의 예배 순서에 찬양 곡과 설교 자료가 끼워져 한 벌이 된다.
import { expect, test } from 'vitest';
import { DEFAULT_ORDER } from '../../src/types';
import { addSong, cleanPlan, clearSermon, dropRow, moveSong, readPlan, removeSong, setSermon, type PlanContent } from '../../src/data/worshipPlans';
import { byTitle, matchesTitle, sniffImageType, titleFromFileName, uploadKind } from '../../src/lib/deckFiles';
import { APOSTLES_CREED, buildShow, isCreedRow, markedWord, noticeFit, orderScene, orphanRows, rowKeys, sectionAt, sermonRowIndex, type DeckInfo, type ShowInput } from '../../src/lib/show';

const song = (title: string, pages: number): DeckInfo => ({ kind: 'song', title, pages, made: 'sheet', box: null });
const ORDER = [
  { type: '경배와 찬양', title: '', detail: '찬양팀' },
  { type: '신앙고백', title: '사도신경', detail: '다함께', standing: true },
  { type: '찬송', title: '', detail: '' },
  { type: '설교', title: '지어낸 제목', detail: '목사' },
  { type: '찬송', title: '', detail: '' },
  { type: '소식나눔', title: '', detail: '' },
  { type: '축하나눔', title: '', detail: '' },
];

const input = (over: Partial<ShowInput> = {}): ShowInput => ({
  date: '2027-01-03', order: ORDER, opening: { text: '여는 말씀 본문', ref: '시 1:1' }, motto: { title: '표어', subtitle: '', verse: '', ref: '' }, sermon: { title: '', scripture: '' },
  rows: [{ key: '경배와 찬양#0', deckIds: ['a', 'b'] }, { key: '찬송#1', deckIds: ['c'] }],
  sermonDeckId: 's',
  decks: new Map([['a', song('첫 곡', 2)], ['b', song('둘째 곡', 1)], ['c', song('끝 곡', 1)], ['s', { kind: 'sermon', title: '설교', pages: 3, made: 'pages', box: null }]]),
  notices: [{ title: '소식 하나', body: '내용' }, { title: '소식 둘', body: '' }],
  members: { birthdays: [{ name: '가람', date: '01-05' }], newFriends: [] },
  ...over,
});

const brief = (slides: ReturnType<typeof buildShow>['slides']) => slides.map((x) =>
  x.kind === 'row' ? `row:${x.type}` : x.kind === 'deck' ? `${x.title}:${x.n + 1}/${x.pages}` : x.kind === 'notice' ? `notice:${x.nth}/${x.count}` : x.kind === 'creed' ? `creed:${x.n + 1}/${x.pages}` : x.kind);

test('같은 이름의 순서는 몇 번째인지로 가른다', () => {
  expect(rowKeys(ORDER)).toEqual(['경배와 찬양#0', '신앙고백#0', '찬송#0', '설교#0', '찬송#1', '소식나눔#0', '축하나눔#0']);
  expect(rowKeys([{ type: ' 찬송 ' }, { type: '찬송' }])).toEqual(['찬송#0', '찬송#1']);
});

test('표지에서 마침까지: 순서 줄 뒤에 그 줄의 곡, 설교 뒤에 설교 자료, 소식 뒤에 광고, 축하 뒤에 생일', () => {
  const { slides, sections } = buildShow(input());
  expect(brief(slides)).toEqual([
    'cover', 'opening',
    'row:경배와 찬양', '첫 곡:1/2', '첫 곡:2/2', '둘째 곡:1/1',
    'row:신앙고백', 'creed:1/5', 'creed:2/5', 'creed:3/5', 'creed:4/5', 'creed:5/5', 'row:찬송',
    'row:설교', '설교:1/3', '설교:2/3', '설교:3/3',
    'row:찬송', '끝 곡:1/1',
    'row:소식나눔', 'notice:1/2', 'notice:2/2',
    'row:축하나눔', 'celebrate',
    'end',
  ]);
  expect(slides[6]).toMatchObject({ kind: 'row', step: 2, steps: 7, title: '사도신경', standing: true });
  expect(sections.map((x) => [x.label, x.at])).toEqual([
    ['시작', 0], ['경배와 찬양', 2], ['신앙고백', 6], ['찬송', 12], ['설교', 13], ['찬송', 17], ['소식나눔', 19], ['축하나눔', 22], ['마침', 24],
  ]);
  expect(sections[1].songs).toEqual(['첫 곡', '둘째 곡']);
  expect(sectionAt(sections, 0)).toBe(0);
  expect(sectionAt(sections, 5)).toBe(1);
  expect(sectionAt(sections, 11)).toBe(2);
  expect(sectionAt(sections, 16)).toBe(4);
  expect(sectionAt(sections, 24)).toBe(8);
});

test('비어 있는 것은 건너뛴다: 여는 말씀·광고·축하가 없으면 그 장이 없고, 지워진 곡은 빠진다', () => {
  const { slides } = buildShow(input({
    opening: { text: '  ', ref: '' }, notices: [], members: { birthdays: [], newFriends: [] }, sermonDeckId: 'gone',
    rows: [{ key: '경배와 찬양#0', deckIds: ['gone', 'b'] }],
  }));
  expect(brief(slides)).toEqual([
    'cover', 'row:경배와 찬양', '둘째 곡:1/1', 'row:신앙고백', 'creed:1/5', 'creed:2/5', 'creed:3/5', 'creed:4/5', 'creed:5/5', 'row:찬송', 'row:설교', 'row:찬송', 'row:소식나눔', 'row:축하나눔', 'end',
  ]);
});

test('순서가 하나도 없어도 표지와 마침은 있다', () => {
  expect(brief(buildShow(input({ order: [], rows: [] })).slides)).toEqual(['cover', 'opening', 'end']);
});

test('주보에서 순서 이름을 바꾸면 그 줄의 곡은 자리를 잃은 것으로 알린다', () => {
  const rows = [{ key: '경배와 찬양#0', deckIds: ['a'] }, { key: '봉헌#0', deckIds: ['b'] }, { key: '찬송#5', deckIds: [] }];
  expect(orphanRows(ORDER, rows)).toEqual([{ key: '봉헌#0', deckIds: ['b'] }]);
});

test('준비를 고치는 작은 함수들: 넣기·빼기·옮기기·설교 자료', () => {
  let plan: PlanContent = { rows: [], sermonDeckId: null };
  plan = addSong('찬송#0', 'a')(plan);
  plan = addSong('찬송#0', 'b')(plan);
  plan = addSong('찬송#0', 'a')(plan); // 같은 곡을 두 번 넣지 않는다
  plan = addSong('봉헌#0', 'c')(plan);
  expect(plan.rows).toEqual([{ key: '찬송#0', deckIds: ['a', 'b'] }, { key: '봉헌#0', deckIds: ['c'] }]);
  plan = moveSong('찬송#0', 'b', -1)(plan);
  expect(plan.rows[0].deckIds).toEqual(['b', 'a']);
  expect(moveSong('찬송#0', 'b', -1)(plan).rows[0].deckIds).toEqual(['b', 'a']); // 맨 앞에서는 그대로
  plan = removeSong('봉헌#0', 'c')(plan);
  plan = setSermon('s1')(plan);
  expect(cleanPlan(plan)).toEqual({ rows: [{ key: '찬송#0', deckIds: ['b', 'a'] }], sermonDeckId: 's1' });
  expect(dropRow('찬송#0')(plan).rows.map((r) => r.key)).toEqual(['봉헌#0']);
  // 같은 줄이 두 번 저장돼 있으면 앞의 것만 남긴다
  expect(cleanPlan({ rows: [{ key: 'k', deckIds: ['a'] }, { key: 'k', deckIds: ['b'] }], sermonDeckId: null }).rows).toEqual([{ key: 'k', deckIds: ['a'] }]);
});

test('올린 파일: 종류와 곡 제목', () => {
  expect(uploadKind('주를 위한 이곳에.PDF')).toBe('pdf');
  expect(uploadKind('악보.png')).toBe('image');
  expect(uploadKind('사진', 'image/jpeg')).toBe('image');
  expect(uploadKind('찬양.ppt')).toBe('powerpoint');
  expect(uploadKind('설교.pptx')).toBe('powerpoint');
  expect(uploadKind('메모.hwp')).toBe('unknown');
  expect(titleFromFileName('D_주를위한이곳에.png')).toBe('D 주를위한이곳에');
  expect(titleFromFileName('  나는  주님을_찬양합니다.pdf ')).toBe('나는 주님을 찬양합니다');
  // Mac 에서 온 파일 이름(풀어 쓴 한글)도 모아 쓴 글자로
  expect(titleFromFileName('주님.pdf'.normalize('NFD'))).toBe('주님');
  expect(titleFromFileName('가'.repeat(80) + '.pdf')).toHaveLength(60);
});

test('곡 찾기는 띄어쓰기를 가리지 않고, 목록은 가나다 순서', () => {
  expect(matchesTitle('주를 위한 이곳에', '주를위한')).toBe(true);
  expect(matchesTitle('주를위한이곳에', '위한 이곳')).toBe(true);
  expect(matchesTitle('주를 위한 이곳에', '  ')).toBe(true);
  expect(matchesTitle('주를 위한 이곳에', '은혜')).toBe(false);
  expect(matchesTitle('Way Maker', 'way')).toBe(true);
  expect([{ title: '하나님' }, { title: '10곡' }, { title: '2곡' }, { title: '가나다' }].sort(byTitle).map((x) => x.title)).toEqual(['2곡', '10곡', '가나다', '하나님']);
});

test('그림 바이트의 앞머리로 종류를 안다', () => {
  expect(sniffImageType(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).toBe('image/png');
  expect(sniffImageType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe('image/jpeg');
  expect(sniffImageType(new TextEncoder().encode('RIFF1234WEBPVP8 '))).toBe('image/webp');
  expect(sniffImageType(new Uint8Array([1, 2, 3]))).toBe('application/octet-stream');
});

test('설교 자료는 설교 줄에 붙는다: 이름을 「말씀 선포」로 바꿔도 따라가고, 그런 줄이 없으면 나오지 않는다', () => {
  expect(sermonRowIndex(ORDER)).toBe(3);
  expect(sermonRowIndex([{ type: '기도' }, { type: '말씀 선포' }, { type: '설 교' }])).toBe(2); // 「설교」 그대로인 줄이 먼저
  expect(sermonRowIndex([{ type: '성경봉독' }, { type: '오늘의 설교' }])).toBe(1);
  expect(sermonRowIndex([{ type: '기도' }, { type: '말씀 선포' }])).toBe(1);
  expect(sermonRowIndex([{ type: '기도' }, { type: '찬송' }])).toBe(-1);

  const renamed = ORDER.map((row) => (row.type === '설교' ? { ...row, type: '말씀 선포' } : row));
  const shown = brief(buildShow(input({ order: renamed })).slides);
  expect(shown.slice(shown.indexOf('row:말씀 선포'), shown.indexOf('row:말씀 선포') + 4)).toEqual(['row:말씀 선포', '설교:1/3', '설교:2/3', '설교:3/3']);
  const none = ORDER.filter((row) => row.type !== '설교');
  expect(brief(buildShow(input({ order: none })).slides).some((x) => x.startsWith('설교:'))).toBe(false);
});

test('곡 자리에는 곡만, 설교 자리에는 설교 자료만 나온다(잘못 이어진 자료는 띄우지 않는다)', () => {
  const crossed = buildShow(input({ rows: [{ key: '경배와 찬양#0', deckIds: ['s', 'a'] }], sermonDeckId: 'b' }));
  expect(brief(crossed.slides).filter((x) => x.includes('/') && !x.startsWith('creed'))).toEqual(['첫 곡:1/2', '첫 곡:2/2', 'notice:1/2', 'notice:2/2']);
  expect(crossed.sections.find((x) => x.label === '경배와 찬양')?.songs).toEqual(['첫 곡']);
});

test('여는 말씀은 출처만 적어도 한 장으로 나온다', () => {
  const only = buildShow(input({ opening: { text: '', ref: '시 1:1' } })).slides[1];
  expect(only).toMatchObject({ kind: 'opening', text: '', ref: '시 1:1' });
});

test('저장된 준비를 읽을 때 모양이 어긋난 줄은 버린다(그 줄 때문에 화면이 안 열리지 않게)', () => {
  expect(readPlan({ rows: [null, {}, 3, { key: '찬송#0' }, { key: '찬송#0', deckIds: ['a', 7, null, 'b'] }], sermonDeckId: 5 }))
    .toEqual({ rows: [{ key: '찬송#0', deckIds: ['a', 'b'] }], sermonDeckId: null });
  expect(readPlan(undefined)).toEqual({ rows: [], sermonDeckId: null });
  expect(readPlan({ rows: '찬송' })).toEqual({ rows: [], sermonDeckId: null });
});

test('설교 자료 빼기는 내가 보던 자료가 아직 이어져 있을 때만', () => {
  const plan: PlanContent = { rows: [], sermonDeckId: 'b' };
  expect(clearSermon('b')(plan).sermonDeckId).toBeNull();
  expect(clearSermon('a')(plan).sermonDeckId).toBe('b'); // 그 사이 다른 분이 b 로 바꿨다
});

test('광고 본문은 줄 수에 맞춰 글자를 줄인다: 짧은 줄을 여러 개 적어도 잘리지 않게', () => {
  expect(noticeFit('한 줄')).toBeUndefined();
  expect(noticeFit('가'.repeat(150))).toBe('long');
  expect(noticeFit(Array.from({ length: 7 }, (_, i) => `${i + 1}. 짧은 줄`).join('\n'))).toBe('long');
  expect(noticeFit(Array.from({ length: 12 }, (_, i) => `${i + 1}. 짧은 줄`).join('\n'))).toBe('longer');
  expect(noticeFit(Array.from({ length: 18 }, (_, i) => `${i + 1}. 줄`).join('\n'))).toBe('longest');
  expect(noticeFit('가'.repeat(300))).toBe('longer');
});

// docs/intent/worship-cover-and-creed.md
test('표지: 올해 주제와 말씀, 그날 설교 제목과 본문을 싣는다', () => {
  const { slides } = buildShow(input({
    motto: { title: ' 함께 지어져 가는 우리 ', subtitle: '', verse: ' 함께 지어져 가느니라 ', ref: '에베소서 2:22' },
    sermon: { title: ' 지어낸 제목 ', scripture: '에베소서 2장 19-22절' },
  }));
  expect(slides[0]).toEqual({
    kind: 'cover', date: '2027-01-03', motto: '함께 지어져 가는 우리', sub: '', verse: '함께 지어져 가느니라', ref: '에베소서 2:22',
    sermon: { title: '지어낸 제목', scripture: '에베소서 2장 19-22절' },
  });
});

test('표어에서 형광펜을 긋는 낱말은 가장 긴 낱말(같으면 앞의 것), 낱말이 하나면 긋지 않는다', () => {
  expect(markedWord('함께 지어져 가는 우리')).toEqual({ before: '함께 ', word: '지어져', after: ' 가는 우리' });
  expect(markedWord('동행하는 자')).toEqual({ before: '', word: '동행하는', after: ' 자' });
  expect(markedWord('함께 가는')).toEqual({ before: '', word: '함께', after: ' 가는' });
  expect(markedWord('동행')).toBeNull();
  expect(markedWord('')).toBeNull();
});

test('사도신경: 제목이나 순서 이름이 「사도신경」인 줄 다음에 새번역 전문이 나온다(그 줄의 곡보다 먼저)', () => {
  expect(isCreedRow({ type: '신앙고백', title: '사도 신경' })).toBe(true);
  expect(isCreedRow({ type: '사도신경', title: '' })).toBe(true);
  expect(isCreedRow({ type: '신앙고백', title: '' })).toBe(false);
  expect(isCreedRow({ type: '신앙고백', title: '니케아 신경' })).toBe(false);

  const { slides } = buildShow(input({ order: [{ type: '신앙고백', title: '사도신경', detail: '' }], rows: [{ key: '신앙고백#0', deckIds: ['b'] }] }));
  expect(brief(slides)).toEqual(['cover', 'opening', 'row:신앙고백', 'creed:1/5', 'creed:2/5', 'creed:3/5', 'creed:4/5', 'creed:5/5', '둘째 곡:1/1', 'end']);
  expect(slides[3]).toMatchObject({ kind: 'creed', title: '사도신경', n: 0, pages: 5 });

  // 본문: 한 글자도 빠지지 않게 통째로 견준다
  expect(APOSTLES_CREED.flat().join(' ')).toBe(
    '나는 전능하신 아버지 하나님, 천지의 창조주를 믿습니다. '
    + '나는 그의 유일하신 아들, 우리 주 예수 그리스도를 믿습니다. '
    + '그는 성령으로 잉태되어 동정녀 마리아에게서 나시고, '
    + '본디오 빌라도에게 고난을 받아 십자가에 못 박혀 죽으시고, '
    + '장사된 지 사흘 만에 죽은 자 가운데서 다시 살아나셨으며, '
    + '하늘에 오르시어 전능하신 아버지 하나님 우편에 앉아 계시다가, '
    + '거기로부터 살아 있는 자와 죽은 자를 심판하러 오십니다. '
    + '나는 성령을 믿으며, 거룩한 공교회와 성도의 교제와 '
    + '죄를 용서받는 것과 몸의 부활과 영생을 믿습니다. 아멘.',
  );
  // 한 장에 넉 줄까지, 한 줄은 화면 폭 안에. 장은 쉼표나 마침표에서 넘긴다
  for (const page of APOSTLES_CREED) {
    expect(page.length).toBeLessThanOrEqual(4);
    for (const line of page) expect(line.length).toBeLessThanOrEqual(25);
    expect(page.at(-1)).toMatch(/[,.]$/);
  }
});

test('순서 장의 그림은 그 순서에 맞는 장면으로 고른다', () => {
  // 종이 주보의 기본 순서 열두 줄
  const scenes = DEFAULT_ORDER.map((row) => [row.type, orderScene(row)]);
  expect(scenes).toEqual([
    ['경배와 찬양', 'praise'], ['신앙고백', 'creed'], ['영광찬송', 'praise'], ['합심기도', 'pray'], ['기도', 'pray'], ['봉헌', 'offer'],
    ['성경봉독', 'word'], ['설교', 'listen'], ['찬송', 'praise'], ['축복기도', 'pray'], ['소식나눔', 'news'], ['축하나눔', 'cheer'],
  ]);
  // 띄어 써도, 다른 말로 적어도
  expect(orderScene({ type: '축 도', title: '' })).toBe('pray');
  expect(orderScene({ type: '주기도문', title: '' })).toBe('pray');
  expect(orderScene({ type: '헌금', title: '' })).toBe('offer');
  expect(orderScene({ type: '광고', title: '' })).toBe('news');
  expect(orderScene({ type: '새 친구 환영', title: '' })).toBe('cheer');
  // 두 뜻이 겹치면 앞의 뜻: 봉헌기도는 봉헌, 축하 찬양은 축하
  expect(orderScene({ type: '봉헌기도', title: '' })).toBe('offer');
  expect(orderScene({ type: '축하 찬양', title: '' })).toBe('cheer');
  // 이름으로 알 수 없으면 제목을 보고, 그래도 모르면 함께 붙이는 그림
  expect(orderScene({ type: '특별 순서', title: '찬양' })).toBe('praise');
  expect(orderScene({ type: '특별 순서', title: '' })).toBe('together');
  expect(orderScene({ type: '', title: '' })).toBe('together');
  // 차례에 실린다
  const { slides } = buildShow(input({ order: [{ type: '기도', title: '', detail: '' }], rows: [] }));
  expect(slides.find((x) => x.kind === 'row')).toMatchObject({ type: '기도', scene: 'pray' });
});
