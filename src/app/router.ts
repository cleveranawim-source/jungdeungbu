// 해시 라우터. 형식: `#/` 랜딩, `#/s/{token}/{tab?}/{sub?}` 학생(sub = 지난 주보·설교 날짜),
// `#/t/{tab?}/{sub?}` 교사(sub = 관리 탭 안의 화면).
// 첫 화면이 주보다: 학생의 home·bulletin, 교사의 탭 없는 주소는 모두 이번 주 주보를 연다.
// 화면의 탭은 줄었지만(학생: 주보·기도·나) 예전 주소는 계속 받는다.
import { isToken } from '../lib/token';

export type StudentTab = 'home' | 'bulletin' | 'sermon' | 'prayer' | 'me';
export const STUDENT_TABS: readonly StudentTab[] = ['home', 'bulletin', 'sermon', 'prayer', 'me'];

export const DEFAULT_TEACHER_TAB = 'bulletin';

export type Route =
  | { kind: 'landing' }
  | { kind: 'student'; token: string; tab: StudentTab; sub?: string }
  | { kind: 'teacher'; tab: string; sub?: string }
  | { kind: 'invalid' };

const isStudentTab = (s: string | undefined): s is StudentTab =>
  s !== undefined && (STUDENT_TABS as readonly string[]).includes(s);

export function parseHash(hash: string): Route {
  const parts = hash.replace(/^#/, '').split('/').filter(Boolean);
  const [head, a, b] = parts;
  if (head === 's') {
    if (!isToken(a)) return { kind: 'invalid' };
    if (!isStudentTab(b)) return { kind: 'student', token: a, tab: 'home' };
    const sub = parts[3];
    return sub ? { kind: 'student', token: a, tab: b, sub } : { kind: 'student', token: a, tab: b };
  }
  if (head === 't') {
    const tab = a ?? DEFAULT_TEACHER_TAB;
    return b ? { kind: 'teacher', tab, sub: b } : { kind: 'teacher', tab };
  }
  return { kind: 'landing' };
}

/** 학생 주소(해시만). 'home'이면 탭을 생략한다. sub(날짜 등)는 home 이 아닌 탭에만 붙는다. */
export function studentHref(token: string, tab?: StudentTab, sub?: string): string {
  if (!tab || tab === 'home') return `#/s/${token}`;
  return sub ? `#/s/${token}/${tab}/${sub}` : `#/s/${token}/${tab}`;
}

/** 교사 주소(해시만). sub 는 tab 이 있을 때만 붙는다(`#/t/admin/roster`). */
export function teacherHref(tab?: string, sub?: string): string {
  if (!tab) return '#/t';
  return sub ? `#/t/${tab}/${sub}` : `#/t/${tab}`;
}
