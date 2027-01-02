// 발표자 화면과 청중 화면을 잇는다(docs/intent/presenter-screen.md). 같은 브라우저의 창끼리만 통한다.
import { useCallback, useEffect, useRef, useState } from 'react';
import { isGone, linkChannel, PING_EVERY, readMessage, type LinkMessage, type LinkRole } from '../lib/showLink';

export interface StageInfo { full: boolean; auto: boolean; w: number; h: number }
const NO_STAGE: StageInfo = { full: false, auto: false, w: 0, h: 0 };

/**
 * 한 창에서 넘기면 다른 창도 따라 넘어간다. 어느 창에서 넘겨도 된다(리모컨의 키는 초점이 있는 창으로 간다).
 * 창이 열리면 상대에게 묻고(hello), 상대가 알려 준 장을 따른다.
 * 청중 화면(stage)이 2초마다 살아 있다고 알리고(ping) 발표자 화면(desk)이 답한다(pong). 발표자 화면도 2초마다 두드리고(poke)
 * 청중 화면이 답한다. 답은 받는 즉시 하므로, 한쪽 창이 가려져 브라우저가 그 창의 타이머를 늦춰도 끊긴 것으로 잘못 보지 않는다.
 */
export function useShowLink(dateId: string, role: LinkRole, opts: {
  at: number;
  dim: boolean;
  /** 청중 화면만: 전체 화면인가, 프로젝터 쪽으로 스스로 갈 수 있는가 */
  full?: boolean;
  auto?: boolean;
  /** 상대가 넘겼다 */
  onState(at: number, dim: boolean): void;
  /** 청중 화면만: 발표자 화면에서 끝내기를 골랐다 */
  onLeave?(): void;
  /** 발표자 화면만: 청중 화면이 전체 화면으로 펼치지 못했다 */
  onNoFull?(): void;
}) {
  const latest = useRef(opts);
  latest.current = opts;
  const channel = useRef<BroadcastChannel | null>(null);
  const ping = useRef<() => void>(() => {});
  /** 상대와 맞춰진 마지막 자리: 받은 것을 그대로 되보내지 않는다 */
  const synced = useRef({ at: opts.at, dim: opts.dim });
  const [peer, setPeer] = useState(false);
  const [stage, setStage] = useState<StageInfo>(NO_STAGE);

  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    const c = new BroadcastChannel(linkChannel(dateId));
    channel.current = c;
    let seen: number | null = null;
    const post = (m: LinkMessage) => c.postMessage(m);
    const here = () => ({ at: latest.current.at, dim: latest.current.dim });
    ping.current = () => {
      if (role !== 'stage') return;
      post({ t: 'ping', from: 'stage', ...here(), full: latest.current.full === true, auto: latest.current.auto === true, w: window.innerWidth, h: window.innerHeight });
    };
    const met = () => { seen = Date.now(); setPeer(true); };
    c.onmessage = (e) => {
      const m = readMessage(e.data);
      if (!m || m.from === role) return;
      switch (m.t) {
        case 'ping':
          met();
          setStage((was) => (was.full === m.full && was.auto === m.auto && was.w === m.w && was.h === m.h ? was : { full: m.full, auto: m.auto, w: m.w, h: m.h }));
          post({ t: 'pong', from: 'desk' });
          break;
        case 'pong': met(); break;
        case 'poke': met(); ping.current(); break;
        case 'hello':
          post({ t: 'at', from: role, ...here() });
          ping.current();
          break;
        case 'at':
          if (role === 'desk') met();
          synced.current = { at: m.at, dim: m.dim };
          latest.current.onState(m.at, m.dim);
          break;
        case 'bye': seen = null; setPeer(false); break;
        case 'leave': seen = null; setPeer(false); latest.current.onLeave?.(); break;
        case 'nofull': latest.current.onNoFull?.(); break;
      }
    };
    post({ t: 'hello', from: role });
    ping.current();
    let ticks = 0;
    const timer = window.setInterval(() => {
      ticks += 1;
      if (role === 'stage') ping.current();
      else if (ticks % 2 === 0) post({ t: 'poke', from: 'desk' });
      if (isGone(seen, Date.now())) setPeer(false);
    }, role === 'stage' ? PING_EVERY : 1000);
    const bye = () => post({ t: 'bye', from: role });
    window.addEventListener('pagehide', bye);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('pagehide', bye);
      bye();
      c.close();
      channel.current = null;
      ping.current = () => {};
      setPeer(false);
    };
  }, [dateId, role]);

  // 이 창에서 넘긴 것을 상대에게 알린다
  useEffect(() => {
    if (synced.current.at === opts.at && synced.current.dim === opts.dim) return;
    synced.current = { at: opts.at, dim: opts.dim };
    channel.current?.postMessage({ t: 'at', from: role, at: opts.at, dim: opts.dim } satisfies LinkMessage);
  }, [opts.at, opts.dim, role]);

  // 전체 화면이 바뀌면 기다리지 않고 바로 알린다
  useEffect(() => { ping.current(); }, [opts.full, opts.auto]);

  return {
    /** 상대 창이 열려 있다 */
    peer,
    /** 발표자 화면이 아는 청중 화면의 상태 */
    stage: peer ? stage : NO_STAGE,
    /** 발표자 화면에서: 끝내기 */
    leave: useCallback(() => { channel.current?.postMessage({ t: 'leave', from: 'desk' } satisfies LinkMessage); }, []),
    /** 청중 화면에서: 전체 화면으로 펼치지 못했다 */
    noFull: useCallback(() => { channel.current?.postMessage({ t: 'nofull', from: 'stage' } satisfies LinkMessage); }, []),
  };
}
