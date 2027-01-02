// 게시를 내린 주보를 이 기기가 다시 먼저 보여 주지 않게 하는 표시.
// 첫 화면은 지난번에 받아 둔 사본을 먼저 보여 준다(lib/staleFirst.ts). 게시를 내린 뒤 서버가 읽기를 거절하면
// Firestore 가 그 사본을 스스로 치우는 것을 에뮬레이터에서 확인했지만(2027-01-02), 그 동작에만 기대지 않으려고
// 서버가 「그 날의 게시된 주보는 없다」고 답하면 그 날짜를 적어 두고 다음부터 그 날짜의 사본은 건너뛴다.
// 적는 것은 날짜 하나뿐이다(이름·내용 없음). 다시 게시되면 지운다.
import type { KeyValueStorage } from './deviceData';

export const WITHDRAWN_BULLETIN_KEY = 'jdb:withdrawnBulletin';

function browserStorage(): KeyValueStorage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/** 이 날짜의 주보가 내려갔다고 서버가 답한 적이 있는가. 저장소가 막혀 있으면 알 수 없으므로 false. */
export function isWithdrawn(date: string, storage: KeyValueStorage | null = browserStorage()): boolean {
  try {
    return storage?.getItem(WITHDRAWN_BULLETIN_KEY) === date;
  } catch {
    return false;
  }
}

/** 서버 답을 적어 둔다: 게시된 주보가 없으면 그 날짜를 적고, 있으면 그 날짜의 표시를 지운다. */
export function noteBulletinAnswer(date: string, published: boolean, storage: KeyValueStorage | null = browserStorage()): void {
  try {
    if (!storage) return;
    if (!published) storage.setItem(WITHDRAWN_BULLETIN_KEY, date);
    else if (storage.getItem(WITHDRAWN_BULLETIN_KEY) === date) storage.removeItem(WITHDRAWN_BULLETIN_KEY);
  } catch {
    // 저장소가 막혀 있으면 넘어간다
  }
}
