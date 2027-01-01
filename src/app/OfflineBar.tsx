import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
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
  // 쓰는 화면은 관리자 쪽과 기도 보내기뿐이다.
  const canWrite = route.kind === 'teacher' || route.tab === 'prayer';
  const queued = useQueuedWrites(!online && canWrite && !saving);
  // 띠의 높이를 적어 둔다: 위에 붙는 다른 줄(접힌 머리줄)이 띠를 덮지 않고 그 아래에 붙는다
  const bar = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = bar.current;
    if (online || !el) return;
    const root = document.documentElement;
    const measure = () => root.style.setProperty('--offline-h', `${el.offsetHeight}px`);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => {
      observer.disconnect();
      root.style.removeProperty('--offline-h');
    };
  }, [online]);
  // 알림 영역(role=status)은 늘 두고 안의 띠만 넣고 빼야 화면 읽기가 바뀜을 읽어 준다.
  return (
    <div role="status" className={online ? undefined : s.sticky}>
      {!online && (
        <div ref={bar} className={s.bar}>
          <Icon name="offline" size={18} />
          지금은 오프라인이에요{(saving || queued) && '. 연결되면 저장돼요'}
        </div>
      )}
    </div>
  );
}
