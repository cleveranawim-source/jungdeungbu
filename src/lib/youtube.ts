// 유튜브 영상 주소 다루기(docs/intent/rejoice-tab.md). 저장하는 것은 영상 ID(11자)뿐이고,
// 화면에 쓰는 주소는 모두 이 ID로 여기서 만든다 — 적어 넣은 주소를 그대로 화면에 싣지 않는다.

const ID_RE = /^[A-Za-z0-9_-]{11}$/;

/** 탭 안에서 재생하는 곳. 쿠키를 심지 않는 유튜브 주소(재생을 누르기 전에는 시청 기록에 남지 않는다). */
export const YT_ORIGIN = 'https://www.youtube-nocookie.com';

export function isVideoId(v: unknown): v is string {
  return typeof v === 'string' && ID_RE.test(v);
}

const HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com', 'www.youtube-nocookie.com', 'youtube-nocookie.com']);

const NOT_A_VIDEO = new Set(['videoseries', 'live_stream']);

/**
 * 붙여 넣은 글에서 영상 ID를 꺼낸다. 「공유」로 복사한 짧은 주소(youtu.be/…), 주소창의 주소(watch?v=…),
 * 쇼츠·실시간·퍼가기 주소, ID만 적은 것을 알아본다. 유튜브 영상이 아니면 null.
 */
export function videoIdFrom(text: string): string | null {
  const raw = text.trim();
  if (!raw) return null;
  if (ID_RE.test(raw)) return raw;
  let url: URL;
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  const host = url.hostname.toLowerCase();
  const [first, second] = url.pathname.split('/').filter(Boolean);
  let id: string | null | undefined;
  if (host === 'youtu.be') id = first;
  else if (!HOSTS.has(host)) return null;
  else if (first === 'watch') id = url.searchParams.get('v');
  else if (first === 'shorts' || first === 'live' || first === 'embed' || first === 'v') id = second;
  // 퍼가기 주소 가운데 영상 하나가 아닌 것(재생 목록·채널 실시간)은 우연히 11자라 ID 로 보이지만 영상이 아니다
  if (first === 'embed' && NOT_A_VIDEO.has(second ?? '')) return null;
  return isVideoId(id) ? id : null;
}

/**
 * 탭 안에서 재생하는 주소. enablejsapi·origin 은 영상이 끝났는지 알려 받기 위한 것이고(다음 곡으로 잇는다),
 * playsinline 은 아이폰에서 전체 화면으로 튀지 않게, rel=0 은 끝난 뒤 다른 채널 영상을 권하지 않게.
 */
export function embedUrl(videoId: string, pageOrigin: string, autoplay = false): string {
  const q = new URLSearchParams({ enablejsapi: '1', origin: pageOrigin, playsinline: '1', rel: '0' });
  if (autoplay) q.set('autoplay', '1');
  return `${YT_ORIGIN}/embed/${videoId}?${q}`;
}

/** 유튜브에서 여는 주소(탭 안 재생이 막힌 영상, 화면을 끄고 듣고 싶을 때). */
export const watchUrl = (videoId: string): string => `https://www.youtube.com/watch?v=${videoId}`;

/** 영상의 작은 그림(관리 화면에서 맞는 영상인지 확인할 때만 쓴다). */
export const thumbUrl = (videoId: string): string => `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`;

// ---------- 재생기와 주고받는 글(postMessage) ----------
// 유튜브의 재생기 스크립트(iframe_api)를 우리 화면에 싣지 않는다 — 관리자 로그인이 같은 화면에 있어서다.
// 대신 그 스크립트가 쓰는 것과 같은 글을 재생 틀에 직접 보내고 받는다(2027-01-02 실제 재생기로 확인).

/** 재생기가 보낸 글에서 우리가 쓰는 것. ready = 명령을 받을 준비가 됨, state = 재생 상태가 바뀜, error = 재생하지 못함. */
export type PlayerEvent = { kind: 'ready'; state?: number } | { kind: 'state'; state: number } | { kind: 'error'; code: number };

/** 재생 상태: 끝남 0 · 재생 중 1 · 멈춤 2 (그 밖에 시작 전 -1 · 받는 중 3 · 준비됨 5). */
export const ENDED = 0;
export const PLAYING = 1;
export const PAUSED = 2;

/** 재생기가 보낸 글을 읽는다. 모르는 글·모양이 어긋난 글은 null. */
export function readPlayerMessage(data: unknown): PlayerEvent | null {
  let msg: unknown = data;
  if (typeof data === 'string') {
    try { msg = JSON.parse(data); } catch { return null; }
  }
  if (!msg || typeof msg !== 'object') return null;
  const { event, info } = msg as { event?: unknown; info?: unknown };
  if (event === 'onReady') return { kind: 'ready' };
  // 첫 소식에는 그때의 재생 상태가 함께 온다(인사가 끝나기 전에 이미 틀어져 있을 수 있다)
  if (event === 'initialDelivery') {
    const state = info && typeof info === 'object' ? (info as { playerState?: unknown }).playerState : undefined;
    return typeof state === 'number' ? { kind: 'ready', state } : { kind: 'ready' };
  }
  if (event === 'onStateChange' && typeof info === 'number') return { kind: 'state', state: info };
  if (event === 'onError' && typeof info === 'number') return { kind: 'error', code: info };
  return null;
}

/** 재생기에 보내는 글. hello = 「듣고 있어요」(준비됐다는 답을 받을 때까지 보낸다), 그 밖에는 명령. */
export function playerMessage(id: string, func?: string, args: readonly unknown[] = []): string {
  return JSON.stringify(func
    ? { event: 'command', func, args, id, channel: 'widget' }
    : { event: 'listening', id, channel: 'widget' });
}
