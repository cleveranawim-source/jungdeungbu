/**
 * 기도 제목(과 함께 받은 이메일)을 갖고 있는 기간. 2027-01-01 P의 결정: 보낸 날부터 석 달(90일).
 * 누가 보냈는지 알고 기도하려고 받는 것이라, 그 뒤에는 갖고 있을 까닭이 없다.
 */
export const PRAYER_KEEP_DAYS = 90;

const DAY = 86_400_000;

/** 이 시각보다 먼저 온 글은 기간이 지났다. */
export function prayerCutoff(now: Date): Date {
  return new Date(now.getTime() - PRAYER_KEEP_DAYS * DAY);
}

/** 지워지기까지 남은 날(올림). 0 이하면 기간이 지났다. */
export function prayerDaysLeft(createdAt: Date, now: Date): number {
  return Math.ceil((createdAt.getTime() + PRAYER_KEEP_DAYS * DAY - now.getTime()) / DAY);
}
