// 선생님 생일(staffBirthdays) ↔ 주보의 「이번 달 생일」. 순수 함수라 React·Firebase 없이 시험한다.
// 의도: docs/intent/teacher-birthdays.md — 월·일만 두고(태어난 해는 버린다), 음력은 그 해 양력 날짜로 바꿔 싣는다.
import type { Birthday, StaffBirthday } from '../types';
import { formatBirthday } from './dates';
import { DEFAULT_TITLE, withTitle } from './korean';
import { lunarInSolarYear } from './lunar';

export const STAFF_NAME_MAX = 20;

export type StaffRow = { name: string; birthday: string; lunar: boolean; title: string | null };

/** 양력 달마다의 날수(2월은 29일까지 받는다) */
const SOLAR_DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const pad = (n: number) => String(n).padStart(2, '0');

/**
 * 생일 칸 → 월-일과 음력 여부. 틀리면 undefined.
 * '03-05' · '3/5' · '3.5' · '0305' 와 엑셀의 '79.03.05'(해는 버린다)를 읽고,
 * 뒤의 (-)·(음)·음력 은 음력, (+)·(양)·양력 이나 표시 없음은 양력이다. 앞에 붙인 '음력 3-5' 도 읽는다.
 */
export function parseStaffBirthday(raw: string): { birthday: string; lunar: boolean } | undefined {
  let text = raw.trim();
  let mark: string | undefined;
  const tail = /^(.*?)\s*(?:\(\s*(\+|-|양력|음력|양|음)\s*\)|(양력|음력))$/.exec(text);
  const head = /^(양력|음력)\s*(.+)$/.exec(text);
  if (tail) {
    text = tail[1];
    mark = tail[2] ?? tail[3];
  } else if (head) {
    text = head[2];
    mark = head[1];
  }
  const lunar = mark === '-' || mark === '음' || mark === '음력';

  const full = /^(?:\d{2}|\d{4})[.\-/](\d{1,2})[.\-/](\d{1,2})$/.exec(text);
  const short = /^(\d{1,2})[.\-/](\d{1,2})$/.exec(text) ?? /^(\d{2})(\d{2})$/.exec(text);
  const m = full ?? short;
  if (!m) return undefined;
  const month = Number(m[1]);
  const day = Number(m[2]);
  // 음력 달은 길어야 30일, 양력은 그 달의 날수까지(2월은 29일까지)
  if (month < 1 || month > 12 || day < 1 || day > (lunar ? 30 : SOLAR_DAYS[month - 1])) return undefined;
  return { birthday: `${pad(month)}-${pad(day)}`, lunar };
}

/**
 * 엑셀에서 이름 옆 칸까지 함께 복사해 오는 전화번호 칸(저장하지 않고 버린다).
 * 0이나 +로 시작하는 9자리 이상만 전화번호로 본다 — 잘못 적힌 생일(1979.03.005)을 전화번호로 여겨 버리지 않게.
 */
const looksLikePhone = (cell: string) =>
  /^[0+][\d\s+().-]+$/.test(cell) && cell.replace(/\D/g, '').length >= 9 && parseStaffBirthday(cell) === undefined;

const BIRTHDAY_FORMAT = '생일 형식이 맞지 않아요 (예: 03-05, 음력이면 03-05 음력)';

/** 이름에는 숫자를 두지 않는다(전화번호·태어난 해가 딸려 들어오지 않게 — firestore.rules 와 같다). */
export const hasDigit = (text: string) => /[0-9０-９]/.test(text);

/**
 * 선생님 생일에 붙이는 호칭은 이 넷 가운데 하나다(2027-01-02 P의 결정). firestore.rules 와 같다.
 * 고르지 않으면 「선생님」이고, 그때는 title 칸을 두지 않는다.
 */
export const STAFF_TITLES: readonly string[] = ['목사님', '선생님', '부장님', '부감님'];

/** 저장할 호칭: 넷 가운데 하나면 그대로, 「선생님」이거나 그 밖의 글이면 없음(= 선생님). */
export function staffTitle(title?: string | null): string | undefined {
  const t = title?.trim();
  return t && t !== DEFAULT_TITLE && STAFF_TITLES.includes(t) ? t : undefined;
}

export interface StaffPaste {
  rows: StaffRow[];
  errors: { line: number; message: string }[];
  /** 생일 뒤에 호칭이 아닌 칸이 있어 그 칸을 버린 줄 번호 */
  dropped: number[];
}

/**
 * 붙여 넣은 명단: 한 줄에 이름, 생일, 호칭(없어도 됨). 탭이 있으면 탭으로만(엑셀), 없으면 쉼표로 나눈다.
 * 생일은 이름 바로 다음 칸, 그 칸이 전화번호면 그다음 칸 — 자리를 넘겨 가며 찾지 않는다
 * (생일 칸이 비었거나 틀렸을 때 뒤의 담당 반 「1-2」가 생일로 읽히지 않게).
 */
export function parseStaffRows(text: string): StaffPaste {
  const rows: StaffRow[] = [];
  const errors: { line: number; message: string }[] = [];
  const dropped: number[] = [];
  text.split(/\r?\n/).forEach((raw, i) => {
    if (raw.trim() === '') return;
    const line = i + 1;
    const cells = raw.split(raw.includes('\t') ? '\t' : ',').map((c) => c.trim());
    const name = cells[0] ?? '';
    const at = looksLikePhone(cells[1] ?? '') ? 2 : 1;
    const birthday = cells[at] ?? '';
    const rest = cells.slice(at + 1);
    const parsed = parseStaffBirthday(birthday);
    if (name === '') errors.push({ line, message: `${line}줄: 이름이 없어요` });
    else if (name.length > STAFF_NAME_MAX) errors.push({ line, message: `${line}줄: 이름은 ${STAFF_NAME_MAX}자까지 적을 수 있어요` });
    else if (hasDigit(name)) errors.push({ line, message: `${line}줄: 이름에 숫자가 들어 있어요` });
    else if (!parsed) errors.push({ line, message: `${line}줄: ${BIRTHDAY_FORMAT}` });
    else {
      const extra = rest.filter((c) => c !== '');
      // 엑셀에서 옆 칸(담당 반·메모)까지 끌어 복사해도 그 칸이 이름 뒤에 붙어 주보에 실리지 않게,
      // 호칭은 정해진 넷일 때만 받고 나머지 칸은 버린다.
      const given = extra.find((c) => STAFF_TITLES.includes(c));
      if (extra.length > (given ? 1 : 0)) dropped.push(line);
      rows.push({ name, ...parsed, title: staffTitle(given) ?? null });
    }
  });
  return { rows, errors, dropped };
}

/** 그 해에 실제로 오는 양력 날짜들('MM-DD'). 양력 생일은 그대로 하나, 음력은 계산하지 못하면 null. */
export function staffDatesInYear(b: Pick<StaffBirthday, 'birthday' | 'lunar'>, year: number): string[] | null {
  if (!b.lunar) return [b.birthday];
  const [month, day] = b.birthday.split('-').map(Number);
  return lunarInSolarYear(year, month, day);
}

/**
 * 주보 날짜(yyyy-mm-dd)와 같은 달에 생일인 선생님을 날짜순 → 이름순으로.
 * 음력 생일은 그 해의 양력 날짜로 바꿔서 본다. 계산하지 못하는 해에는 싣지 않는다(틀린 날짜보다 낫다).
 */
export function staffBirthdaysInMonth(
  staff: readonly StaffBirthday[],
  dateId: string,
): { name: string; title?: string; date: string }[] {
  const year = Number(dateId.slice(0, 4));
  const month = dateId.slice(5, 7);
  return staff
    .flatMap((s) =>
      (staffDatesInYear(s, year) ?? [])
        .filter((date) => date.slice(0, 2) === month)
        .map((date) => ({ name: s.name, ...(s.title ? { title: s.title } : {}), date })),
    )
    .sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name, 'ko'));
}

/** 주보에 실을 모양: 이름 뒤에 호칭을 붙인다("한가람 선생님"). */
export function staffToBirthdays(staff: readonly StaffBirthday[], dateId: string): Birthday[] {
  return staffBirthdaysInMonth(staff, dateId).map((b) => ({ name: withTitle(b.name, b.title), date: b.date }));
}

/**
 * 관리 화면의 생일 글을 줄이 꺾여도 되는 자리에서 나눈 조각들. 음력이면 그 해의 양력 날짜를 함께 알린다.
 * 조각 안에서는 꺾지 않는다(「12월 / 22일」처럼 날짜가 갈라지지 않게).
 */
export function staffBirthdayLabelParts(b: Pick<StaffBirthday, 'birthday' | 'lunar'>, year: number): string[] {
  if (!b.lunar) return [formatBirthday(b.birthday)];
  const lunar = `음력 ${formatBirthday(b.birthday)} ·`;
  const dates = staffDatesInYear(b, year);
  if (dates === null) return [lunar, `${year}년 날짜는 계산하지 못해요`];
  if (dates.length === 0) return [lunar, `${year}년에는 없어요`];
  if (dates.length === 1) return [lunar, `${year}년에는 ${formatBirthday(dates[0])}`];
  // 동짓달·섣달 생일은 양력 한 해에 두 번 오기도 한다
  return [lunar, `${year}년에는 ${formatBirthday(dates[0])}과`, `${formatBirthday(dates[1])},`, '두 번 와요'];
}

/** 관리 화면의 생일 글(한 줄). */
export function staffBirthdayLabel(b: Pick<StaffBirthday, 'birthday' | 'lunar'>, year: number): string {
  return staffBirthdayLabelParts(b, year).join(' ');
}
