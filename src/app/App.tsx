import { lazy, Suspense, useEffect, useLayoutEffect, useState } from 'react';
import { clearLegacyStudentLink } from '../lib/deviceData';
import { OpenApp } from '../open/OpenApp';
import { newBuildLoaded, reloadForNewBuild } from '../lib/newBuild';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { Loading } from '../ui/Loading';
import { interceptHistory, linksTo } from './leaveGuard';
import { storyRouteChanged } from './storyOrigin';
import { canonicalHash, parseHash, type Route } from './router';
import { ToastProvider } from './Toast';

// 선생님·관리 화면(편집·예배 화면·인쇄)은 그 주소로 들어올 때만 받는다: 누구나 보는 첫 화면이 그 코드까지 기다리지 않게.
const TeacherApp = lazy(() => import('../teacher/TeacherApp').then(
  (m) => {
    newBuildLoaded();
    return { default: m.TeacherApp };
  },
  // 새 판이 올라가 옛 조각이 사라졌으면 한 번 새로 불러온다(그동안은 「불러오는 중」 그대로). 그래도 안 되면 안내를 보인다.
  // 그 사이 다른 화면으로 떠났다면 새로 불러오지 않는다(거기서 적던 글을 잃지 않게).
  () => (parseHash(location.hash).kind === 'teacher' && reloadForNewBuild()
    ? new Promise<never>(() => undefined)
    : { default: ScreenUnavailable }),
));

function ScreenUnavailable() {
  return (
    <EmptyState icon="info" title="화면을 불러오지 못했어요"
      action={<Button onClick={() => location.reload()}>다시 불러오기</Button>}>
      인터넷 연결을 확인한 뒤 다시 불러와 주세요.
    </EmptyState>
  );
}

/**
 * 예전 개인 링크(`#/s/{토큰}/…`)나 모르는 주소로 들어오면 같은 화면의 바른 주소로 고쳐 쓴다.
 * 토큰이 주소창·방문 기록·공유한 화면에 남지 않게 하려는 것이고, 화면은 바뀌지 않는다.
 */
function tidyAddress(route: Route): void {
  const want = canonicalHash(route);
  if (route.kind === 'open' && location.hash !== want && !(want === '#/' && location.hash === '')) {
    history.replaceState(history.state, '', want);
  }
}

function useRoute(): Route {
  const [route, setRoute] = useState(() => parseHash(location.hash));
  useEffect(() => {
    tidyAddress(route);
  }, [route]);
  // 예전 앱이 이 기기에 적어 둔 개인 링크는 더 쓰지 않는다
  useEffect(() => clearLegacyStudentLink(), []);
  useEffect(() => {
    const onChange = (event: HashChangeEvent) => {
      if (interceptHistory(event.newURL)) return;
      storyRouteChanged(new URL(event.oldURL).hash, new URL(event.newURL).hash);
      const next = parseHash(location.hash);
      // 이미 같은 화면을 보고 있으면 다시 그리지 않으므로(같은 route), 주소는 여기서 바로 고쳐 쓴다
      tidyAddress(next);
      setRoute(next);
    };
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  // 탭을 떠날 때의 높이는 자료가 늦게 도착하면 브라우저가 복원할 수 없어서 한 번 더 맞춘다.
  useLayoutEffect(() => {
    const y = history.state?.tabScrollY;
    if (typeof y !== 'number') return;
    const focus: unknown = history.state?.tabFocus;
    const nth: unknown = history.state?.tabFocusNth;
    const rest = { ...history.state };
    delete rest.tabScrollY;
    delete rest.tabFocus;
    delete rest.tabFocusNth;
    history.replaceState(rest, '');
    if (!y && typeof focus !== 'string') return;
    let scrolled = !y;
    const observer = new ResizeObserver(() => {
      // 중간 높이에서 여러 번 움직이지 않고 목표 위치까지 길어졌을 때 한 번만 복원한다.
      const root = document.documentElement;
      if (!scrolled) {
        if (root.scrollHeight - root.clientHeight < y - 1) return;
        window.scrollTo({ top: y, behavior: 'instant' });
        scrolled = true;
      }
      // 떠날 때 누른 링크가 다시 그려지면 초점을 돌려준다(높이는 건드리지 않는다).
      if (typeof focus === 'string') {
        const links = linksTo(focus);
        const link = links[typeof nth === 'number' ? nth : 0] ?? links[0];
        if (!link) return;
        link.focus({ preventScroll: true });
      }
      stop();
    });
    const controller = new AbortController();
    const stop = () => {
      window.clearTimeout(timeout);
      observer.disconnect();
      controller.abort();
    };
    const timeout = window.setTimeout(stop, 1500);
    observer.observe(document.body);
    for (const event of ['wheel', 'touchstart', 'keydown', 'pointerdown']) {
      window.addEventListener(event, stop, { signal: controller.signal });
    }
    // 뒤로 온 직후 브라우저가 아직 짧은 화면에서 제 나름으로 맞추다 생기는 스크롤은 사람의 것이 아니다.
    // 두 프레임 뒤부터의 스크롤만 "직접 움직였다"로 본다.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (!controller.signal.aborted) window.addEventListener('scroll', stop, { signal: controller.signal });
    }));
    return stop;
  }, [route]);
  return route;
}

export default function App() {
  const route = useRoute();
  return (
    <ToastProvider>
      {route.kind === 'open' && <OpenApp tab={route.tab} sub={route.sub} />}
      {route.kind === 'teacher' && (
        <Suspense fallback={<Loading />}>
          <TeacherApp tab={route.tab} sub={route.sub} />
        </Suspense>
      )}
    </ToastProvider>
  );
}
