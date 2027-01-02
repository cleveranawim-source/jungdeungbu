// 공용 기기에서 로그아웃할 때 이 기기에 남은 흔적을 지운다:
// 예전 앱이 남긴 학생 링크(jdb:lastStudentToken), 편집 임시본(sessionStorage 의 jdb:draft:* — 주보 임시본에는
// 새 친구 이름·생일·반별 명단이 들어 있다), 관리자로 들어왔다는 표시와 돌아갈 관리 화면, Firestore 오프라인 캐시.
// Firestore 를 직접 부르지 않고 지우는 일을 받아서 단위 시험할 수 있게 둔다(실제 연결은 lib/firebase.ts 의 clearLocalCache).

/** 예전 앱(개인 링크 시절)이 이 기기에 적어 둔 학생 링크. 이제 쓰지 않으므로 보이면 지운다. */
export const LEGACY_STUDENT_TOKEN_KEY = 'jdb:lastStudentToken';

export type KeyValueStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** 이 기기에 오래 남는 저장소(localStorage). 막혀 있으면 null. */
export function browserStorage(): KeyValueStorage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/** 저장소가 막혀 있으면(사파리 개인 정보 보호 등) 조용히 넘어간다. */
export function clearLegacyStudentLink(storage: KeyValueStorage | null = browserStorage()): void {
  try {
    storage?.removeItem(LEGACY_STUDENT_TOKEN_KEY);
  } catch {
    // 무시
  }
}

/** 편집 화면(주보·설교)이 sessionStorage 에 적어 두는 임시본 키의 앞부분 */
export const DRAFT_STORE_PREFIX = 'jdb:draft:';

export type KeyListStorage = Pick<Storage, 'key' | 'removeItem'> & { readonly length: number };

/** 이 탭을 닫으면 사라지는 저장소(sessionStorage). 막혀 있으면 null. */
export function browserSession(): Storage | null {
  try {
    return typeof sessionStorage === 'undefined' ? null : sessionStorage;
  } catch {
    return null;
  }
}

/** sessionStorage 의 편집 임시본을 모두 지운다. 저장소가 막혀 있으면 조용히 넘어간다. */
export function clearEditorDrafts(session: KeyListStorage | null = browserSession()): void {
  try {
    if (!session) return;
    const keys: string[] = [];
    for (let i = 0; i < session.length; i++) {
      const k = session.key(i);
      if (k?.startsWith(DRAFT_STORE_PREFIX)) keys.push(k);
    }
    for (const k of keys) session.removeItem(k);
  } catch {
    // 무시
  }
}

/**
 * 이 기기에서 관리자로 들어온 계정(uid). 누구나 보는 화면이 「관리로 돌아가기」를 보일지 정하는 데만 쓴다
 * (admin/studentView.ts). 권한과는 무관하다 — 관리 화면은 들어갈 때마다 서버에서 다시 확인한다.
 */
export const ADMIN_MARK_KEY = 'jdb:adminUid';
/** 마지막에 있던 관리 화면의 이름(sessionStorage). 「관리로 돌아가기」가 돌아올 곳. */
export const ADMIN_PLACE_KEY = 'jdb:adminPlace';

/** 관리자 표시와 돌아갈 곳을 지운다. 저장소가 막혀 있으면 조용히 넘어간다. */
export function clearAdminReturn(
  storage: Pick<Storage, 'removeItem'> | null = browserStorage(),
  session: Pick<Storage, 'removeItem'> | null = browserSession(),
): void {
  try {
    storage?.removeItem(ADMIN_MARK_KEY);
  } catch {
    // 무시
  }
  try {
    session?.removeItem(ADMIN_PLACE_KEY);
  } catch {
    // 무시
  }
}

export async function clearDeviceData(
  clearFirestoreCache: () => Promise<void>,
  storage?: KeyValueStorage | null,
  session?: KeyListStorage | null,
): Promise<void> {
  clearLegacyStudentLink(storage);
  clearEditorDrafts(session);
  clearAdminReturn(storage, session);
  try {
    await clearFirestoreCache();
  } catch {
    // 지우지 못해도(다른 탭이 열려 있음 등) 로그아웃은 이어 간다
  }
}
