// 첫 화면을 바로 채우는 순서: 이 기기에 남은 지난 값을 먼저, 서버 값이 오면 그것으로.
import { describe, expect, it } from 'vitest';
import { staleFirst } from '../../src/lib/staleFirst';

/** 밖에서 끝낼 수 있는 약속 */
function pending<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}
const settle = () => new Promise((r) => setTimeout(r, 0));

describe('staleFirst', () => {
  it('지난 값이 먼저 오면 그것을 보여 주고, 서버 값을 돌려준다', async () => {
    const fresh = pending<string>();
    const shown: string[] = [];
    const result = staleFirst(() => fresh.promise, async () => '지난 값', (v) => shown.push(v));
    await settle();
    expect(shown).toEqual(['지난 값']);
    fresh.resolve('새 값');
    await expect(result).resolves.toBe('새 값');
    expect(shown).toEqual(['지난 값']);
  });

  it('서버 값이 먼저 오면 뒤늦은 지난 값은 보여 주지 않는다', async () => {
    const stale = pending<string>();
    const shown: string[] = [];
    await expect(staleFirst(async () => '새 값', () => stale.promise, (v) => shown.push(v))).resolves.toBe('새 값');
    stale.resolve('지난 값');
    await settle();
    expect(shown).toEqual([]);
  });

  it('이 기기에 지난 값이 없거나 읽다 실패하면 아무것도 보여 주지 않고 서버 값을 기다린다', async () => {
    const shown: string[] = [];
    await expect(staleFirst(async () => '새 값', async () => undefined, (v) => shown.push(v))).resolves.toBe('새 값');
    await expect(staleFirst(async () => '새 값', async () => { throw new Error('이 기기에 없음'); }, (v) => shown.push(v)))
      .resolves.toBe('새 값');
    await expect(staleFirst(async () => '새 값', undefined, (v) => shown.push(v))).resolves.toBe('새 값');
    expect(shown).toEqual([]);
  });

  it('서버 읽기가 실패하면 그 오류를 던지고, 그 뒤에 온 지난 값은 보여 주지 않는다', async () => {
    const fresh = pending<string>();
    const stale = pending<string>();
    const shown: string[] = [];
    const result = staleFirst(() => fresh.promise, () => stale.promise, (v) => shown.push(v));
    fresh.reject(new Error('연결 끊김'));
    await expect(result).rejects.toThrow('연결 끊김');
    stale.resolve('지난 값');
    await settle();
    expect(shown).toEqual([]);
  });

  it('지난 값을 보여 준 뒤 서버 읽기가 실패해도 보여 준 값은 그대로다', async () => {
    const fresh = pending<string>();
    const shown: string[] = [];
    const result = staleFirst(() => fresh.promise, async () => '지난 값', (v) => shown.push(v));
    await settle();
    fresh.reject(new Error('연결 끊김'));
    await expect(result).rejects.toThrow('연결 끊김');
    expect(shown).toEqual(['지난 값']);
  });
});
