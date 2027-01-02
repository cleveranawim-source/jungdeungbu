/**
 * 이 기기에 남아 있는 지난 값을 먼저 보여 주고, 서버 값이 오면 그것으로 바꾼다.
 * 다시 들어온 사람이 서버 답을 기다리는 동안 빈 화면을 보지 않게 하려는 것이다.
 * - 지난 값이 없거나(undefined) 읽다 실패하면 아무것도 보여 주지 않고 서버 값을 기다린다.
 * - 서버 값이 먼저 오면 뒤늦게 온 지난 값은 버린다(새 값을 옛 값으로 덮지 않는다).
 * - 서버 읽기가 실패하면 그 오류를 그대로 던진다. 이미 보여 준 지난 값은 부른 쪽이 그대로 둔다.
 */
export async function staleFirst<T>(
  fresh: () => Promise<T>,
  stale: (() => Promise<T | undefined>) | undefined,
  show: (value: T) => void,
): Promise<T> {
  let arrived = false;
  if (stale) {
    void stale().then(
      (value) => { if (!arrived && value !== undefined) show(value); },
      () => undefined,
    );
  }
  try {
    return await fresh();
  } finally {
    arrived = true;
  }
}
