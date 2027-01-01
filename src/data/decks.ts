import {
  Bytes, collection, deleteDoc, doc, getDoc, getDocs, orderBy, query, serverTimestamp, setDoc, updateDoc, where, writeBatch,
  type Firestore,
} from 'firebase/firestore';
import type { Deck, DeckKind, DeckMade, DeckSlide, InkBox, SlideMode, WithId } from '../types';

// 곡 보관함과 설교 자료(docs/intent/worship-screen.md). 모두 관리자만 읽고 쓴다 — 악보는 학생 화면에 나가지 않는다.
// 화면 그림은 한 장씩 decks/{id}/slides/{번호} 에 둔다(문서 하나는 1MiB 까지라서 한 장 = 한 문서).

/** 한 장의 그림이 넘지 않아야 하는 크기. 문서 한도(1MiB)에서 나머지 칸의 몫을 남긴다. */
export const SLIDE_MAX_BYTES = 950_000;
export const DECK_MAX_PAGES = 200;

export interface NewSlide { mode: SlideMode; w: number; h: number; bytes: Uint8Array }
export interface LoadedSlide { n: number; mode: SlideMode; w: number; h: number; bytes: Uint8Array }

function look(slides: readonly { mode: SlideMode }[]): Deck['look'] {
  const ink = slides.filter((s) => s.mode === 'ink').length;
  return ink === slides.length ? 'ink' : ink === 0 ? 'plain' : 'mixed';
}

/** 관리자. 그 종류의 자료 모두(올리다 멈춘 것도 함께 — 화면이 지우게 한다). */
export async function listDecks(db: Firestore, kind: DeckKind): Promise<WithId<Deck>[]> {
  const snap = await getDocs(query(collection(db, 'decks'), where('kind', '==', kind)));
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Deck) }));
}

export async function getDeck(db: Firestore, id: string): Promise<WithId<Deck> | null> {
  const snap = await getDoc(doc(db, 'decks', id));
  return snap.exists() ? { id: snap.id, ...(snap.data() as Deck) } : null;
}

/**
 * 관리자. 새 자료를 올린다: 먼저 「올리는 중」으로 문서를 만들고, 그림을 한 장씩 올린 뒤 「다 올림」으로 바꾼다.
 * 한 장이라도 실패하면 나머지 올리기를 멈추고 올린 것을 거둔다. 거두지도 못하면(연결이 끊김)
 * ready 가 false 인 채로 남아 화면에서 지울 수 있다.
 */
export async function createDeck(
  db: Firestore,
  uid: string,
  meta: { kind: DeckKind; title: string; date: string | null; made: DeckMade; box: InkBox | null },
  slides: readonly NewSlide[],
  onProgress?: (done: number, total: number) => void,
): Promise<string> {
  if (slides.length === 0) throw new Error('올릴 화면이 없어요');
  if (slides.length > DECK_MAX_PAGES) throw new Error(`한 번에 ${DECK_MAX_PAGES}장까지 올릴 수 있어요`);
  const big = slides.findIndex((s) => s.bytes.byteLength > SLIDE_MAX_BYTES);
  if (big >= 0) throw new Error(`${big + 1}번째 장이 너무 커요`);
  const ref = doc(collection(db, 'decks'));
  await setDoc(ref, {
    kind: meta.kind, title: meta.title, date: meta.date, pages: slides.length, look: look(slides), made: meta.made, box: meta.box,
    ready: false, createdBy: uid, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  });
  let done = 0;
  let failed = false;
  // 한 번에 셋씩: 하나씩 올리면 느리고, 한꺼번에 올리면 큰 그림들이 한 요청에 몰린다
  const queue = slides.map((s, n) => ({ s, n }));
  const workers = await Promise.allSettled([0, 1, 2].map(async () => {
    for (let item = queue.shift(); item && !failed; item = queue.shift()) {
      const { s, n } = item;
      try {
        await setDoc(doc(ref, 'slides', String(n)), { n, mode: s.mode, w: s.w, h: s.h, data: Bytes.fromUint8Array(s.bytes) });
      } catch (e) {
        failed = true; // 다른 줄도 지금 올리던 한 장만 마치고 멈춘다
        throw e;
      }
      onProgress?.(++done, slides.length);
    }
  }));
  const broken = workers.find((w) => w.status === 'rejected');
  try {
    if (broken) throw broken.reason;
    await updateDoc(ref, { ready: true, updatedAt: serverTimestamp() });
  } catch (e) {
    // 셋이 모두 멈춘 뒤에 거둔다: 지운 뒤에 올라오는 그림이 없다
    await deleteDeck(db, ref.id).catch(() => {});
    throw e;
  }
  return ref.id;
}

export async function renameDeck(db: Firestore, id: string, title: string): Promise<void> {
  await updateDoc(doc(db, 'decks', id), { title, updatedAt: serverTimestamp() });
}

/**
 * 관리자. 자료와 그 그림을 모두 지운다. 그림을 지우는 도중에 끊겨도 「다 올린 자료」로 남지 않게
 * 먼저 표시(ready)를 내린다 — 그러면 예배 화면이 띄우지 않고, 보관함에서 다시 지울 수 있다.
 */
export async function deleteDeck(db: Firestore, id: string): Promise<void> {
  const ref = doc(db, 'decks', id);
  // 이미 없는 자료면 남은 그림만 치운다
  if ((await getDoc(ref)).exists()) await updateDoc(ref, { ready: false, updatedAt: serverTimestamp() });
  const slides = await getDocs(collection(ref, 'slides'));
  for (let i = 0; i < slides.docs.length; i += 100) {
    const batch = writeBatch(db);
    for (const d of slides.docs.slice(i, i + 100)) batch.delete(d.ref);
    await batch.commit();
  }
  await deleteDoc(ref);
}

/** 관리자. 그 자료의 화면 그림을 차례대로. */
export async function getSlides(db: Firestore, id: string): Promise<LoadedSlide[]> {
  const snap = await getDocs(query(collection(db, 'decks', id, 'slides'), orderBy('n')));
  return snap.docs.map((d) => {
    const s = d.data() as DeckSlide;
    return { n: s.n, mode: s.mode, w: s.w, h: s.h, bytes: s.data.toUint8Array() };
  });
}
