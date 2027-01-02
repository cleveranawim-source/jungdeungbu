import { useCallback, useEffect, useId, useRef, useState, type RefObject } from 'react';
import { playerMessage, PLAYING, readPlayerMessage, YT_ORIGIN, type PlayerEvent } from '../lib/youtube';

/**
 * 유튜브 재생 틀(iframe)과 글을 주고받는다: 재생 상태(끝남·재생·멈춤)와 오류를 받고, 명령(다음 곡 틀기·멈추기)을 보낸다.
 * 유튜브의 스크립트는 우리 화면에 싣지 않는다(lib/youtube.ts). 글은 그 재생 틀에서 온 것만 받는다.
 * 재생기가 답하지 않으면(ready = false) send 는 false 를 돌려준다 — 부르는 쪽이 재생 틀을 새로 여는 것으로 대신한다.
 *
 * @param frameKey 재생 틀을 새로 만들 때마다 바뀌는 값(새 틀과 다시 인사한다)
 */
export function useYouTube(frame: RefObject<HTMLIFrameElement | null>, frameKey: number, onEvent: (e: PlayerEvent) => void) {
  const id = useId();
  const [ready, setReady] = useState(false);
  const isReady = useRef(false);
  const handler = useRef(onEvent);
  useEffect(() => { handler.current = onEvent; });

  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    isReady.current = false;
    setReady(false);
    let timer: number | undefined;
    const post = (func?: string, args?: unknown[]) => el.contentWindow?.postMessage(playerMessage(id, func, args), YT_ORIGIN);

    function onMessage(e: MessageEvent) {
      if (e.origin !== YT_ORIGIN || e.source !== el?.contentWindow) return;
      const event = readPlayerMessage(e.data);
      if (!event) return;
      if (event.kind === 'ready') {
        if (!isReady.current) {
          isReady.current = true;
          setReady(true);
          window.clearInterval(timer);
          post('addEventListener', ['onStateChange']);
          post('addEventListener', ['onError']);
        }
        // 인사가 끝나기 전에 이미 틀어져 있었으면(영상 안의 단추를 먼저 눌렀거나 바로 틀기로 연 틀) 그것만 알린다
        if (event.state === PLAYING) handler.current({ kind: 'state', state: PLAYING });
        return;
      }
      handler.current(event);
    }

    // 재생기가 뜬 뒤 「듣고 있어요」를 답이 올 때까지 보낸다(10초까지). 재생기는 이 글을 받아야 우리에게 알리기 시작한다.
    // 같은 틀이 다시 읽히면(새로 고침) 새 재생기와 처음부터 다시 인사한다
    function hello() {
      window.clearInterval(timer);
      isReady.current = false;
      setReady(false);
      let tries = 0;
      timer = window.setInterval(() => {
        if (isReady.current || ++tries > 40) { window.clearInterval(timer); return; }
        post();
      }, 250);
    }

    window.addEventListener('message', onMessage);
    el.addEventListener('load', hello);
    return () => {
      window.removeEventListener('message', onMessage);
      el.removeEventListener('load', hello);
      window.clearInterval(timer);
    };
  }, [frame, frameKey, id]);

  const send = useCallback((func: string, args: unknown[] = []): boolean => {
    const win = frame.current?.contentWindow;
    if (!isReady.current || !win) return false;
    win.postMessage(playerMessage(id, func, args), YT_ORIGIN);
    return true;
  }, [frame, id]);

  return { ready, send };
}
