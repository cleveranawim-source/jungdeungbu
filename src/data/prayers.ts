import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  where,
  writeBatch,
  type Firestore,
  type QuerySnapshot,
} from 'firebase/firestore';
import type { InboxPrayer, Prayer, PrayerReader, WithId } from '../types';

export const PRAYER_NAME_MAX = 20;
export const PRAYER_TEXT_MAX = 500;

/**
 * Google 계정으로 로그인한 사람이면 누구나. 기도함에 한 건 넣는다. 보낸 사람도 다시 읽지 못한다(읽기는 기도 읽는 사람만).
 * 앱에서는 기기에 캐시도 로그인도 남기지 않는 통로(lib/firebase 의 postboxDb·postboxAuth)로 부른다.
 * email 은 로그인한 계정의 이메일 그대로여야 하고(규칙이 토큰과 맞춰 본다), 이름은 한 글자 이상이어야 한다.
 */
export async function sendPrayer(db: Firestore, p: { name: string; email: string; text: string }): Promise<void> {
  await addDoc(collection(db, 'prayerInbox'), {
    name: p.name.trim().slice(0, PRAYER_NAME_MAX),
    email: p.email,
    text: p.text.trim().slice(0, PRAYER_TEXT_MAX),
    createdAt: serverTimestamp(),
  });
}

/** 기도 읽는 사람만. 최신순 최대 200개. */
export async function listInboxPrayers(db: Firestore): Promise<WithId<InboxPrayer>[]> {
  const snap = await getDocs(query(collection(db, 'prayerInbox'), orderBy('createdAt', 'desc'), limit(200)));
  return snap.docs.map((d) => ({ id: d.id, ...(d.data({ serverTimestamps: 'estimate' }) as InboxPrayer) }));
}

/**
 * 기도 읽는 사람만. cutoff 보다 먼저 온 글(과 함께 받은 이메일)을 지우고, 지운 개수를 돌려준다.
 * 보관 기간은 lib/prayerRetention. cutoff 는 서버 시각으로 셈한 것을 넘긴다(lib/serverTime).
 * 한 번에 200개까지 — 더 있으면 다음에 열 때 이어서 지운다.
 */
export async function purgeInboxPrayersBefore(db: Firestore, cutoff: Date): Promise<number> {
  const old = await getDocs(
    query(collection(db, 'prayerInbox'), where('createdAt', '<', Timestamp.fromDate(cutoff)), limit(200)),
  );
  if (old.empty) return 0;
  const batch = writeBatch(db);
  for (const d of old.docs) batch.delete(d.ref);
  await batch.commit();
  return old.size;
}

/** 기도 읽는 사람만. */
export async function deleteInboxPrayer(db: Firestore, id: string): Promise<void> {
  await deleteDoc(doc(db, 'prayerInbox', id));
}

/** 관리자. 기도 읽는 사람이 정해졌으면 그 사람, 아니면 null. */
export async function getPrayerReader(db: Firestore): Promise<PrayerReader | null> {
  const snap = await getDoc(doc(db, 'roles', 'prayerReader'));
  return snap.exists() ? (snap.data() as PrayerReader) : null;
}

/**
 * 관리자. 아직 아무도 없을 때 자기 자신을 기도 읽는 사람으로 정한다. 이미 있으면 규칙이 거절한다
 * (한 번 정하면 앱에서 바꿀 수 없다).
 */
export async function claimPrayerReader(db: Firestore, uid: string, name: string): Promise<void> {
  await setDoc(doc(db, 'roles', 'prayerReader'), { uid, name: name.slice(0, 40) });
}

// ---------- 예전 기도 글(개인 링크 시절). 새로 쓰지 못하고, 기도 읽는 사람만 읽고 지운다. ----------

const toPrayers = (snap: QuerySnapshot): WithId<Prayer>[] =>
  snap.docs.map((d) => ({ id: d.id, ...(d.data({ serverTimestamps: 'estimate' }) as Prayer) }));

/** 예전 「우리 반 기도」. 최신순 최대 50개. */
export async function listClassPrayers(db: Firestore, classId: string): Promise<WithId<Prayer>[]> {
  const snap = await getDocs(
    query(collection(db, 'classes', classId, 'prayers'), orderBy('createdAt', 'desc'), limit(50)),
  );
  return toPrayers(snap);
}

/** 예전 「선생님께만」 기도 전부. 최신순 최대 200개. */
export async function listPrivatePrayers(db: Firestore): Promise<WithId<Prayer>[]> {
  const snap = await getDocs(query(collection(db, 'prayers'), orderBy('createdAt', 'desc'), limit(200)));
  return toPrayers(snap);
}

export async function deleteClassPrayer(db: Firestore, classId: string, id: string): Promise<void> {
  await deleteDoc(doc(db, 'classes', classId, 'prayers', id));
}

export async function deletePrivatePrayer(db: Firestore, id: string): Promise<void> {
  await deleteDoc(doc(db, 'prayers', id));
}
