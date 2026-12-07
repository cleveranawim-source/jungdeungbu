import { useSyncExternalStore } from 'react';

const reducedQuery = '(prefers-reduced-motion: reduce)';
const reduced = () => matchMedia(reducedQuery).matches;
function subscribeMotion(notify: () => void) {
  const media = matchMedia(reducedQuery);
  media.addEventListener('change', notify);
  return () => media.removeEventListener('change', notify);
}

export function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribeMotion, reduced);
}
