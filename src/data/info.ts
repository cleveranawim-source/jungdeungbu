import { doc, writeBatch, type Firestore } from 'firebase/firestore';
import { EMPTY_CHURCH_INFO, type ChurchInfo, type MemberInfo } from '../types';
import { isPermissionDenied } from './errors';
import { readDoc, type ReadFrom } from './read';

// 이름·전화번호가 든 memberInfo 는 settings 와 따로 잠가 둔다(settings 는 누구나 읽는다).
const CHURCH_PATH = 'settings/info';
const MEMBER_PATH = 'memberInfo/main';

/** 공개 안내. 문서가 없거나 칸이 빠져 있어도 빈 값으로 메워 돌려준다. */
export async function getChurchInfo(db: Firestore, from?: ReadFrom): Promise<ChurchInfo> {
  const snap = await readDoc(doc(db, CHURCH_PATH), from);
  const raw = (snap.exists() ? snap.data() : {}) as Partial<ChurchInfo>;
  const e = EMPTY_CHURCH_INFO;
  return {
    motto: { ...e.motto, ...raw.motto },
    etiquette: raw.etiquette ?? [...e.etiquette],
    place: { ...e.place, ...raw.place },
    churchPhone: raw.churchPhone ?? e.churchPhone,
  };
}

/** 섬기는 분·연락처. 없거나 볼 권한이 없으면(로그인 없음) null. */
export async function getMemberInfo(db: Firestore, from?: ReadFrom): Promise<MemberInfo | null> {
  try {
    const snap = await readDoc(doc(db, MEMBER_PATH), from);
    return snap.exists() ? (snap.data() as MemberInfo) : null;
  } catch (e) {
    if (isPermissionDenied(e)) return null;
    throw e;
  }
}

/**
 * 관리자. 공개 안내와 이름·번호를 한 배치로 쓴다 — 한쪽만 저장되는 일이 없게(하나라도 거절되면 둘 다 안 쓰인다).
 */
export async function saveInfo(db: Firestore, church: ChurchInfo, members: MemberInfo): Promise<void> {
  const batch = writeBatch(db);
  batch.set(doc(db, CHURCH_PATH), church);
  batch.set(doc(db, MEMBER_PATH), members);
  await batch.commit();
}
