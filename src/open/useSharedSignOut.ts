// 같은 기기의 다른 탭에서 관리자가 로그아웃하면 그 탭이 이 기기의 Firestore 캐시를 지우고, 그때 SDK 가 이 탭의
// Firestore 도 끝낸다(lib/firebase.ts 의 clearLocalCache). 그대로 두면 주보가 끝없이 "불러오는 중"이므로,
// 로그인이 사라진 것을 보면 이 탭을 스스로 새로 불러온다. 누구나 보는 화면은 로그인이 필요 없어서 그대로 다시 열린다.
import { onAuthStateChanged } from 'firebase/auth';
import { useEffect } from 'react';
import { auth } from '../lib/firebase';

export function useSharedSignOut(): void {
  useEffect(() => {
    let hadUser = false;
    return onAuthStateChanged(auth, (u) => {
      const google = !!u && !u.isAnonymous;
      if (hadUser && !google) {
        location.reload();
        return;
      }
      hadUser = google;
    });
  }, []);
}
