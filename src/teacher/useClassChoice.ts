// 출석에서 고를 수 있는 반(전체)과 마지막으로 고른 반(기기마다 기억).
import { useCallback, useState } from 'react';
import { useLoader, type Loaded } from '../app/useLoader';
import { listClasses } from '../data/classes';
import { db } from '../lib/firebase';
import type { ClassDoc, WithId } from '../types';

export type Cls = WithId<ClassDoc>;

const KEY = 'jungdeungbu.teacher.classId';

function readStored(): string | null {
  try { return localStorage.getItem(KEY); } catch { return null; }
}
function writeStored(id: string): void {
  try { localStorage.setItem(KEY, id); } catch { /* 저장 막힌 브라우저: 이번 화면에서만 기억 */ }
}

/** 반 목록(order 순). 출석은 관리자만 열고, 관리자는 모든 반을 찍는다. */
export function useMyClasses(): Loaded<Cls[]> {
  return useLoader(useCallback(() => listClasses(db), []));
}

/** 고른 반 ID. 기억한 반이 목록에 없으면 첫 반. 목록이 비면 null. */
export function useClassChoice(classes: Cls[] | undefined): [string | null, (id: string) => void] {
  const [picked, setPicked] = useState<string | null>(readStored);
  const choose = useCallback((id: string) => { setPicked(id); writeStored(id); }, []);
  if (!classes || classes.length === 0) return [null, choose];
  const current = classes.some((c) => c.id === picked) ? picked! : classes[0].id;
  return [current, choose];
}
