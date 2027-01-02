import { expect, test } from 'vitest';
import {
  embedUrl, ENDED, isVideoId, PAUSED, playerMessage, PLAYING, readPlayerMessage, thumbUrl, videoIdFrom, watchUrl, YT_ORIGIN,
} from '../../src/lib/youtube';

const ID = 'dQw4w9WgXcQ';

test('유튜브 주소의 여러 모양에서 영상 ID를 꺼낸다', () => {
  for (const url of [
    `https://www.youtube.com/watch?v=${ID}`,
    `https://youtube.com/watch?v=${ID}&t=42s`,
    `https://m.youtube.com/watch?feature=share&v=${ID}`,
    `https://music.youtube.com/watch?v=${ID}&si=abcDEF`,
    `https://youtu.be/${ID}`,
    `https://youtu.be/${ID}?si=AbCdEf_123&t=10`,
    `youtu.be/${ID}`,
    `www.youtube.com/watch?v=${ID}`,
    `https://www.youtube.com/shorts/${ID}`,
    `https://www.youtube.com/live/${ID}?feature=share`,
    `https://www.youtube.com/embed/${ID}`,
    `https://www.youtube-nocookie.com/embed/${ID}?rel=0`,
    `https://www.youtube.com/watch?v=${ID}&list=PLxyz&index=3`,
    `  https://youtu.be/${ID}  `,
    ID,
  ]) expect(videoIdFrom(url), url).toBe(ID);
});

test('유튜브 영상 주소가 아니면 null', () => {
  for (const bad of [
    '', '   ', 'hello', 'https://example.com/watch?v=dQw4w9WgXcQ', 'https://youtu.be/', 'https://youtu.be/short',
    'https://www.youtube.com/', 'https://www.youtube.com/watch?v=too-short', 'https://www.youtube.com/@channel',
    'https://www.youtube.com/playlist?list=PLxyz', 'https://notyoutube.com/embed/dQw4w9WgXcQ',
    'https://youtube.com.evil.example/watch?v=dQw4w9WgXcQ', 'javascript:alert(1)', `${ID}x`, `${ID.slice(1)}`,
    `https://youtu.be/${ID}"><script>`,
    // 영상 하나가 아닌 퍼가기 주소(우연히 11자)
    'https://www.youtube.com/embed/videoseries?list=PLxyz', 'https://www.youtube.com/embed/live_stream?channel=UCxyz',
  ]) expect(videoIdFrom(bad), bad).toBeNull();
});

test('영상 ID는 11자 base64url 만', () => {
  expect(isVideoId(ID)).toBe(true);
  expect(isVideoId('abc_DEF-123')).toBe(true);
  for (const bad of ['', 'abc', `${ID}1`, 'abc DEF-123', 'abc/DEF-123', 'abc"DEF-123', null, 3, undefined]) expect(isVideoId(bad)).toBe(false);
});

test('재생 주소는 쿠키 없는 유튜브이고, 우리 주소를 알려 준다(끝났는지 알려 받기 위해)', () => {
  const url = new URL(embedUrl(ID, 'https://mjuc1416.web.app'));
  expect(url.origin).toBe(YT_ORIGIN);
  expect(YT_ORIGIN).toBe('https://www.youtube-nocookie.com');
  expect(url.pathname).toBe(`/embed/${ID}`);
  expect(url.searchParams.get('enablejsapi')).toBe('1');
  expect(url.searchParams.get('origin')).toBe('https://mjuc1416.web.app');
  expect(url.searchParams.get('playsinline')).toBe('1');
  expect(url.searchParams.get('rel')).toBe('0');
  expect(url.searchParams.has('autoplay')).toBe(false);
  expect(new URL(embedUrl(ID, 'https://mjuc1416.web.app', true)).searchParams.get('autoplay')).toBe('1');
});

test('유튜브에서 여는 주소와 작은 그림 주소', () => {
  expect(watchUrl(ID)).toBe(`https://www.youtube.com/watch?v=${ID}`);
  expect(thumbUrl(ID)).toBe(`https://i.ytimg.com/vi/${ID}/mqdefault.jpg`);
});

test('재생기가 보낸 글을 읽는다: 준비됨·상태·오류만, 나머지는 버린다', () => {
  expect(readPlayerMessage(JSON.stringify({ event: 'onReady', info: null, id: 'x' }))).toEqual({ kind: 'ready' });
  // 첫 소식에는 그때의 재생 상태가 함께 온다(인사 전에 이미 틀어져 있었는지 안다)
  expect(readPlayerMessage(JSON.stringify({ event: 'initialDelivery', info: { playerState: 5 } }))).toEqual({ kind: 'ready', state: 5 });
  expect(readPlayerMessage({ event: 'initialDelivery', info: { playerState: 1, volume: 100 } })).toEqual({ kind: 'ready', state: PLAYING });
  expect(readPlayerMessage({ event: 'initialDelivery', info: null })).toEqual({ kind: 'ready' });
  expect(readPlayerMessage(JSON.stringify({ event: 'onStateChange', info: 0 }))).toEqual({ kind: 'state', state: ENDED });
  expect(readPlayerMessage({ event: 'onStateChange', info: 1 })).toEqual({ kind: 'state', state: PLAYING });
  expect(readPlayerMessage({ event: 'onStateChange', info: 2 })).toEqual({ kind: 'state', state: PAUSED });
  expect(readPlayerMessage(JSON.stringify({ event: 'onError', info: 150 }))).toEqual({ kind: 'error', code: 150 });
  for (const junk of [null, undefined, 3, '', 'hello', '{', '[]', '"x"', { event: 'infoDelivery', info: { playerState: 0 } },
    { event: 'onStateChange', info: '0' }, { event: 'onError' }, { info: 0 }]) expect(readPlayerMessage(junk)).toBeNull();
});

test('재생기에 보내는 글', () => {
  expect(JSON.parse(playerMessage('p1'))).toEqual({ event: 'listening', id: 'p1', channel: 'widget' });
  expect(JSON.parse(playerMessage('p1', 'loadVideoById', [ID]))).toEqual({ event: 'command', func: 'loadVideoById', args: [ID], id: 'p1', channel: 'widget' });
  expect(JSON.parse(playerMessage('p1', 'pauseVideo'))).toEqual({ event: 'command', func: 'pauseVideo', args: [], id: 'p1', channel: 'widget' });
});
