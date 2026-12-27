import { doc, getDoc, runTransaction, serverTimestamp, type DocumentSnapshot, type Firestore } from 'firebase/firestore';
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

/** 주보에 싣는 예물은 주보 날짜의 한 주 전 주일 것이다. */
export const offeringSundayFor = (bulletinDate: string): string => shiftDateId(bulletinDate, -7);

/** 원본 문서를 주보에 실을 모양으로: 이름이 하나도 없으면 null. */
export function publicOfferingsFrom(sunday: string, snap: DocumentSnapshot): PublicOfferings | null {
  const names = snap.exists() ? pickOfferings(snap.data() as Partial<OfferingNames>) : null;
  return names && hasOfferingNames(names) ? { sunday, ...names } : null;
}

/** 관리자. 주보에 실을 모양으로: 이름이 하나도 없으면 null. */
export async function offeringsForBulletin(db: Firestore, bulletinDate: string): Promise<PublicOfferings | null> {
  const sunday = offeringSundayFor(bulletinDate);
  return publicOfferingsFrom(sunday, await getDoc(doc(db, 'offerings', sunday)));
}

/**
 * 관리자. 그 주일의 명단을 저장한다. 그다음 주 주보가 이미 게시되어 있으면 그 주보의 「하나님께 드린 예물」도
 * 함께 바꾼다 — 다시 옮겨 적거나 다시 게시하지 않아도 되게. 게시 전이면 게시할 때 실린다.
 * 「게시되어 있는가」를 읽는 것과 쓰는 것을 한 트랜잭션으로 묶는다: 그 사이에 주보가 게시되면 다시 읽고 쓴다
 * (publishBulletin 도 원본을 트랜잭션으로 읽으므로, 둘이 겹쳐도 원본과 공개 명단이 달라지지 않는다).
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
  return runTransaction(db, async (tx) => {
    const bulletin = await tx.get(doc(db, 'bulletins', bulletinDate));
    const published = bulletin.exists() && bulletin.data().published === true;
    tx.set(doc(db, 'offerings', dateId), { date: dateId, ...clean, updatedBy: uid, updatedAt: serverTimestamp() });
    if (published) {
      const offerings: PublicOfferings | null = hasOfferingNames(clean) ? { sunday: dateId, ...clean } : null;
      tx.set(doc(db, 'bulletins', bulletinDate, 'members', 'main'), { offerings }, { merge: true });
    }
    return published ? bulletinDate : null;
  });
}
