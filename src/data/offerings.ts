import { doc, getDoc, serverTimestamp, writeBatch, type Firestore } from 'firebase/firestore';
import { hasOfferingNames, pickOfferings } from '../lib/bulletin';
import { shiftDateId } from '../lib/dates';
import type { OfferingNames, PublicOfferings } from '../types';

// 헌금하신 분 이름(docs/intent/four-faces-and-records.md). 원본은 관리자만 읽는 offerings/{주일 날짜},
// 누구나 보는 것은 그다음 주 주보의 members/main 에 복사된 이름이다. 금액은 어디에도 두지 않는다.

/** 관리자. 그 주일에 적어 둔 명단. 없으면 null. */
export async function getOfferings(db: Firestore, dateId: string): Promise<OfferingNames | null> {
  const snap = await getDoc(doc(db, 'offerings', dateId));
  return snap.exists() ? pickOfferings(snap.data() as Partial<OfferingNames>) : null;
}

/** 관리자. 주보에 실을 모양으로: 이름이 하나도 없으면 null. */
export async function offeringsForBulletin(db: Firestore, bulletinDate: string): Promise<PublicOfferings | null> {
  const sunday = shiftDateId(bulletinDate, -7);
  const names = await getOfferings(db, sunday);
  return names && hasOfferingNames(names) ? { sunday, ...names } : null;
}

/**
 * 관리자. 그 주일의 명단을 저장한다. 그다음 주 주보가 이미 게시되어 있으면 그 주보의 「하나님께 드린 예물」도
 * 한 배치로 함께 바꾼다 — 다시 옮겨 적거나 다시 게시하지 않아도 되게. 게시 전이면 게시할 때 실린다.
 * 반환: 게시된 주보에도 실었으면 그 주보 날짜, 아니면 null.
 */
export async function saveOfferings(
  db: Firestore,
  uid: string,
  dateId: string,
  names: OfferingNames,
): Promise<string | null> {
  const clean = pickOfferings(names);
  const bulletinDate = shiftDateId(dateId, 7);
  const bulletin = await getDoc(doc(db, 'bulletins', bulletinDate));
  const published = bulletin.exists() && bulletin.data().published === true;

  const batch = writeBatch(db);
  batch.set(doc(db, 'offerings', dateId), { date: dateId, ...clean, updatedBy: uid, updatedAt: serverTimestamp() });
  if (published) {
    const offerings: PublicOfferings | null = hasOfferingNames(clean) ? { sunday: dateId, ...clean } : null;
    batch.set(doc(db, 'bulletins', bulletinDate, 'members', 'main'), { offerings }, { merge: true });
  }
  await batch.commit();
  return published ? bulletinDate : null;
}
