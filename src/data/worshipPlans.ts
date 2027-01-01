import { doc, getDoc, runTransaction, serverTimestamp, setDoc, type Firestore } from 'firebase/firestore';
import type { PlanRow, WorshipPlan } from '../types';

// 그 주일의 예배 화면 준비(docs/intent/worship-screen.md): 순서 줄마다 넣은 곡과 설교 자료. 관리자만 읽고 쓴다.

export interface PlanContent { rows: PlanRow[]; sermonDeckId: string | null }

export const EMPTY_PLAN: PlanContent = { rows: [], sermonDeckId: null };

/** 저장할 모양으로: 곡이 없는 줄은 빼고, 같은 열쇠가 두 번 나오면 앞의 것만 둔다. */
export function cleanPlan(plan: PlanContent): PlanContent {
  const seen = new Set<string>();
  const rows = plan.rows.flatMap((r) => {
    if (r.deckIds.length === 0 || seen.has(r.key)) return [];
    seen.add(r.key);
    return [{ key: r.key, deckIds: [...r.deckIds] }];
  });
  return { rows, sermonDeckId: plan.sermonDeckId };
}

export async function getPlan(db: Firestore, dateId: string): Promise<PlanContent> {
  const snap = await getDoc(doc(db, 'worshipPlans', dateId));
  return snap.exists() ? readPlan(snap.data()) : EMPTY_PLAN;
}

export async function savePlan(db: Firestore, uid: string, dateId: string, plan: PlanContent): Promise<void> {
  await setDoc(doc(db, 'worshipPlans', dateId), { date: dateId, ...cleanPlan(plan), updatedBy: uid, updatedAt: serverTimestamp() });
}

/** 저장된 값을 읽는다. 모양이 어긋난 줄(손으로 고친 문서)은 버린다 — 그 줄 하나 때문에 화면이 안 열리지 않게. */
export const readPlan = (data: unknown): PlanContent => {
  const d = (data ?? {}) as Partial<WorshipPlan>;
  const rows = (Array.isArray(d.rows) ? (d.rows as unknown[]) : []).flatMap((r) => {
    const row = r as Partial<PlanRow> | null;
    if (!row || typeof row.key !== 'string' || !Array.isArray(row.deckIds)) return [];
    return [{ key: row.key, deckIds: (row.deckIds as unknown[]).filter((id): id is string => typeof id === 'string') }];
  });
  return cleanPlan({ rows, sermonDeckId: typeof d.sermonDeckId === 'string' ? d.sermonDeckId : null });
};

/**
 * 관리자. 지금 저장된 준비를 읽어 그 위에 고친다 — 총무가 곡을 넣는 동안 목사님이 설교 자료를 올려도
 * 서로의 것을 덮지 않는다. 고친 뒤의 준비를 돌려준다.
 */
export async function changePlan(db: Firestore, uid: string, dateId: string, change: (now: PlanContent) => PlanContent): Promise<PlanContent> {
  const ref = doc(db, 'worshipPlans', dateId);
  return runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    const next = cleanPlan(change(snap.exists() ? readPlan(snap.data()) : EMPTY_PLAN));
    tx.set(ref, { date: dateId, ...next, updatedBy: uid, updatedAt: serverTimestamp() });
    return next;
  });
}

// 준비를 고치는 작은 함수들(changePlan 에 넘긴다)
const withRow = (plan: PlanContent, key: string, edit: (ids: string[]) => string[]): PlanContent => {
  const rows = plan.rows.some((r) => r.key === key) ? plan.rows : [...plan.rows, { key, deckIds: [] }];
  return { ...plan, rows: rows.map((r) => (r.key === key ? { key, deckIds: edit(r.deckIds) } : r)) };
};
export const addSong = (key: string, deckId: string) => (plan: PlanContent) =>
  withRow(plan, key, (ids) => (ids.includes(deckId) ? ids : [...ids, deckId]));
export const removeSong = (key: string, deckId: string) => (plan: PlanContent) =>
  withRow(plan, key, (ids) => ids.filter((id) => id !== deckId));
/** 같은 줄 안에서 한 칸 앞(-1)이나 뒤(+1)로 */
export const moveSong = (key: string, deckId: string, by: -1 | 1) => (plan: PlanContent) =>
  withRow(plan, key, (ids) => {
    const from = ids.indexOf(deckId);
    const to = from + by;
    if (from < 0 || to < 0 || to >= ids.length) return ids;
    const next = [...ids];
    [next[from], next[to]] = [next[to], next[from]];
    return next;
  });
export const dropRow = (key: string) => (plan: PlanContent) => ({ ...plan, rows: plan.rows.filter((r) => r.key !== key) });
export const setSermon = (deckId: string | null) => (plan: PlanContent) => ({ ...plan, sermonDeckId: deckId });
/** 내가 보던 그 자료가 아직 이어져 있을 때만 뺀다(그 사이 다른 분이 새 자료로 바꿨으면 그대로 둔다) */
export const clearSermon = (deckId: string) => (plan: PlanContent) => (plan.sermonDeckId === deckId ? { ...plan, sermonDeckId: null } : plan);
