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
