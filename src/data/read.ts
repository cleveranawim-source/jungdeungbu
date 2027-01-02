import {
  getDoc,
  getDocFromCache,
  getDocs,
  getDocsFromCache,
  type DocumentData,
  type DocumentReference,
  type DocumentSnapshot,
  type Query,
  type QuerySnapshot,
} from 'firebase/firestore';

/**
 * 어디서 읽을지. 'server' 는 늘 하던 대로(서버 답을 기다리고, 오프라인이면 SDK 가 이 기기의 사본을 준다).
 * 'device' 는 서버에 묻지 않고 이 기기에 남아 있는 지난 사본만 읽는다 — 첫 화면을 바로 채우는 데만 쓴다.
 * 이 기기가 그 문서를 읽은 적이 없으면 'device' 읽기는 실패한다(던진다).
 */
export type ReadFrom = 'server' | 'device';

export function readDoc<T = DocumentData>(ref: DocumentReference<T>, from: ReadFrom = 'server'): Promise<DocumentSnapshot<T>> {
  return from === 'device' ? getDocFromCache(ref) : getDoc(ref);
}

export function readDocs<T = DocumentData>(q: Query<T>, from: ReadFrom = 'server'): Promise<QuerySnapshot<T>> {
  return from === 'device' ? getDocsFromCache(q) : getDocs(q);
}
