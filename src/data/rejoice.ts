import {
  collection, doc, getDoc, getDocs, limit, orderBy, query, runTransaction, serverTimestamp, where, type Firestore,
} from 'firebase/firestore';
import { cleanSongs, readSongs, sameSongs, type RejoiceSong, type RejoiceWeek } from '../lib/rejoice';

// 리조이스(docs/intent/rejoice-tab.md): rejoice/{주일 날짜}. 누구나 읽고 관리자만 쓴다.

/** 그 주일에 올린 곡. 없으면 빈 목록. */
export async function getRejoice(db: Firestore, dateId: string): Promise<RejoiceSong[]> {
  const snap = await getDoc(doc(db, 'rejoice', dateId));
  return snap.exists() ? readSongs(snap.data()) : [];
}

/**
 * 올린 주일들을 최근 것부터. upTo 를 주면 그 주일까지만 — 누구나 보는 탭은 미리 올린 다음 주일 것을 받지 않는다.
 * 읽을 곡이 하나도 없는 문서는 뺀다.
 */
export async function listRejoice(db: Firestore, { upTo, max = 60 }: { upTo?: string; max?: number } = {}): Promise<RejoiceWeek[]> {
  const col = collection(db, 'rejoice');
  const snap = await getDocs(upTo
    ? query(col, where('date', '<=', upTo), orderBy('date', 'desc'), limit(max))
    : query(col, orderBy('date', 'desc'), limit(max)));
  return snap.docs.map((d) => ({ date: d.id, songs: readSongs(d.data()) })).filter((w) => w.songs.length > 0);
}

/** 저장하려는데 그 사이 다른 분이 그 주일의 곡을 바꿔 두었다. now = 지금 저장되어 있는 곡. */
export class RejoiceChanged extends Error {
  readonly now: RejoiceSong[];
  constructor(now: RejoiceSong[]) {
    super('rejoice-changed');
    this.name = 'RejoiceChanged';
    this.now = now;
  }
}

/**
 * 관리자. 그 주일의 곡을 통째로 바꿔 저장한다. 곡이 하나도 없으면 문서를 지운다(「지난 찬양」에 빈 주일이 남지 않게).
 * seen = 이 화면이 읽어 온 곡. 저장되어 있는 곡이 그것과 다르면(그 사이 다른 분이 고쳤다) 덮어쓰지 않고 RejoiceChanged 를 던진다.
 */
export async function saveRejoice(
  db: Firestore, uid: string, dateId: string, songs: readonly RejoiceSong[], seen?: readonly RejoiceSong[],
): Promise<RejoiceSong[]> {
  const clean = cleanSongs(songs);
  const ref = doc(db, 'rejoice', dateId);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    const now = snap.exists() ? readSongs(snap.data()) : [];
    if (seen && !sameSongs(now, seen)) throw new RejoiceChanged(now);
    if (clean.length === 0) tx.delete(ref);
    else tx.set(ref, { date: dateId, songs: clean, updatedBy: uid, updatedAt: serverTimestamp() });
  });
  return clean;
}
