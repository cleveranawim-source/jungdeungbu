import { expect, test } from 'vitest';
import { EMPTY_CHURCH_INFO } from '../../src/types';
import { fromSaved, moveServant, paperViewForSection, readForm, snapshot } from '../../src/admin/infoAdminForm';
import { servantsTables } from '../../src/print/layout';

test.each([
  ['info-motto', 'cover', 'top'],
  ['info-servants', 'cover', 'bottom'],
  ['info-teams', 'cover', 'bottom'],
  ['info-etiquette', 'guide', 'top'],
  ['info-place', 'guide', 'bottom'],
  ['info-contacts', 'guide', 'bottom'],
])('%s 구역의 종이 면과 세로 위치를 고른다', (id, face, edge) => {
  expect(paperViewForSection(id)).toEqual({ face, edge });
});

test('미리보기와 학생 화면 안의 초점은 편집 구역을 바꾸지 않는다', () => {
  expect(paperViewForSection('info-preview')).toBeUndefined();
  expect(paperViewForSection('church-info')).toBeUndefined();
});

test('공개 안내와 개인 이름·전화는 별도 문서 모양으로 나뉜다', () => {
  const members = {
    servants: [{ role: '교사', names: '서로운, 나이든' }],
    contacts: [{ label: '담당', phone: '010-0000-0000' }],
  };
  const f = fromSaved(EMPTY_CHURCH_INFO, members);
  f.title = ' 서로를 세워요 ';
  f.etiquette = '9:30 예배\n\n서로 반겨요';
  const r = readForm(f);
  expect(r.members).toEqual({
    ...members, servants: [{ ...members.servants[0], group: 'teams' }],
  });
  expect(r.church.motto.title).toBe('서로를 세워요');
  expect(r.church.etiquette).toEqual(['9:30 예배', '서로 반겨요']);
  expect(JSON.stringify(r.church)).not.toContain('서로운');
  expect(JSON.stringify(r.church)).not.toContain('010-');
});
test('지도 링크 검증은 저장 전 막을 신호를 돌려주며 폼 key는 변경으로 세지 않는다', () => {
  const f = fromSaved(EMPTY_CHURCH_INFO, null);
  f.mapUrl = 'javascript:alert(1)';
  expect(readForm(f).mapInvalid).toBe(true);
  f.mapUrl = 'https://example.com/map';
  expect(readForm(f).mapInvalid).toBe(false);
  expect(snapshot(fromSaved(EMPTY_CHURCH_INFO, null))).toBe(
    snapshot(fromSaved(EMPTY_CHURCH_INFO, null)),
  );
});

test('기존 자료는 이름 수로 나누고 화면 키나 표 구분을 채운 것만으로는 바뀌지 않는다', () => {
  const servants = [
    { role: '가', names: '차하늘 · 고봄' }, { role: '담당', names: '한가온' },
    { role: '나', names: '노숲,이바다' }, { role: '다', names: '라미소/서한빛' },
  ];
  const form = fromSaved(EMPTY_CHURCH_INFO, { servants, contacts: [] });
  expect(form.people.map((x) => x.a)).toEqual(['담당']);
  expect(form.teams.map((x) => x.a)).toEqual(['가', '나', '다']);
  const { church, members } = readForm(form);
  expect(members.servants.map((x) => [x.role, x.group])).toEqual([
    ['담당', 'people'], ['가', 'teams'], ['나', 'teams'], ['다', 'teams'],
  ]);
  expect(snapshot(fromSaved(church, members))).toEqual(snapshot(form));
  expect(JSON.stringify(church)).not.toContain('group');
});

test('명시된 표와 그 안에서의 순서가 우선이고 한 명인 팀도 아래 표에 인쇄한다', () => {
  const form = fromSaved(EMPTY_CHURCH_INFO, {
    servants: [
      { role: '모임', names: '하가람', group: 'teams' },
      { role: '담당', names: '김여름 · 이가을', group: 'people' },
    ], contacts: [],
  });
  const { rows, teams } = servantsTables(readForm(form).members.servants);
  // 위 표에 여러 분을 적은 줄은 한 줄 전체를 쓴다.
  expect(rows).toEqual([{ wide: true, cells: [{ role: '담당', names: ['김여름', '이가을'] }] }]);
  expect(teams).toEqual([{ wide: false, cells: [{ role: '모임', names: ['하가람'] }] }]);
});

test('옮긴 줄은 다른 표 끝에 붙고 원래 줄과 이름을 잃지 않는다', () => {
  const start = fromSaved(EMPTY_CHURCH_INFO, { servants: [
    { role: '첫째', names: '고하늘' }, { role: '모임', names: '윤다온' },
    { role: '합창', names: '박여울\n남노을', group: 'teams' },
  ], contacts: [] });
  const next = moveServant(start, 'people', 1);
  expect(start.people).toHaveLength(2);
  expect(next.teams[1]).toEqual(start.people[1]);
  expect(snapshot(next)).not.toEqual(snapshot(start));
  const moved = moveServant(next, 'teams', 0);
  expect(readForm(moved).members.servants).toEqual([
    { role: '첫째', names: '고하늘', group: 'people' },
    { role: '합창', names: '박여울 · 남노을', group: 'people' },
    { role: '모임', names: '윤다온', group: 'teams' },
  ]);
});
