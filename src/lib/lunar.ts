// 음력(한국) → 양력. 선생님 생일 가운데 음력으로 쇠는 분의 그 해 양력 날짜를 구한다.
//
// 표 한 줄 = 음력 한 해: [음력 해, 그 해 1월 1일의 양력 날짜, 윤달, 달마다 날수]
//  - 윤달: 0 이면 없음. n 이면 n월 다음에 윤n월이 있다.
//  - 날수: 달 순서대로(윤달 포함) '1' = 30일, '0' = 29일.
// 만든 방법(2027-01-02): ICU 의 한국 음력(dangi)으로 뽑고, 한국천문연구원 자료로 만든
// korean-lunar-calendar 0.4.0 과 2025-01-29 ~ 2050-12-31 의 모든 날을 하루씩 견주어 같음을 확인했다.
// 2051년부터 쓰려면 같은 방법으로 줄을 더한다(LUNAR_TO 도 함께).
const YEARS: readonly (readonly [year: number, start: string, leap: number, months: string])[] = [
  [2025, '2025-01-29', 6, '1010010101110'],
  [2026, '2026-02-17', 0, '101001010111'],
  [2027, '2027-02-07', 0, '010100100111'],
  [2028, '2028-01-27', 5, '0110100100110'],
  [2029, '2029-02-13', 0, '110110010011'],
  [2030, '2030-02-03', 0, '010110101010'],
  [2031, '2031-01-23', 3, '1010101101010'],
  [2032, '2032-02-11', 0, '100101101101'],
  [2033, '2033-01-31', 11, '0100101011101'],
  [2034, '2034-02-19', 0, '010010101110'],
  [2035, '2035-02-08', 0, '101001001101'],
  [2036, '2036-01-28', 6, '1101001001101'],
  [2037, '2037-02-15', 0, '110100100101'],
  [2038, '2038-02-04', 0, '110101010010'],
  [2039, '2039-01-24', 5, '1101101010100'],
  [2040, '2040-02-12', 0, '101101101010'],
  [2041, '2041-02-01', 0, '100101101101'],
  [2042, '2042-01-22', 2, '0100101011011'],
  [2043, '2043-02-10', 0, '010010011011'],
  [2044, '2044-01-30', 7, '1010010010111'],
  [2045, '2045-02-17', 0, '101001001011'],
  [2046, '2046-02-06', 0, '101100100101'],
  [2047, '2047-01-26', 5, '1011010100101'],
  [2048, '2048-02-14', 0, '011011010100'],
  [2049, '2049-02-02', 0, '101011011010'],
  [2050, '2050-01-23', 3, '1001010110110'],
];

/** 이 표로 날짜를 구할 수 있는 양력 해(양끝 포함). 양력 한 해에는 음력 두 해가 걸치므로 표의 첫 해는 쓰지 못한다. */
export const LUNAR_FROM = YEARS[0][0] + 1;
export const LUNAR_TO = YEARS[YEARS.length - 1][0];

const daysIn = (months: string, index: number) => (months[index] === '1' ? 30 : 29);

/** 음력 해의 (평달) 월·일 → 양력 날짜. 그 달에 30일이 없으면 그 달의 마지막 날로 본다. */
function solarDate(row: (typeof YEARS)[number], month: number, day: number): Date {
  const [, start, leap, months] = row;
  // 윤달 뒤의 달은 한 칸씩 밀린다
  const index = month - 1 + (leap !== 0 && leap < month ? 1 : 0);
  let offset = Math.min(day, daysIn(months, index)) - 1;
  for (let i = 0; i < index; i++) offset += daysIn(months, i);
  const [y, m, d] = start.split('-').map(Number);
  return new Date(y, m - 1, d + offset);
}

/**
 * 음력 월·일이 양력 solarYear 해 안에서 오는 날짜('MM-DD', 이른 날부터).
 * 대개 하루지만 음력 동짓달·섣달은 한 해에 두 번 오거나 한 번도 오지 않는다.
 * 윤달에 태어난 분도 평달로 센다. 표에 없는 해, 없는 월·일이면 null.
 */
export function lunarInSolarYear(solarYear: number, lunarMonth: number, lunarDay: number): string[] | null {
  if (!Number.isInteger(solarYear) || solarYear < LUNAR_FROM || solarYear > LUNAR_TO) return null;
  if (!Number.isInteger(lunarMonth) || lunarMonth < 1 || lunarMonth > 12) return null;
  if (!Number.isInteger(lunarDay) || lunarDay < 1 || lunarDay > 30) return null;
  const out: string[] = [];
  for (const lunarYear of [solarYear - 1, solarYear]) {
    const row = YEARS.find((r) => r[0] === lunarYear);
    if (!row) return null;
    const date = solarDate(row, lunarMonth, lunarDay);
    if (date.getFullYear() !== solarYear) continue;
    out.push(`${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`);
  }
  return out;
}
