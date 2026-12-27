import type { MemberInfo, ServantGroup } from '../types';

/** 표가 정해지지 않은 예전 자료만 종이 주보의 이름 수 기준으로 나눈다. */
export function groupServants(rows: MemberInfo['servants']) {
  const groups: Record<ServantGroup, MemberInfo['servants']> = { people: [], teams: [] };
  for (const row of rows) {
    if (!row || (!row.role && !row.names)) continue;
    if (row.group === 'people' || row.group === 'teams') {
      groups[row.group].push(row);
    } else {
      const names = row.names.split(/[·,/]/).filter((name) => name.trim());
      groups[names.length > 1 ? 'teams' : 'people'].push(row);
    }
  }
  return groups;
}

/**
 * 두 칸으로 접는 「직책 — 이름」 목록에서 한 줄을 다 쓸 줄을 고른다: 긴 줄은 그대로,
 * 그리고 짧은 줄이 홀수로 이어지면 그 마지막 줄도(옆 칸이 비어 밑줄이 반만 그어지지 않게).
 */
export function wideRows(long: readonly boolean[]): boolean[] {
  const wide = [...long];
  let run = 0;
  for (let i = 0; i <= wide.length; i++) {
    if (i < wide.length && !wide[i]) {
      run++;
      continue;
    }
    if (run % 2 === 1) wide[i - 1] = true;
    run = 0;
  }
  return wide;
}
