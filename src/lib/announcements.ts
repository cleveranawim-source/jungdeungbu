/** 광고가 주보에 실리는 순서. Firebase 없이 쓰는 순수 함수(단위 시험). */

interface Ordered {
  startDate: string;
  pinned?: boolean;
  /** 관리 → 광고에서 화살표로 정한 자리(0부터). 아직 손대지 않은 광고에는 없다. */
  order?: number;
  createdAt?: { toMillis?(): number } | null;
}

/**
 * 작을수록 먼저. 손으로 정한 자리(order)가 있으면 그 값.
 * 아직 없는 광고(새로 넣은 것)는 정한 것들보다 위에: 고정 먼저 → 최근에 시작한 것 먼저(예전 규칙 그대로).
 */
function rank(a: Ordered): number {
  if (typeof a.order === 'number') return a.order;
  const day = Number(a.startDate.replaceAll('-', '')) || 0;
  return (a.pinned ? -2e9 : -1e9) - day;
}

const made = (a: Ordered): number => a.createdAt?.toMillis?.() ?? 0;

/** 주보·학생 화면·인쇄용 주보·관리 목록이 모두 이 순서를 쓴다. 같은 자리면 나중에 만든 것이 먼저. */
export function byBulletinOrder(a: Ordered, b: Ordered): number {
  return rank(a) - rank(b) || made(b) - made(a);
}

/** ids 에서 id 를 한 칸 위(-1)·아래(+1)로 옮긴 새 목록. 더 갈 곳이 없으면 null. */
export function moveOne(ids: string[], id: string, by: -1 | 1): string[] | null {
  const from = ids.indexOf(id);
  const to = from + by;
  if (from < 0 || to < 0 || to >= ids.length) return null;
  const next = [...ids];
  [next[from], next[to]] = [next[to], next[from]];
  return next;
}
