// 관리에서 「학생 화면에서 보기」로 건너갔다가 돌아오는 길(docs/intent/view-as-student.md).
// 관리 화면에서 올리거나 고친 것이 학생들에게 어떻게 보이는지, 로그아웃하지 않고 그 자리에서 확인한다.
// 아래 탭은 양쪽 다 그대로다: 관리 화면은 학생 탭으로 건너가는 길을, 학생 화면은 돌아오는 길을 하나씩 더 가질 뿐이다.
import { openHref, teacherHref, type OpenTab } from '../app/router';
import {
  ADMIN_MARK_KEY, ADMIN_PLACE_KEY, browserSession, browserStorage, clearAdminReturn, type KeyValueStorage,
} from '../lib/deviceData';
import { findAdminSection, type AdminSectionKey } from './sections';

/**
 * 관리 화면 → 그 내용이 실리는 학생 화면의 아래 탭. 짝이 없는 화면(기도 제목 · 곡 보관함 · 출석 현황 · 예배 화면)은 없다.
 * 드린 예물과 명단은 「우리 반」에, 설교는 「이번 주」의 오늘 말씀에 실린다.
 */
export const STUDENT_TAB: Partial<Record<AdminSectionKey, OpenTab>> = {
  bulletin: 'bulletin',
  sermon: 'bulletin',
  announcements: 'news',
  info: 'guide',
  roster: 'class',
  classes: 'class',
  offerings: 'class',
  rejoice: 'rejoice',
};

/** 이 관리 화면의 내용이 실리는 학생 화면 주소. 짝이 없으면 null. */
export function studentHref(key: AdminSectionKey): string | null {
  const tab = STUDENT_TAB[key];
  return tab ? openHref(tab) : null;
}

type Store = KeyValueStorage | null;

/**
 * 이 기기에서 관리자로 들어왔다고 적어 둔다(관리 화면이 열릴 때).
 * 누구나 보는 화면은 이 표시와 지금 로그인한 계정이 같을 때만 「관리로 돌아가기」를 보인다:
 * 초대받지 않은 계정이나 예전 반 선생님 계정으로 로그인해 둔 사람에게는 보이지 않는다
 * (기도 제목을 보낼 때의 로그인은 앱의 로그인과 따로라 애초에 여기 닿지 않는다). 권한은 관리 화면이 서버에서 다시 확인한다.
 */
export function markAdmin(uid: string, storage: Store = browserStorage()): void {
  try {
    storage?.setItem(ADMIN_MARK_KEY, uid);
  } catch {
    // 저장소가 막혀 있으면 돌아가는 길만 보이지 않는다(안내 → 관리자 로그인으로 들어온다)
  }
}

/**
 * 표시와 돌아갈 곳을 지운다: 관리자가 아닌 계정으로 확인됐을 때, 그리고 로그인한 사람이 없을 때
 * (계정이 꺼지거나 로그인이 만료돼 로그아웃 단추를 거치지 않고 풀린 경우에도 기기에 남지 않게).
 */
export function unmarkAdmin(storage: Store = browserStorage(), session: Store = browserSession()): void {
  clearAdminReturn(storage, session);
}

/** 지금 로그인한 계정(uid)이 이 기기에서 관리자로 들어온 그 계정인가. */
export function isAdminDevice(uid: string | null | undefined, storage: Store = browserStorage()): boolean {
  if (!uid) return false;
  try {
    return storage?.getItem(ADMIN_MARK_KEY) === uid;
  } catch {
    return false;
  }
}

/**
 * 지금 있는 관리 화면을 기억한다(이 탭을 닫으면 잊는다). 누를 때가 아니라 화면이 열려 있는 동안 늘 맞춰 둔다:
 * 건너가려다 「계속 쓰기」로 머물렀거나 다른 화면으로 옮긴 뒤에도 낡은 곳이 남지 않는다.
 */
export function rememberAdminPlace(key: AdminSectionKey, session: Store = browserSession()): void {
  try {
    session?.setItem(ADMIN_PLACE_KEY, key);
  } catch {
    // 기억하지 못하면 관리 메뉴로 돌아간다
  }
}

/** 관리 화면이 아닌 곳(주보 · 출석 · 관리 메뉴)에 있으면 돌아갈 곳을 잊는다: 그때는 관리 메뉴로 돌아온다. */
export function forgetAdminPlace(session: Store = browserSession()): void {
  try {
    session?.removeItem(ADMIN_PLACE_KEY);
  } catch {
    // 무시
  }
}

/** 「관리로 돌아가기」가 가는 곳: 마지막에 있던 관리 화면, 기억한 것이 없으면 관리 메뉴. 적어 둔 값은 관리 화면 이름일 때만 쓴다. */
export function adminReturnHref(session: Store = browserSession()): string {
  let key: string | null = null;
  try {
    key = session?.getItem(ADMIN_PLACE_KEY) ?? null;
  } catch {
    // 무시
  }
  const section = findAdminSection(key ?? undefined);
  return teacherHref('admin', section?.key);
}
