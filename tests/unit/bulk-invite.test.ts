import { expect, test } from 'vitest';
import { canInvite, checkGoogleDomain, parseBulkInvites } from '../../src/admin/bulkInviteForm';

const directory = {
  classes: [{ name: '1-1', id: 'a', order: 1 }, { name: '1-2', id: 'b', order: 2 }, { name: '2학년 1반', id: 'c', order: 3 }],
  invites: [{ id: 'waiting@example.com', name: '임여름' }],
  teachers: [{ email: 'Joined@Example.com', name: '남가을' }],
};

test('시트 머리글과 빈 줄을 건너뛰고 탭·쉼표·이메일 먼저 쓴 줄을 읽는다', () => {
  const rows = parseBulkInvites('\r\n이름\tGoogle 이메일\t반\t직책\r\n고하늘\t SKY@Example.com \t1-1/1-2\t 부장님 \n봄@example.com, 윤새봄', directory);
  expect(rows).toHaveLength(2);
  expect(rows[0]).toMatchObject({ line: 3, name: '고하늘', email: 'sky@example.com', title: '부장님', classIds: ['a', 'b'], status: 'ready' });
  expect(rows[1]).toMatchObject({ name: '윤새봄', email: '봄@example.com', title: '', classIds: [], status: 'ready' });
  expect(parseBulkInvites('이메일 주소,이름,반,직책', directory)).toEqual([]);
});

test('공백이 든 반과 여러 반을 함께 대조하고 같은 반은 한 번만 배정한다', () => {
  const text = '고하늘,sky@example.com,1 - 1 1-2 / 2학년1반 1-1';
  expect(parseBulkInvites(text, directory)[0].classIds).toEqual(['a', 'b', 'c']);
  const ambiguous = { ...directory, classes: [...directory.classes, { name: '1 - 1', id: 'd', order: 4 }] };
  expect(parseBulkInvites(text, ambiguous)[0].status).toBe('fix');
});

test('같은 이메일의 첫 줄만 초대하고 등록·초대된 주소는 덮지 않는다', () => {
  const rows = parseBulkInvites([
    '고하늘, sky@example.com', '이구름, SKY@EXAMPLE.COM', '윤새봄, joined@example.com',
    '한가을, Waiting@example.com', '강별, JOINED@example.com',
  ].join('\n'), directory);
  expect(rows.map((r) => r.status)).toEqual(['ready', 'fix', 'skip', 'skip', 'fix']);
  expect(rows.filter(canInvite).map((r) => r.name)).toEqual(['고하늘']);
  expect(rows[2].reason).toBe('이미 등록되어 있어요');
});

test('이름·이메일·없는 반 중 잘못된 칸을 알려 주고 초대에서 뺀다', () => {
  const rows = parseBulkInvites('고하늘,오타\n\tstar@example.com\t1-1\n봄,may@example.com,1-1/3-3\n새벽,d/awn@example.com', directory);
  expect(rows.every((r) => r.status === 'fix')).toBe(true);
  expect(rows.map((r) => r.reason)).toEqual(['이메일 모양이 아니에요', '이름이 없어요', '3-3 반이 없어요', '이메일 모양이 아니에요']);
});

test('호칭은 자유 입력 10자까지이고 비워도 된다', () => {
  const rows = parseBulkInvites('초록,green@example.com,, 새친구 담당 \n소리,sound@example.com,,1234567890\n별빛,star@example.com,,12345678901', directory);
  expect(rows.map((r) => r.status)).toEqual(['ready', 'ready', 'fix']);
  expect(rows[0].title).toBe('새친구 담당');
  expect(rows[2].reason).toContain('10자');
});

test('살펴볼 도메인은 정확히 대조하고 경고만 있는 줄은 초대에 포함한다', () => {
  for (const domain of ['NAVER.COM', 'daum.net', 'hanmail.net', 'kakao.com', 'nate.com']) {
    expect(checkGoogleDomain(domain)).toBe(true);
  }
  expect(checkGoogleDomain('example.com')).toBe(false);
  expect(checkGoogleDomain('notnaver.com')).toBe(false);
  const [row] = parseBulkInvites('별빛,star@example.com', directory);
  expect(canInvite({ ...row, status: 'check' })).toBe(true);
});

test('구글 설문 응답 시트를 타임스탬프 칸과 긴 문항 머리글째 붙여도 읽는다', () => {
  const sheet = [
    '타임스탬프\t이름\tGoogle 로그인 이메일 (Gmail처럼 Google로 로그인할 때 쓰는 주소)\t맡은 반 (예: 1-2)\t호칭 (예: 선생님)',
    '2027. 1. 3 오후 2:10:05\t고하늘\tsky2@example.com\t1-1\t부장님',
    '2027/01/03 14:12:40\t윤새봄\tspring2@example.com\t\t',
  ].join('\n');
  const rows = parseBulkInvites(sheet, directory);
  expect(rows.map((r) => [r.name, r.email, r.title, r.status])).toEqual([
    ['고하늘', 'sky2@example.com', '부장님', 'ready'],
    ['윤새봄', 'spring2@example.com', '', 'ready'],
  ]);
});

const assigned = {
  ...directory,
  classes: [
    { ...directory.classes[1], homeroom: '고하늘 · 남가을 선생님', assistant: '임 여름' },
    { ...directory.classes[0], assistant: '고 하늘 선생님, 윤새봄' },
  ],
};

test('반을 비운 설문 응답에는 일치한 반을 모두 적고 맞는 이름이 없으면 그대로 둔다', () => {
  const rows = parseBulkInvites([
    '타임스탬프\t이름\tGoogle 이메일 주소',
    '2027. 1. 3 오후 2:10:05\t고하늘쌤\tsky@example.com',
    '오겨울, snow@example.com',
  ].join('\n'), assigned);
  expect(rows[0]).toMatchObject({
    status: 'ready', classIds: ['a', 'b'], classNames: '1-1 (부담임), 1-2 (담임)', autoLinked: true,
  });
  expect(rows[1]).toMatchObject({ status: 'ready', classIds: [], classNames: '' });
  expect(rows[1].autoLinked).toBeFalsy();
});

test('직접 쓴 반은 자동 선택과 동명이인 경고보다 우선한다. 없는 반은 고칠 줄이다', () => {
  const rows = parseBulkInvites('고하늘, sky@example.com, 1-1\n고 하늘, other@example.com, 9-9', assigned);
  expect(rows[0]).toMatchObject({ status: 'ready', classIds: ['a'], classNames: '1-1' });
  expect(rows[0].autoLinked).toBeFalsy();
  expect(rows[1]).toMatchObject({ status: 'fix', classIds: [] });
  expect(parseBulkInvites('윤새봄, spring@example.com, /', assigned)[0]).toMatchObject({ status: 'fix', classIds: [] });
});

test('붙여 넣은 명단, 등록, 대기 중인 초대에서 같은 이름을 찾으면 반 없이 초대한다', () => {
  const rows = parseBulkInvites([
    '고하늘, sky@example.com', '고 하늘 목사님, other@example.com',
    '남 가을쌤, fall@example.com', '임여름, summer@example.com',
  ].join('\n'), assigned);
  expect(rows).toHaveLength(4);
  for (const row of rows) {
    expect(row.status).toBe('check');
    expect(row.reason).toBe('같은 이름이 있어 반을 자동으로 연결하지 않았어요. 초대한 뒤 담당 반을 골라 주세요');
    expect(canInvite(row)).toBe(true);
    expect(row.classIds).toEqual([]);
    expect(row.autoLinked).toBeFalsy();
  }
});

test('이미 로그인한 교사의 옛 초대 이름은 중복으로 세지 않는다', () => {
  const [row] = parseBulkInvites('윤새봄, spring@example.com', {
    ...assigned, invites: [{ id: 'joined@example.com', name: '윤새봄' }],
  });
  expect(row).toMatchObject({ status: 'ready', classIds: ['a'], classNames: '1-1 (부담임)' });
});
