import { deleteDoc, doc, getDoc, runTransaction, serverTimestamp, setDoc, updateDoc, type Firestore } from 'firebase/firestore';
import { normalizeBulletin, publicAttendance, publicMembers, publicRoster } from './content';
import { offeringSundayFor, publicOfferingsFrom } from './offerings';
import type {
  Bulletin,
  BulletinContent,
  BulletinDraft,
  BulletinForEdit,
  BulletinMembers,
} from '../types';

// 저장 약속: "초안 저장"은 학생이 보는 주보(bulletins)를 건드리지 않고, "게시"가 게시본을 바꾸며,
// "게시 내리기"는 따로 있다. 초안은 관리자만 읽는 bulletinDrafts/{날짜}.

const EMPTY_MEMBERS = (): BulletinMembers => ({ newFriends: [], birthdays: [], roster: null });

/**
 * 정해진 칸만 골라 BulletinContent 를 만든다. 넓은 객체(Bulletin 전체, 폼 상태의 덤)가 와도 낯선 칸이
 * 초안에 실려 나중에 게시 규칙(hasOnly)에서 막히는 일이 없게. 출석은 이름·인원만 남긴다(반 ID 금지).
 */
function pickContent(c: BulletinContent): BulletinContent {
  return {
    date: c.date,
    order: c.order,
    hymns: c.hymns,
    scripture: c.scripture,
    sermonTitle: c.sermonTitle,
    issue: c.issue,
    leader: c.leader,
    opening: c.opening,
    nextServers: c.nextServers,
    attendance: publicAttendance(c.attendance),
  };
}

/** 저장된 문서(옛 모양 포함)를 빈 칸 채워 편집용 내용으로. */
const toContent = (b: Partial<Bulletin> & Pick<Bulletin, 'date'>): BulletinContent => pickContent(normalizeBulletin(b));

// 헌금 명단(offerings)은 편집 폼에 두지 않는다: 게시할 때 「드린 예물」의 원본에서 새로 읽어 싣는다.
const readMembers = (data: unknown): BulletinMembers => {
  const m = (data ?? {}) as Partial<BulletinMembers>;
  return { newFriends: m.newFriends ?? [], birthdays: m.birthdays ?? [], roster: publicRoster(m.roster) };
};

const estimate = { serverTimestamps: 'estimate' } as const;

/** 관리자. 편집기를 열 때 읽는다 — 초안이 있으면 초안, 없으면 게시본(또는 예전 임시저장 문서). 아무것도 쓰지 않는다. */
export async function loadBulletinForEdit(db: Firestore, dateId: string): Promise<BulletinForEdit> {
  const [draftSnap, bulletinSnap] = await Promise.all([
    getDoc(doc(db, 'bulletinDrafts', dateId)),
    getDoc(doc(db, 'bulletins', dateId)),
  ]);
  const bulletin = bulletinSnap.exists() ? (bulletinSnap.data(estimate) as Bulletin) : null;
  const isPublished = bulletin?.published === true;
  const publishedAt = isPublished ? (bulletin!.updatedAt ?? null) : null;

  if (draftSnap.exists()) {
    const d = draftSnap.data(estimate) as BulletinDraft;
    return {
      status: isPublished ? 'published-with-draft' : 'draft',
      content: toContent({ ...d.bulletin, date: dateId }),
      members: readMembers(d.members),
      draftSavedAt: d.updatedAt ?? null,
      publishedAt,
    };
  }
  if (!bulletin) {
    return { status: 'new', content: null, members: EMPTY_MEMBERS(), draftSavedAt: null, publishedAt: null };
  }
  const membersSnap = await getDoc(doc(db, 'bulletins', dateId, 'members', 'main'));
  return {
    status: isPublished ? 'published' : 'draft',
    content: toContent({ ...bulletin, date: dateId }),
    members: readMembers(membersSnap.exists() ? membersSnap.data() : null),
    draftSavedAt: null,
    publishedAt,
  };
}

/** 관리자. bulletinDrafts/{날짜} 한 문서만 쓴다 — 게시본과 그 members 는 그대로. */
export async function saveBulletinDraft(
  db: Firestore,
  uid: string,
  content: BulletinContent,
  members: BulletinMembers,
): Promise<void> {
  await setDoc(doc(db, 'bulletinDrafts', content.date), {
    date: content.date,
    bulletin: pickContent(content),
    members: { ...publicMembers(members), offerings: null },
    updatedBy: uid,
    updatedAt: serverTimestamp(),
  });
}

/**
 * 관리자. 한 트랜잭션: 게시본 교체 + members 교체 + 초안 삭제 — 일부만 반영되는 일이 없게.
 * 「하나님께 드린 예물」은 넘겨받은 값이 아니라 지난주일에 적어 둔 원본(offerings/{날짜-7})을 같은 트랜잭션에서
 * 읽어 싣는다 — 읽고 쓰는 사이에 누가 원본을 고치면 다시 읽으므로 원본과 공개 명단이 달라지지 않는다.
 */
export async function publishBulletin(
  db: Firestore,
  uid: string,
  content: BulletinContent,
  members: BulletinMembers,
): Promise<void> {
  const sunday = offeringSundayFor(content.date);
  await runTransaction(db, async (tx) => {
    const offerings = publicOfferingsFrom(sunday, await tx.get(doc(db, 'offerings', sunday)));
    tx.set(doc(db, 'bulletins', content.date), {
      ...pickContent(content),
      published: true,
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });
    tx.set(doc(db, 'bulletins', content.date, 'members', 'main'), publicMembers({ ...members, offerings }));
    tx.delete(doc(db, 'bulletinDrafts', content.date));
  });
}

/** 관리자. 게시본의 published 만 false 로 — 내용과 members 는 남는다(규칙상 학생은 둘 다 못 읽게 된다). */
export async function unpublishBulletin(db: Firestore, uid: string, dateId: string): Promise<void> {
  await updateDoc(doc(db, 'bulletins', dateId), { published: false, updatedBy: uid, updatedAt: serverTimestamp() });
}

/** 관리자. 초안 문서만 지운다 — 편집기는 게시본으로 돌아간다. */
export async function discardBulletinDraft(db: Firestore, dateId: string): Promise<void> {
  await deleteDoc(doc(db, 'bulletinDrafts', dateId));
}
