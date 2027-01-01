// 앱 전용 Firebase 초기화. data/* 함수는 이 파일을 import 하지 않고 db·auth 를 인자로 받는다
// (tests/ 에서 import 하면 실제 프로젝트나 에뮬레이터에 붙으므로 금지).
import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  browserPopupRedirectResolver,
  connectAuthEmulator,
  getAuth,
  initializeAuth,
  inMemoryPersistence,
  type Auth,
} from 'firebase/auth';
import {
  clearIndexedDbPersistence,
  connectFirestoreEmulator,
  initializeFirestore,
  memoryLocalCache,
  persistentLocalCache,
  persistentMultipleTabManager,
  terminate,
  waitForPendingWrites,
  type Firestore,
} from 'firebase/firestore';
import { clearDeviceData } from './deviceData';
import { USING_EMULATOR } from './env';

export { USING_EMULATOR };

const env = import.meta.env;

export const app = initializeApp(
  USING_EMULATOR
    ? { apiKey: 'demo-api-key', authDomain: 'demo-jungdeungbu.firebaseapp.com', projectId: 'demo-jungdeungbu' }
    : {
        apiKey: env.VITE_FIREBASE_API_KEY,
        authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
        projectId: env.VITE_FIREBASE_PROJECT_ID,
        storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
        messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
        appId: env.VITE_FIREBASE_APP_ID,
      },
);

export const auth = getAuth(app);

export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
});

if (USING_EMULATOR) {
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
}

let postboxApp: FirebaseApp | undefined;
let postbox: Firestore | undefined;
let postboxLogin: Auth | undefined;

/**
 * 기도 제목을 보낼 때만 쓰는 로그인. 앱의 로그인(auth)과 따로이고 메모리에만 둔다:
 * - 학생이 Google 계정으로 로그인해도 관리자 화면 쪽 로그인 상태는 바뀌지 않는다.
 * - 화면을 닫거나 새로 불러오면 사라진다. 같은 기기를 쓰는 다음 사람에게 앞사람의 계정이 이 앱에는 남지 않는다
 *   (부르는 쪽은 보낸 뒤와 창을 닫을 때 바로 로그아웃도 한다). 브라우저의 Google 로그인 자체는 앱이 거둘 수 없다.
 * 로그인 창은 누른 그 자리에서 열려야 브라우저가 막지 않으므로, 기도 제목 창을 열 때 미리 만들어 둔다.
 */
export function postboxAuth(): Auth {
  if (!postboxLogin) {
    postboxApp ??= initializeApp(app.options, 'postbox');
    postboxLogin = initializeAuth(postboxApp, {
      persistence: inMemoryPersistence,
      popupRedirectResolver: browserPopupRedirectResolver,
    });
    if (USING_EMULATOR) connectAuthEmulator(postboxLogin, 'http://127.0.0.1:9099', { disableWarnings: true });
  }
  return postboxLogin;
}

/**
 * 기도 제목 보내기 전용 통로. 보낸 글이 이 기기에 남지 않게, 디스크 캐시(IndexedDB) 없이 메모리만 쓰는
 * 따로 연 Firestore 다. 기본 db 로 보내면 SDK 가 방금 쓴 문서(이름·글)를 오프라인 캐시에 넣어 두어서,
 * 같은 기기를 쓰는 다음 사람이 꺼내 볼 수 있다. 로그인은 postboxAuth 의 것을 쓴다(앱의 로그인과 따로).
 * 기도 탭을 연 사람만 쓰므로 처음 보낼 때 만든다.
 * **디스크에 대기열이 없으므로 화면을 닫으면 아직 닿지 않은 글은 사라진다** — 그래서 부르는 쪽(기도 탭)은
 * 오프라인이면 보내지 않고, 오래 걸리면 discardPostbox 로 버린 뒤 다시 누르게 한다.
 */
export function postboxDb(): Firestore {
  if (!postbox) {
    postboxAuth(); // 같은 통로의 로그인을 먼저 만들어 둔다(보내는 글에 그 계정이 따라간다)
    postboxApp ??= initializeApp(app.options, 'postbox');
    postbox = initializeFirestore(postboxApp, { localCache: memoryLocalCache() });
    if (USING_EMULATOR) connectFirestoreEmulator(postbox, '127.0.0.1', 8080);
  }
  return postbox;
}

/** 닿지 못한 채 기다리는 기도 글을 버린다(뒤늦게 닿아 같은 글이 두 번 들어가지 않게). 다음에 보낼 때 통로를 새로 연다. */
export async function discardPostbox(): Promise<void> {
  const old = postbox;
  postbox = undefined;
  if (old) await terminate(old).catch(() => undefined);
}

/**
 * 이 기기에 남은 흔적을 지운다: 예전 앱이 남긴 학생 링크(jdb:lastStudentToken), 편집 임시본(jdb:draft:*), Firestore 오프라인 캐시(IndexedDB).
 * 교회 공용 기기에서 선생님이 로그아웃한 뒤 학생 명단·기도 제목이 남지 않게. 지운 뒤 db 는 더 쓸 수 없으므로
 * 부른 쪽이 화면을 새로 불러와야 한다. 같은 기기에 다른 탭이 열려 있어도 지우기는 성공하고, 그때 SDK 가 그 탭들의
 * Firestore 도 끝낸다(다시 쓸 수 없음) — 그래서 그 탭들은 계정이 사라진 것을 보고 스스로 새로 불러온다
 * (useAuthRole). 지우기가 다른 이유로 실패하면 조용히 넘어간다.
 * **오프라인 쓰기 대기열도 함께 지워지므로**, 부르기 전에 flushPendingWrites 로 서버에 닿았는지 확인한다.
 */
export async function clearLocalCache(): Promise<void> {
  await clearDeviceData(async () => {
    await terminate(db);
    await clearIndexedDbPersistence(db);
  });
}

/**
 * 아직 서버에 닿지 않은 쓰기(오프라인에서 찍은 출석 등)가 모두 닿을 때까지 기다린다. timeoutMs 안에 끝나지 않거나
 * 확인이 실패하면 'timeout' — 이때 캐시를 지우면 그 쓰기를 잃는다.
 */
export async function flushPendingWrites(timeoutMs: number): Promise<'flushed' | 'timeout'> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<'timeout'>((resolve) => { timer = setTimeout(() => resolve('timeout'), timeoutMs); });
  try {
    return await Promise.race([
      waitForPendingWrites(db).then(() => 'flushed' as const, () => 'timeout' as const),
      timeout,
    ]);
  } finally {
    clearTimeout(timer);
  }
}
