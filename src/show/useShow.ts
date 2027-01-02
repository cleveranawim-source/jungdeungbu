// 예배 화면(청중 화면)과 발표자 화면이 함께 쓰는 것: 그 주일의 차례와 그림 받기, 넘기는 키.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useOnline } from '../app/OfflineBar';
import { useLoader } from '../app/useLoader';
import { getSlides } from '../data/decks';
import { loadShowSource } from '../data/show';
import { isDateId } from '../lib/dates';
import { db } from '../lib/firebase';
import { buildShow } from '../lib/show';
import { useDeckImages, type SlideImage } from './deckImages';
import { OPENING_ART, ORDER_ART } from './Stage';

/** 그 주일의 차례를 짓고, 곡과 설교 자료의 그림을 열자마자 모두 받아 둔다(넘길 때 기다리지 않게) */
export function useShowData(date: string | undefined, thisSunday: string) {
  const dateId = date && isDateId(date) ? date : thisSunday;
  const loaded = useLoader(useCallback(async () => ({ date: dateId, ...(await loadShowSource(db, dateId)) }), [dateId]));
  // 주소의 주일이 바뀌면 앞 주일의 자료를 붙들고 있지 않는다
  const data = loaded.data?.date === dateId ? loaded.data : undefined;

  const show = useMemo(() => (data ? buildShow({
    date: dateId, order: data.source.order, opening: data.source.opening, motto: data.motto, sermon: data.source.sermon,
    rows: data.plan.rows, sermonDeckId: data.plan.sermonDeckId, decks: data.decks, notices: data.notices,
    members: { birthdays: data.source.birthdays, newFriends: data.source.newFriends },
  }) : null), [data, dateId]);

  const images = useDeckImages(useCallback((id: string) => getSlides(db, id), []));
  const [ready, setReady] = useState<Record<string, SlideImage[]>>({});
  const [failed, setFailed] = useState<string[]>([]);
  const [attempt, setAttempt] = useState(0);
  const deckList = useMemo(() => (data ? [...data.decks].map(([id, d]) => ({ id, pages: d.pages })) : []), [data]);
  const deckIds = useMemo(() => deckList.map((d) => d.id), [deckList]);
  // 순서 장의 그림은 미리 받아 둔다: 넘겼을 때 그림이 늦게 뜨지 않게
  useEffect(() => { for (const src of [OPENING_ART, ...Object.values(ORDER_ART)]) new Image().src = src; }, []);
  useEffect(() => {
    let alive = true;
    setFailed([]);
    void (async () => {
      for (const { id, pages } of deckList) {
        if (!alive) return; // 화면을 닫았으면 남은 자료는 받지 않는다
        try {
          // 장 번호대로 놓고, 한 장이라도 모자라면 못 받은 것으로 친다(연결이 끊겨 일부만 온 때)
          const byN: SlideImage[] = [];
          for (const one of await images.get(id)) byN[one.n] = one;
          for (let n = 0; n < pages; n++) if (!byN[n]) throw new Error('받지 못한 장이 있어요');
          if (alive) setReady((r) => (r[id] ? r : { ...r, [id]: byN }));
        } catch {
          images.forget(id);
          if (alive) setFailed((f) => [...f, id]);
        }
      }
    })();
    return () => { alive = false; };
  }, [images, deckList, attempt]);
  const got = deckIds.filter((id) => ready[id]).length;
  const online = useOnline();

  return {
    dateId, loaded, data, show, ready, failed, got, online,
    decks: deckIds.length,
    /** 아직 다 받지 못했다 */
    loading: deckIds.length > 0 && got < deckIds.length,
    retry: useCallback(() => setAttempt((n) => n + 1), []),
  };
}

/** 예배실 화면 위에는 앱의 알림 띠(오프라인)와 알림을 띄우지 않는다: 화면이 스스로 알린다 */
export function useStageChrome() {
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.stage = 'on';
    return () => { delete root.dataset.stage; };
  }, []);
}

/**
 * 넘기는 키. 넘기기: → · ↓ · 스페이스 · 엔터 · 리모컨(PageDown) / 돌아가기: ← · ↑ · PageUp · 백스페이스 /
 * Home · End / F 전체 화면 / B(또는 마침표) 화면 가리기 / Esc.
 */
export function useShowKeys({ here, total, go, toggleDim, toggleFull, onEscape }: {
  here: number;
  total: number;
  go(to: number): void;
  toggleDim(): void;
  toggleFull(): void;
  onEscape(): void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      // 단추에 초점이 있을 때 스페이스·엔터는 그 단추의 것
      const onControl = e.target instanceof HTMLElement && e.target.closest('button, a') !== null;
      switch (e.key) {
        case 'ArrowRight': case 'ArrowDown': case 'PageDown': go(here + 1); break;
        case ' ': case 'Enter': if (onControl) return; go(here + 1); break;
        case 'ArrowLeft': case 'ArrowUp': case 'PageUp': case 'Backspace': go(here - 1); break;
        case 'Home': go(0); break;
        case 'End': go(total - 1); break;
        case 'f': case 'F': case 'ㄹ': toggleFull(); break;
        case 'b': case 'B': case 'ㅠ': case '.': toggleDim(); break;
        case 'Escape': onEscape(); return;
        default: return;
      }
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go, here, total, toggleDim, toggleFull, onEscape]);
}
