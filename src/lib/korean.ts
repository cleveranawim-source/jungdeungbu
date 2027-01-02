/** 부르는 말(호격 조사): 마지막 글자가 받침 있는 한글이면 "아", 그 밖(받침 없는 한글·한글 아님)은 "야". */
export function vocative(name: string): string {
  const last = name.trim().slice(-1);
  const code = last.charCodeAt(0);
  const hangul = code >= 0xac00 && code <= 0xd7a3;
  return `${name.trim()}${hangul && (code - 0xac00) % 28 !== 0 ? '아' : '야'}`;
}

/** 호칭이 없을 때 붙는 기본 호칭. */
export const DEFAULT_TITLE = '선생님';
/** 관리 화면에서 눌러 고르는 자주 쓰는 호칭. 그 밖의 호칭은 직접 적는다(10자 이하). */
export const TITLE_PRESETS: readonly string[] = ['목사님', '전도사님', '선생님', '부장님', '부감님'];
/** 호칭 최대 길이(firestore.rules 의 validTitle 과 같다). */
export const TITLE_MAX = 10;

/**
 * "한가람 선생님"을 이름과 호칭으로 나눈다(주보의 생일 칸에서 호칭을 작게 보이려고).
 * 빈칸 뒤의 마지막 낱말이 세 글자 이상이고 「님」으로 끝날 때만 호칭으로 본다(「김 별님」 같은 이름은 그대로).
 * 아니면 통째로 이름이다 — 보이는 크기만 달라질 뿐 글은 바뀌지 않는다.
 */
export function splitTitle(text: string): [name: string, title: string | null] {
  const m = /^(.*\S)\s+(\S{2,}님)\s*$/.exec(text);
  return m ? [m[1], m[2]] : [text, null];
}

/** "이승열 목사님"처럼 이름 뒤에 호칭을 붙인다. 호칭이 없거나 비면 "선생님". */
export function withTitle(name: string, title?: string | null): string {
  return `${name} ${title?.trim() || DEFAULT_TITLE}`;
}
