import { expect, test } from 'vitest';
import { PRAYER_KEEP_DAYS, prayerCutoff, prayerDaysLeft } from '../../src/lib/prayerRetention';

const DAY = 86_400_000;
const now = new Date('2027-04-01T03:00:00Z');
const ago = (days: number) => new Date(now.getTime() - days * DAY);

test('보관 기간은 90일(2027-01-01 P의 결정)', () => {
  expect(PRAYER_KEEP_DAYS).toBe(90);
});

test('prayerCutoff: 지금에서 꼭 90일 앞', () => {
  expect(prayerCutoff(now)).toEqual(ago(90));
});

test('prayerDaysLeft: 남은 날을 올려 센다, 기간이 지나면 0 이하', () => {
  expect(prayerDaysLeft(now, now)).toBe(90);
  expect(prayerDaysLeft(ago(76), now)).toBe(14);
  expect(prayerDaysLeft(ago(89.5), now)).toBe(1);
  expect(prayerDaysLeft(ago(90), now)).toBe(0);
  expect(prayerDaysLeft(ago(120), now)).toBe(-30);
});

test('기간이 지났는지는 두 셈이 같게 말한다: cutoff 보다 먼저 온 글만 남은 날이 0 이하', () => {
  for (const days of [0, 30, 89.9, 90.1, 200]) {
    const at = ago(days);
    expect(at < prayerCutoff(now)).toBe(prayerDaysLeft(at, now) <= 0);
  }
});
