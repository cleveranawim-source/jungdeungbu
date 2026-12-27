import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Firestore,
  type QueryConstraint,
} from 'firebase/firestore';
import { newToken } from '../lib/token';
import type { Student, WithId } from '../types';

/** 한 배치 500 쓰기 한도보다 조금 작게. */
export const BATCH_LIMIT = 490;

type NewStudent = { name: string; classId: string; birthday: string | null; newcomer?: boolean };

const studentRef = (db: Firestore, token: string) => doc(db, 'students', token);

const freshStudent = (data: NewStudent): Student => ({
  name: data.name,
  classId: data.classId,
  birthday: data.birthday,
  active: true,
  streak: 0,
  lastPresent: null,
  ...(data.newcomer === true ? { newcomer: true } : {}),
});

/** 관리자만. 학생 문서(명단에서 뺀 학생도 그대로). 없으면 null. */
export async function getStudent(db: Firestore, token: string): Promise<Student | null> {
  const snap = await getDoc(studentRef(db, token));
  return snap.exists() ? (snap.data() as Student) : null;
}

/** 관리자만. 활성 학생, classId를 주면 그 반만. 이름순. */
export async function listStudents(db: Firestore, classId?: string): Promise<WithId<Student>[]> {
  const constraints: QueryConstraint[] = [where('active', '==', true)];
  if (classId !== undefined) constraints.push(where('classId', '==', classId));
  const snap = await getDocs(query(collection(db, 'students'), ...constraints));
  return snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Student) }))
    .sort((a, b) => a.name.localeCompare(b.name, 'ko'));
}

/** 관리자. 새 학생 문서 ID를 돌려준다. */
export async function createStudent(db: Firestore, data: NewStudent): Promise<string> {
  const token = newToken();
  await setDoc(studentRef(db, token), freshStudent(data));
  return token;
}

export async function updateStudent(db: Firestore, token: string, patch: Partial<Student>): Promise<void> {
  await updateDoc(studentRef(db, token), patch);
}

export async function deactivateStudent(db: Firestore, token: string): Promise<void> {
  await updateDoc(studentRef(db, token), { active: false });
}

/** 관리자. 일괄 등록. rows 순서대로 새 토큰을 돌려준다. */
export async function bulkCreateStudents(db: Firestore, rows: NewStudent[]): Promise<string[]> {
  const tokens = rows.map(() => newToken());
  for (let i = 0; i < rows.length; i += BATCH_LIMIT) {
    const batch = writeBatch(db);
    rows.slice(i, i + BATCH_LIMIT).forEach((row, j) => batch.set(studentRef(db, tokens[i + j]), freshStudent(row)));
    await batch.commit();
  }
  return tokens;
}
