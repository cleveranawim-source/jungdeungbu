import { useEffect, useLayoutEffect, useState } from 'react';
import { StudentApp } from '../student/StudentApp';
import { TeacherApp } from '../teacher/TeacherApp';
import { InvalidLink } from './InvalidLink';
import { interceptHistory } from './leaveGuard';
import { Landing } from './Landing';
import { storyRouteChanged } from './storyOrigin';
import { parseHash, type Route } from './router';
import { ToastProvider } from './Toast';

function useRoute(): Route {
  const [route, setRoute] = useState(() => parseHash(location.hash));
  useEffect(() => {
    const onChange = (event: HashChangeEvent) => {
      if (interceptHistory(event.newURL)) return;
      storyRouteChanged(new URL(event.oldURL).hash, new URL(event.newURL).hash);
      setRoute(parseHash(location.hash));
    };
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  // 탭을 떠날 때의 높이는 자료가 늦게 도착하면 브라우저가 복원할 수 없어서 한 번 더 맞춘다.
  useLayoutEffect(() => {
    const y = history.state?.tabScrollY;
    if (typeof y !== 'number') return;
    const focus: unknown = history.state?.tabFocus;
    const rest = { ...history.state };
    delete rest.tabScrollY;
    delete rest.tabFocus;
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
        const link = Array.from(document.querySelectorAll<HTMLAnchorElement>('a[href]')).find(a => a.getAttribute('href') === focus);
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
      {route.kind === 'landing' && <Landing />}
      {route.kind === 'student' && <StudentApp key={route.token} token={route.token} tab={route.tab} sub={route.sub} />}
      {route.kind === 'teacher' && <TeacherApp tab={route.tab} sub={route.sub} />}
      {route.kind === 'invalid' && <InvalidLink />}
    </ToastProvider>
  );
}
