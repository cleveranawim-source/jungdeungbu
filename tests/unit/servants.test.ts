import { expect, test } from 'vitest';
import { pastorNames, servantNames, wideRows } from '../../src/lib/servants';

test('servantNames: 어른 줄에서 호칭을 뗀 이름만 모은다(반을 맡지 않은 부장·부감도 예물 명단에서 고르게)', () => {
  expect(servantNames([
    { role: '담당', names: '고하람 목사님', group: 'people' },
    { role: '부장', names: '문새벽 집사', group: 'people' },
    { role: '부감', names: '남한결', group: 'people' },
    { role: '리조이스', names: '강가온 선생님, 고아름 선생님 · 문새벽 집사', group: 'people' },
    { role: '찬양', names: '리조이스 찬양팀, 다함께', group: 'people' }, // 단체 이름은 뺀다
    { role: '회장', names: '도하은', group: 'teams' }, // 학생임원은 반별 명단에 있다
  ])).toEqual(['문새벽', '남한결', '강가온', '고아름']); // 목사님은 고르는 명단에 넣지 않는다
  expect(servantNames(null)).toEqual([]);
  expect(servantNames([{ role: '부장', names: '' }, { role: '', names: '집사' }])).toEqual([]);
});

test('pastorNames: 「목사(님)」로 적힌 분만 — 계정 이름으로 들어온 같은 이름도 명단에서 빼는 데 쓴다', () => {
  const rows = [
    { role: '담당', names: '고하람 목사님', group: 'people' as const },
    { role: '부장', names: '문새벽 집사', group: 'people' as const },
    { role: '교사', names: '강가온 선생님, 고하람 목사', group: 'people' as const },
  ];
  expect(pastorNames(rows)).toEqual(['고하람']);
  expect(servantNames(rows)).toEqual(['문새벽', '강가온']);
  expect(pastorNames(null)).toEqual([]);
});

// 「직책 — 이름」 목록을 두 칸으로 접을 때: 긴 줄은 한 줄을 다 쓰고, 짝이 없는 짧은 줄도 한 줄을 다 쓴다
test('wideRows: 짧은 줄은 둘씩 짝짓고, 홀수로 남은 마지막 줄은 한 줄을 다 쓴다', () => {
  const S = false; // 짧은 줄
  const L = true; // 긴 줄
  expect(wideRows([])).toEqual([]);
  expect(wideRows([S, S, S, S])).toEqual([false, false, false, false]);
  expect(wideRows([S, S, S])).toEqual([false, false, true]);
  expect(wideRows([S])).toEqual([true]);
  // 긴 줄 앞뒤로 따로 센다
  expect(wideRows([S, S, S, S, S, L, S])).toEqual([false, false, false, false, true, true, true]);
  expect(wideRows([L, S, S, L, L])).toEqual([true, false, false, true, true]);
});
