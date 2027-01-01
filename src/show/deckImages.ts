import { useEffect, useState } from 'react';
import type { LoadedSlide } from '../data/decks';
import { sniffImageType } from '../lib/deckFiles';
import type { SlideMode } from '../types';

export interface SlideImage { n: number; url: string; mode: SlideMode; w: number; h: number }

/**
 * 곡·설교 자료의 그림을 한 번만 받아 화면에 쓸 주소(blob:)로 바꿔 둔다.
 * 쓰는 화면이 닫힐 때 dispose() 로 주소를 거둔다.
 */
export class DeckImages {
  private cache = new Map<string, Promise<SlideImage[]>>();
  private urls: string[] = [];
  private closed = false;
  private readonly load: (deckId: string) => Promise<LoadedSlide[]>;

  constructor(load: (deckId: string) => Promise<LoadedSlide[]>) { this.load = load; }

  get(deckId: string): Promise<SlideImage[]> {
    let hit = this.cache.get(deckId);
    if (!hit) {
      hit = this.load(deckId).then((slides) => slides.map((s) => {
        // 바이트를 새 버퍼로 옮겨 Blob 에 넣는다(Firestore 가 돌려준 버퍼를 붙들지 않게)
        const url = URL.createObjectURL(new Blob([new Uint8Array(s.bytes)], { type: sniffImageType(s.bytes) }));
        if (this.closed) URL.revokeObjectURL(url);
        else this.urls.push(url);
        return { n: s.n, url, mode: s.mode, w: s.w, h: s.h };
      }));
      this.cache.set(deckId, hit);
      // 받지 못했으면 다음에 다시 받게 한다
      hit.catch(() => { if (this.cache.get(deckId) === hit) this.cache.delete(deckId); });
    }
    return hit;
  }

  /** 받은 것이 모자라면 버리고 다음에 다시 받게 한다(연결이 끊겨 일부만 온 때) */
  forget(deckId: string): void { this.cache.delete(deckId); }

  /** 화면이 다시 붙으면(개발 모드는 붙였다 떼었다 다시 붙인다) 다시 쓸 수 있게 한다 */
  open(): void { this.closed = false; }

  dispose(): void {
    this.closed = true;
    for (const url of this.urls.splice(0)) URL.revokeObjectURL(url);
    this.cache.clear();
  }
}

/** 화면이 살아 있는 동안 쓰는 그림 보관함 */
export function useDeckImages(load: (deckId: string) => Promise<LoadedSlide[]>): DeckImages {
  const [images] = useState(() => new DeckImages(load));
  useEffect(() => { images.open(); return () => images.dispose(); }, [images]);
  return images;
}

export type SlidesState = { status: 'loading' } | { status: 'ready'; slides: SlideImage[] } | { status: 'error'; error: unknown };

/** 한 자료의 그림들. deckId 가 없으면 받지 않는다. */
export function useDeckSlides(images: DeckImages, deckId: string | null, attempt = 0): SlidesState {
  const [state, setState] = useState<{ id: string | null; attempt: number; value: SlidesState }>({ id: null, attempt: 0, value: { status: 'loading' } });
  useEffect(() => {
    if (!deckId) return;
    let alive = true;
    setState({ id: deckId, attempt, value: { status: 'loading' } });
    images.get(deckId).then(
      (slides) => { if (alive) setState({ id: deckId, attempt, value: { status: 'ready', slides } }); },
      (error: unknown) => { if (alive) setState({ id: deckId, attempt, value: { status: 'error', error } }); },
    );
    return () => { alive = false; };
  }, [images, deckId, attempt]);
  return state.id === deckId && state.attempt === attempt ? state.value : { status: 'loading' };
}
