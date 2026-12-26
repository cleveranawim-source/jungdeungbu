import { useCallback, useState } from 'react';

/**
 * 펼침 같은 화면 상태를 이 주소의 방문 기록에 남긴다. 다른 화면에 다녀와도(뒤로 가기) 그대로 펼쳐져 있어
 * 읽던 높이로 돌아올 수 있다. 새로 연 화면은 늘 접힌 채로 시작한다.
 */
export function useHistoryFlag(key: string): [boolean, (on: boolean) => void] {
  const [on, setOn] = useState(() => history.state?.[key] === true);
  const set = useCallback((next: boolean) => {
    setOn(next);
    const state = { ...history.state };
    if (next) state[key] = true;
    else delete state[key];
    history.replaceState(state, '');
  }, [key]);
  return [on, set];
}
