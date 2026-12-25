import { afterEach, expect, test, vi } from 'vitest';
import { nextTheme, readTheme, saveTheme } from '../../src/ui/theme';

afterEach(() => vi.unstubAllGlobals());

test.each([null, '', 'auto', 'DARK', 'light'])('저장값이 %s이면 밝게 시작한다', (value) => {
  vi.stubGlobal('localStorage', { getItem: () => value });
  expect(readTheme()).toBe('light');
});

test('한 번씩 누를 때마다 두 화면을 오가며 이 기기에 선택을 기억한다', () => {
  const values = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: values.get.bind(values), setItem: values.set.bind(values) });
  saveTheme(nextTheme(readTheme()));
  expect(values.get('jd-theme')).toBe('dark');
  expect(readTheme()).toBe('dark');
  saveTheme(nextTheme(readTheme()));
  expect(values.get('jd-theme')).toBe('light');
  expect(readTheme()).toBe('light');
});

test('저장소가 막혀도 밝게 시작하고 선택한 값으로 계속 전환할 수 있다', () => {
  const blocked = () => { throw new Error('저장소 접근 거부'); };
  vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked });
  expect(readTheme()).toBe('light');
  const dark = nextTheme(readTheme());
  expect(() => saveTheme(dark)).not.toThrow();
  expect(dark).toBe('dark');
  expect(nextTheme(dark)).toBe('light');
});
