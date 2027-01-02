import {
  addDoc,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDocs,
  updateDoc,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';
import { staffTitle } from '../lib/staffBirthdays';
import type { StaffBirthday, WithId } from '../types';
import { BATCH_LIMIT } from './students';

/** 호칭은 앞뒤 빈칸을 지우고, 비면 칸 자체를 두지 않는다(화면에서 "선생님"). 정해진 네 칸만 담는다. */
function clean(b: StaffBirthday): StaffBirthday {
  const title = staffTitle(b.title);
  return { name: b.name.trim(), birthday: b.birthday, lunar: b.lunar, ...(title ? { title } : {}) };
}

/** 관리자만. 선생님 생일 모두, 이름순. */
export async function listStaffBirthdays(db: Firestore): Promise<WithId<StaffBirthday>[]> {
  const snap = await getDocs(collection(db, 'staffBirthdays'));
  return snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as StaffBirthday) }))
    .sort((a, b) => a.name.localeCompare(b.name, 'ko'));
}

/**
 * 주보 「불러오기」와 인쇄용 주보가 쓴다. 이 목록을 읽을 권한이 없으면(규칙을 아직 배포하지 않았을 때) 빈 목록으로 본다
 * — 선생님 생일 때문에 학생 생일·출석 불러오기와 인쇄까지 멈추지 않게. 그 밖의 오류는 그대로 던진다.
 */
export async function listStaffBirthdaysIfAllowed(db: Firestore): Promise<WithId<StaffBirthday>[]> {
  try {
    return await listStaffBirthdays(db);
  } catch (e) {
    if ((e as { code?: unknown }).code === 'permission-denied') return [];
    throw e;
  }
}

/** 관리자. 새 문서 ID를 돌려준다. */
export async function createStaffBirthday(db: Firestore, b: StaffBirthday): Promise<string> {
  return (await addDoc(collection(db, 'staffBirthdays'), clean(b))).id;
}

export async function updateStaffBirthday(db: Firestore, id: string, b: StaffBirthday): Promise<void> {
  const next = clean(b);
  await updateDoc(doc(db, 'staffBirthdays', id), { ...next, title: next.title ?? deleteField() });
}

export async function deleteStaffBirthday(db: Firestore, id: string): Promise<void> {
  await deleteDoc(doc(db, 'staffBirthdays', id));
}

/** 관리자. 붙여 넣은 명단을 한꺼번에 더한다. */
export async function bulkCreateStaffBirthdays(db: Firestore, rows: StaffBirthday[]): Promise<void> {
  for (let i = 0; i < rows.length; i += BATCH_LIMIT) {
    const batch = writeBatch(db);
    for (const row of rows.slice(i, i + BATCH_LIMIT)) batch.set(doc(collection(db, 'staffBirthdays')), clean(row));
    await batch.commit();
  }
}
