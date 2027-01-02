// 새 판이 올라간 뒤에도 열려 있던 화면은 옛 코드 조각을 찾는데, 서버에는 이미 없다.
// 그때 한 번만 화면을 새로 불러와 새 판으로 연다. 방금 새로 불러왔는데도 또 실패하면 연결 문제로 보고 그만둔다.

const KEY = 'jd-new-build-reload';
/**
 * 이 시간 안에 이미 새로 불러왔다면 다시 하지 않는다(새로 불러오기가 되풀이되지 않게).
 * 느린 연결에서는 실패 하나가 수십 초 걸리므로 넉넉히 잡는다. 조각을 제대로 받으면 표시를 지운다(newBuildLoaded).
 */
export const RELOAD_GAP_MS = 10 * 60_000;

/** 마지막으로 새로 불러온 때(lastAt, 없으면 null)를 보고 지금 새로 불러와도 되는지 */
export function mayReload(lastAt: number | null, now: number): boolean {
  return lastAt === null || !Number.isFinite(lastAt) || now - lastAt >= RELOAD_GAP_MS;
}

/** 새로 불러오기를 시작했으면 true. 저장소가 막혀 있으면 되풀이를 막을 수 없으므로 하지 않는다. */
export function reloadForNewBuild(): boolean {
  try {
    const saved = sessionStorage.getItem(KEY);
    const now = Date.now();
    if (!mayReload(saved === null ? null : Number(saved), now)) return false;
    sessionStorage.setItem(KEY, String(now));
  } catch {
    return false;
  }
  location.reload();
  return true;
}

/** 조각을 제대로 받았다: 다음에 새 판이 올라오면 다시 한 번 새로 불러올 수 있게 표시를 지운다. */
export function newBuildLoaded(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // 저장소가 막혀 있으면 넘어간다
  }
}
