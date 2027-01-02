// 발표자 화면과 청중 화면(docs/intent/presenter-screen.md): 어느 화면에 무엇을 띄울지, 두 창이 주고받는 말.
import { expect, test } from 'vitest';
import { deskFeatures, isGone, pickScreens, readMessage, stageRatio, GONE_AFTER } from '../../src/lib/showLink';

const box = (left: number, isInternal: boolean | undefined, width = 1920, height = 1080) =>
  ({ left, top: 0, width, height, availLeft: left, availTop: 0, availWidth: width, availHeight: height - 48, isInternal });

test('노트북과 프로젝터: 프로젝터에 청중 화면, 노트북에 발표자 화면', () => {
  const laptop = box(0, true, 1366, 768);
  const projector = box(1366, false);
  // 예배 화면을 노트북에서 열었을 때
  expect(pickScreens([laptop, projector], laptop)).toEqual({ stage: projector, desk: laptop });
  // 예배 화면 창을 이미 프로젝터 쪽으로 옮겨 둔 때에도 같다
  expect(pickScreens([laptop, projector], projector)).toEqual({ stage: projector, desk: laptop });
  // 브라우저가 지금 화면을 다른 객체로 주어도(자리와 크기가 같으면 같은 화면이다)
  expect(pickScreens([laptop, projector], { ...laptop })).toEqual({ stage: projector, desk: laptop });
});

test('모니터 두 대(안팎을 알 수 없을 때): 지금 보는 화면에 발표자 화면, 다른 화면에 청중 화면', () => {
  const left = box(0, false);
  const right = box(1920, false);
  expect(pickScreens([left, right], left)).toEqual({ stage: right, desk: left });
  expect(pickScreens([left, right], right)).toEqual({ stage: left, desk: right });
  const a = box(0, undefined);
  const b = box(1920, undefined);
  expect(pickScreens([a, b], a)).toEqual({ stage: b, desk: a });
});

test('화면이 셋이면 바깥 화면 가운데 지금 화면이 아닌 첫 번째에 청중 화면', () => {
  const laptop = box(0, true);
  const tv = box(1920, false);
  const projector = box(3840, false);
  expect(pickScreens([laptop, tv, projector], laptop)).toEqual({ stage: tv, desk: laptop });
});

test('화면이 하나뿐이면 나누지 않는다', () => {
  const only = box(0, true);
  expect(pickScreens([only], only)).toBeNull();
  expect(pickScreens([], only)).toBeNull();
});

test('발표자 화면 창은 그 화면의 쓸 수 있는 자리를 다 쓴다', () => {
  expect(deskFeatures({ availLeft: -1366, availTop: 24, availWidth: 1366, availHeight: 720 }))
    .toBe('popup,left=-1366,top=24,width=1366,height=720');
  // 화면을 모를 때(자리를 잡아 주지 못하는 브라우저): 보통 크기의 창
  expect(deskFeatures(null)).toBe('popup,width=1180,height=760');
});

test('두 창이 주고받는 말: 모양이 맞는 것만 받는다', () => {
  expect(readMessage({ t: 'at', from: 'desk', at: 3, dim: false })).toEqual({ t: 'at', from: 'desk', at: 3, dim: false });
  expect(readMessage({ t: 'ping', from: 'stage', at: 0, dim: true, full: true, auto: true, w: 1920, h: 1080 }))
    .toEqual({ t: 'ping', from: 'stage', at: 0, dim: true, full: true, auto: true, w: 1920, h: 1080 });
  expect(readMessage({ t: 'hello', from: 'desk' })).toEqual({ t: 'hello', from: 'desk' });
  expect(readMessage({ t: 'bye', from: 'stage' })).toEqual({ t: 'bye', from: 'stage' });
  expect(readMessage({ t: 'leave', from: 'desk' })).toEqual({ t: 'leave', from: 'desk' });
  expect(readMessage({ t: 'pong', from: 'desk' })).toEqual({ t: 'pong', from: 'desk' });
  expect(readMessage({ t: 'poke', from: 'desk' })).toEqual({ t: 'poke', from: 'desk' });
  expect(readMessage({ t: 'poke', from: 'stage' })).toBeNull();
  expect(readMessage({ t: 'nofull', from: 'stage' })).toEqual({ t: 'nofull', from: 'stage' });
  // 깨진 것, 모르는 것
  for (const bad of [null, 'at', 3, {}, { t: 'at', from: 'desk', at: '3', dim: false }, { t: 'at', from: 'desk', at: -1, dim: false },
    { t: 'at', from: 'desk', at: 1.5, dim: false }, { t: 'at', from: 'nobody', at: 1, dim: false }, { t: 'at', from: 'desk', at: 1 },
    { t: 'ping', from: 'stage', at: 0, dim: false }, { t: 'jump', from: 'desk' }]) {
    expect(readMessage(bad), JSON.stringify(bad)).toBeNull();
  }
});

test('상대 창은 여섯 초 동안 소식이 없으면 닫힌 것으로 본다', () => {
  expect(GONE_AFTER).toBe(6000);
  expect(isGone(10_000, 15_999)).toBe(false);
  expect(isGone(10_000, 16_001)).toBe(true);
  // 한 번도 소식이 없었으면 닫힌 것
  expect(isGone(null, 0)).toBe(true);
});

test('발표자 화면의 「지금 장」은 청중 화면과 같은 비율로 보인다', () => {
  expect(stageRatio(1920, 1080)).toBeCloseTo(16 / 9);
  expect(stageRatio(1024, 768)).toBeCloseTo(4 / 3);
  // 모르거나 이상한 값이면 16:9
  expect(stageRatio(0, 0)).toBeCloseTo(16 / 9);
  expect(stageRatio(undefined, undefined)).toBeCloseTo(16 / 9);
  // 지나치게 길쭉한 창(옮기는 중)에는 끌려가지 않는다
  expect(stageRatio(3000, 300)).toBe(2.4);
  expect(stageRatio(300, 3000)).toBe(1);
});
