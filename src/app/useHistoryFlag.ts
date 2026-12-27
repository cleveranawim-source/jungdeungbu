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

/** 이 주소의 방문 기록에 남겨 둔 숫자(주보에서 읽던 면 등). 없으면 0. */
export function readHistoryNumber(key: string): number {
  const value: unknown = history.state?.[key];
  return typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : 0;
}

/** 숫자를 이 주소의 방문 기록에 남긴다. 0 은 지운다. 화면을 다시 그리지 않는다(읽는 쪽이 필요할 때 읽는다). */
export function writeHistoryNumber(key: string, value: number): void {
  const state = { ...history.state };
  if (value > 0) state[key] = value;
  else delete state[key];
  history.replaceState(state, '');
}
