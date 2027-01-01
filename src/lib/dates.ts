const DATE_ID_RE = /^\d{4}-\d{2}-\d{2}$/;

const pad = (n: number) => String(n).padStart(2, '0');

export function fromDateId(id: string): Date {
  const [y, m, d] = id.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function toDateId(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function isDateId(s: string): boolean {
  return DATE_ID_RE.test(s);
}

export function addDays(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}

/**
 * 「이번 주」 주일. 일 → 당일, 금·토 → 다가오는 주일, 월~목 → 지난 일요일 (로컬 시간, 0시).
 * 금요일 0시부터 새 주보·새 소식으로 넘어간다(2027-01-01 결정: 토요일에서 금요일로 당김).
 */
export function nearestSunday(now: Date): Date {
  const day = now.getDay();
  const offset = day >= 5 ? 7 - day : -day;
  return addDays(now, offset);
}

export function weekContains(dateId: string, startDate: string, endDate: string): boolean {
  return dateId >= startDate && dateId <= endDate;
}

/** birthday: MM-DD. 주일 ±3일(양끝 포함) 안이면 true. */
export function isBirthdayWeek(birthday: string, sundayId: string): boolean {
  const sunday = fromDateId(sundayId);
  const [m, d] = birthday.split('-').map(Number);
  const from = addDays(sunday, -3).getTime();
  const to = addDays(sunday, 3).getTime();
  return [-1, 0, 1].some((dy) => {
    const t = new Date(sunday.getFullYear() + dy, m - 1, d).getTime();
    return t >= from && t <= to;
  });
}

/**
 * 출석을 세는 한 해의 첫날: 그 주일이 든 해의 01-01. 출석은 해마다 새로 센다
 * (2027-01-01 결정: 학기가 아니라 새해부터 연말까지를 한 묶음으로 본다).
 */
export function yearStart(sundayId: string): string {
  return `${sundayId.slice(0, 4)}-01-01`;
}

/** "2026-11-08" → "11월 8일" */
export function formatMonthDay(dateId: string): string {
  const [, m, d] = dateId.split('-').map(Number);
  return `${m}월 ${d}일`;
}

/** 생일 "03-05" → "3월 5일" */
export function formatBirthday(mmdd: string): string {
  const [m, d] = mmdd.split('-').map(Number);
  return `${m}월 ${d}일`;
}

/** from 이후 첫 주일부터 to 까지의 주일 날짜(양끝 포함, 오름차순). */
export function sundaysBetween(from: string, to: string): string[] {
  const start = fromDateId(from);
  let cur = addDays(start, (7 - start.getDay()) % 7);
  const out: string[] = [];
  for (let id = toDateId(cur); id <= to; cur = addDays(cur, 7), id = toDateId(cur)) out.push(id);
  return out;
}

/** "2026-11-08" 에 n일을 더한 날짜 ID */
export function shiftDateId(dateId: string, days: number): string {
  return toDateId(addDays(fromDateId(dateId), days));
}

/** from → to 가 몇 주인지(반올림, to 가 앞이면 음수) */
export function weeksBetween(from: string, to: string): number {
  return Math.round((fromDateId(to).getTime() - fromDateId(from).getTime()) / (7 * 864e5));
}

/** 저장 시각을 "방금 / 3분 전 / 2시간 전 / 4일 전 / 11월 2일" 로. */
export function formatAgo(atMs: number, nowMs: number): string {
  const sec = Math.max(0, (nowMs - atMs) / 1000);
  if (sec < 60) return '방금';
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}분 전`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}시간 전`;
  const day = Math.floor(hr / 24);
  if (day < 7) return `${day}일 전`;
  return formatMonthDay(toDateId(new Date(atMs)));
}

export function homeGreeting(today: Date): string {
  const weekday = today.getDay();
  if (weekday === 0) return '오늘은 함께 예배하는 주일이에요.';
  const next = addDays(today, 7 - weekday);
  return `다음 주일은 ${formatMonthDay(toDateId(next))}이에요.`;
}

/** 홈에서 실제로 조회한 주일과 오늘의 관계를 읽어 준다. 금·토요일에는 다가오는 주일 자료를 쓴다. */
export function homeSundayLabel(sundayId: string, todayId: string): string {
  const date = formatMonthDay(sundayId);
  if (sundayId < todayId) return `지난 주일 ${date}`;
  if (sundayId > todayId) return `다가오는 주일 ${date}`;
  return `${date} 주일`;
}
