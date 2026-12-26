import { afterEach, expect, test, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

// CI 는 Firebase 키 없이 단위 시험을 돌린다. 개발 컴퓨터에는 .env.local 이 있어 놓치기 쉬우니,
// 키를 비운 채 Toast(알림·오류 문구)를 불러와 Firebase 를 바로 켜지 않는지 확인한다.
test('Toast 는 Firebase 설정 없이도 불러올 수 있다', async () => {
  for (const key of ['API_KEY', 'AUTH_DOMAIN', 'PROJECT_ID', 'STORAGE_BUCKET', 'MESSAGING_SENDER_ID', 'APP_ID']) {
    vi.stubEnv(`VITE_FIREBASE_${key}`, '');
  }
  vi.resetModules();
  const mod = await import('../../src/app/Toast');
  expect(mod.describeError(42)).toBe('문제가 생겼어요. 잠시 뒤 다시 해 주세요');
});
