import { useEffect, useState, useSyncExternalStore } from 'react';
import { parseHash } from './router';
import { Icon } from '../ui/icons';
import s from './OfflineBar.module.css';

function subscribe(cb: () => void) {
  window.addEventListener('online', cb);
  window.addEventListener('offline', cb);
  return () => {
    window.removeEventListener('online', cb);
    window.removeEventListener('offline', cb);
  };
}
const getOnline = () => navigator.onLine;
const getServerOnline = () => true;

export function useOnline(): boolean {
  return useSyncExternalStore(subscribe, getOnline, getServerOnline);
}

// 새로고침 전이나 다른 탭에서 대기열에 들어간 쓰기도 확인한다.
// 오프라인일 때만 확인하고, 앞 요청이 끝나기 전에는 새 대기 요청을 쌓지 않는다.
function useQueuedWrites(enabled: boolean) {
  const [pending, setPending] = useState(false);
  useEffect(() => {
    if (!enabled) {
      setPending(false);
      return;
    }
    let stopped = false;
    let timer: number;
    async function check() {
      timer = window.setTimeout(() => setPending(true), 200);
      try {
        // 오프라인일 때만 불러온다. 이 파일을 거쳐 가는 Toast 를 Firebase 설정 없이도 쓸 수 있게(단위 시험·CI).
        const [{ waitForPendingWrites }, { db }] = await Promise.all([
          import('firebase/firestore'),
          import('../lib/firebase'),
        ]);
        await waitForPendingWrites(db);
        if (!stopped) setPending(false);
      } catch {
        // 확인할 수 없으면 같은 내용을 다시 누르지 않도록 저장 대기로 안내한다.
        if (!stopped) setPending(true);
      } finally {
        if (!stopped) {
          window.clearTimeout(timer);
          timer = window.setTimeout(check, 1000);
        }
      }
    }
    void check();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [enabled]);
  return enabled && pending;
}

/** 연결이 끊기면 화면 맨 위에 붙는 띠. 연결되면 사라진다. */
export function OfflineBar({ saving }: { saving: boolean }) {
  const online = useOnline();
  const route = parseHash(location.hash);
  // 학생 읽기 화면의 익명 세션 등록을 학생이 저장한 글로 오인하지 않는다.
  const canWrite = route.kind === 'teacher' || (route.kind === 'student' && route.tab === 'prayer');
  const queued = useQueuedWrites(!online && canWrite && !saving);
  // 알림 영역(role=status)은 늘 두고 안의 띠만 넣고 빼야 화면 읽기가 바뀜을 읽어 준다.
  return (
    <div role="status" className={online ? undefined : s.sticky}>
      {!online && (
        <div className={s.bar}>
          <Icon name="offline" size={18} />
          지금은 오프라인이에요{(saving || queued) && '. 연결되면 저장돼요'}
        </div>
      )}
    </div>
  );
}
