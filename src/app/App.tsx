import { useEffect, useState } from 'react';
import { StudentApp } from '../student/StudentApp';
import { TeacherApp } from '../teacher/TeacherApp';
import { InvalidLink } from './InvalidLink';
import { Landing } from './Landing';
import { storyRouteChanged } from './storyOrigin';
import { parseHash, type Route } from './router';
import { ToastProvider } from './Toast';

function useRoute(): Route {
  const [route, setRoute] = useState(() => parseHash(location.hash));
  useEffect(() => {
    const onChange = (event: HashChangeEvent) => {
      storyRouteChanged(new URL(event.oldURL).hash, new URL(event.newURL).hash);
      setRoute(parseHash(location.hash));
    };
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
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
