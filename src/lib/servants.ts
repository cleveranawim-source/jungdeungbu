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

// 이름 뒤에 붙여 적는 호칭·직분("도나비 집사", "고하람 목사님")
const TITLE = /^(?:목사|전도사|강도사|장로|권사|집사|선생|간사|교사|부장|부감|총무|회계|서기)님?$/;
// 사람 이름이 아닌 글(단체·모둠 이름)
const NOT_A_PERSON = /(?:팀|임원|위원|대표|함께|교회|중등부)$/;

/** 어른 줄(people 표)의 사람마다: 호칭을 뗀 이름과, 목사님인지. 이름이 아닌 글은 뺀다. */
function adults(rows: MemberInfo['servants'] | null | undefined): { name: string; pastor: boolean }[] {
  const out: { name: string; pastor: boolean }[] = [];
  for (const row of groupServants(rows ?? []).people) {
    for (const phrase of (row.names ?? '').split(/[·,/\r\n]/)) {
      const words = phrase.trim().split(/\s+/).filter(Boolean);
      let pastor = false;
      while (words.length > 1 && TITLE.test(words[words.length - 1])) pastor = /^목사/.test(words.pop()!) || pastor;
      const [name] = words;
      if (words.length !== 1 || !/^[가-힣]{2,5}$/.test(name) || TITLE.test(name) || NOT_A_PERSON.test(name)) continue;
      const seen = out.find((x) => x.name === name);
      if (seen) seen.pastor ||= pastor;
      else out.push({ name, pastor });
    }
  }
  return out;
}

/**
 * 「섬기는 분들」의 어른 줄(교장·부장·부감·총무 … — people 표)에서 사람 이름만 모은다. 호칭은 뗀다.
 * 반을 맡지 않은 분도 「드린 예물」의 선생님 명단에서 고를 수 있게 하려는 것.
 * 학생임원·팀장 줄(teams 표)은 뺀다 — 학생은 반별 명단에 이미 있다. 목사님도 뺀다(pastorNames).
 */
export function servantNames(rows: MemberInfo['servants'] | null | undefined): string[] {
  return adults(rows).filter((x) => !x.pastor).map((x) => x.name);
}

/**
 * 「섬기는 분들」에 「○○○ 목사(님)」로 적힌 분의 이름. 「드린 예물」의 고르는 명단에서는 뺀다
 * (2027-01-01 P의 결정) — 계정 이름으로 들어온 같은 이름도 함께 빼는 데 쓴다.
 */
export function pastorNames(rows: MemberInfo['servants'] | null | undefined): string[] {
  return adults(rows).filter((x) => x.pastor).map((x) => x.name);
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
