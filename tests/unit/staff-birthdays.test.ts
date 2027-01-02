import { expect, test } from 'vitest';
import { mergeBirthdays } from '../../src/lib/bulletin';
import {
  parseStaffBirthday,
  parseStaffRows,
  staffBirthdayLabel,
  staffBirthdaysInMonth,
  staffToBirthdays,
} from '../../src/lib/staffBirthdays';

// 이름·생일은 모두 꾸며 낸 것이다.

test('생일 칸: 월-일, 엑셀의 yy.mm.dd(+)·(-), 음력·양력 글자', () => {
  expect(parseStaffBirthday('03-05')).toEqual({ birthday: '03-05', lunar: false });
  expect(parseStaffBirthday('3/5')).toEqual({ birthday: '03-05', lunar: false });
  expect(parseStaffBirthday('0305')).toEqual({ birthday: '03-05', lunar: false });
  expect(parseStaffBirthday('3.5')).toEqual({ birthday: '03-05', lunar: false });
  expect(parseStaffBirthday('79.03.05(+)')).toEqual({ birthday: '03-05', lunar: false });
  expect(parseStaffBirthday('79.3.05(-)')).toEqual({ birthday: '03-05', lunar: true });
  expect(parseStaffBirthday('1979-03-05')).toEqual({ birthday: '03-05', lunar: false });
  expect(parseStaffBirthday('03-05 음력')).toEqual({ birthday: '03-05', lunar: true });
  expect(parseStaffBirthday('음력 3-5')).toEqual({ birthday: '03-05', lunar: true });
  expect(parseStaffBirthday('03-05(음)')).toEqual({ birthday: '03-05', lunar: true });
  expect(parseStaffBirthday('03-05 (양력)')).toEqual({ birthday: '03-05', lunar: false });
});

test('생일 칸: 틀린 것은 undefined — 빈 칸, 없는 달·날, 음력 31일, 전화번호', () => {
  for (const raw of ['', '13-01', '03-32', '삼월 오일', '12-31 음력', '010-1234-5678', '79.13.05(+)', '02-30', '04-31', '79.06.31(+)']) {
    expect(parseStaffBirthday(raw), raw).toBeUndefined();
  }
  expect(parseStaffBirthday('12-30 음력')).toEqual({ birthday: '12-30', lunar: true });
});

test('붙여 넣기: 이름, 생일, 호칭(없으면 비움). 전화번호 칸은 버린다', () => {
  const { rows, errors } = parseStaffRows(
    '한가람\t010-1234-5678\t79.03.05(+)\n\n 윤슬 , 11-25 음력 \n도담, 0712, 목사님\n',
  );
  expect(errors).toEqual([]);
  expect(rows).toEqual([
    { name: '한가람', birthday: '03-05', lunar: false, title: null },
    { name: '윤슬', birthday: '11-25', lunar: true, title: null },
    { name: '도담', birthday: '07-12', lunar: false, title: '목사님' },
  ]);
});

test('붙여 넣기: 생일 뒤 칸은 정해진 호칭(목사님·선생님·부장님·부감님)일 때만 받고, 나머지는 버린다', () => {
  // 엑셀에서 담당 반·메모 칸까지 끌어 복사해도 그 칸이 이름 뒤에 붙어 주보에 실리지 않는다
  const { rows, errors, dropped } = parseStaffRows(
    [
      '한가람\t010-1234-5678\t79.03.05(+)\t1학년\t1반',
      '윤슬, 11-25 음력, 부장님',
      '도담, 07-12, 2-1 담임, 목사님',
      '마루, 04-08, 1979',
      '보미, 09-30, 1234567',
      '가온, 03-08, 아주아주아주아주긴호칭이신님',
      '나린, 05-01, 목사',
      '새론, 05-02, 전도사님',
      '아람, 05-03, 선생님',
      '예솔, 05-04, 부감님',
      // 탭으로 온 줄은 쉼표에서 다시 가르지 않는다: 메모 속 「윤슬 어머님」이 호칭이 되지 않는다
      '다솜\t010-1234-5678\t79.03.05(+)\t2반 연락처, 윤슬 어머님',
      '라온\t06-02\t윤슬 어머님',
    ].join('\n'),
  );
  expect(errors).toEqual([]);
  expect(rows.map((r) => [r.name, r.title])).toEqual([
    ['한가람', null], ['윤슬', '부장님'], ['도담', '목사님'], ['마루', null], ['보미', null], ['가온', null], ['나린', null],
    ['새론', null], ['아람', null], ['예솔', '부감님'], ['다솜', null], ['라온', null],
  ]);
  expect(dropped).toEqual([1, 3, 4, 5, 6, 7, 8, 11, 12]);
});

test('붙여 넣기: 생일은 이름 다음 칸(전화번호가 끼면 그다음 칸)에서만 읽는다', () => {
  // 생일 칸이 비었거나 틀렸을 때 뒤의 담당 반 「1-2」를 생일로 읽지 않는다
  const { rows, errors } = parseStaffRows(
    [
      '한가람\t010-1234-5678\t1979.03.005\t1-2',
      '윤슬\t010-1234-5678\t\t1-2',
      '도담\t\t79.03.05(-)',
      '마루\t1234-5678\t79.03.05(-)',
      '보미\t02-123-4567\t79.3.05(-)',
      '가온\t+82 10-1234-5678\t04-08',
    ].join('\n'),
  );
  expect(errors.map((e) => e.line)).toEqual([1, 2, 3, 4]);
  expect(rows).toEqual([
    { name: '보미', birthday: '03-05', lunar: true, title: null },
    { name: '가온', birthday: '04-08', lunar: false, title: null },
  ]);
});

test('붙여 넣기: 고칠 줄은 빼고 줄 번호와 함께 알린다', () => {
  const { rows, errors } = parseStaffRows('\t03-05\n한가람\n한가람\t3월5일\n010-1234-5678\t03-05\n한가람2\t03-05');
  expect(rows).toEqual([]);
  expect(errors).toEqual([
    { line: 1, message: '1줄: 이름이 없어요' },
    { line: 2, message: '2줄: 생일 형식이 맞지 않아요 (예: 03-05, 음력이면 03-05 음력)' },
    { line: 3, message: '3줄: 생일 형식이 맞지 않아요 (예: 03-05, 음력이면 03-05 음력)' },
    { line: 4, message: '4줄: 이름에 숫자가 들어 있어요' },
    { line: 5, message: '5줄: 이름에 숫자가 들어 있어요' },
  ]);
});

const STAFF = [
  { name: '한가람', birthday: '04-11', lunar: false },
  { name: '윤슬', birthday: '03-05', lunar: true },
  { name: '도담', birthday: '04-02', lunar: false, title: '목사님' },
  { name: '마루', birthday: '11-25', lunar: true },
  { name: '보미', birthday: '09-30', lunar: false },
];

test('그 달 생일: 양력은 그대로, 음력은 그 해 양력 날짜로 바꿔서 날짜순', () => {
  // 음력 3월 5일은 2027년에 양력 4월 11일
  expect(staffBirthdaysInMonth(STAFF, '2027-04-18')).toEqual([
    { name: '도담', title: '목사님', date: '04-02' },
    { name: '윤슬', date: '04-11' },
    { name: '한가람', date: '04-11' },
  ]);
  // 적힌 숫자의 달(3월)에는 나오지 않는다
  expect(staffBirthdaysInMonth(STAFF, '2027-03-07')).toEqual([]);
});

test('그 달 생일: 음력 생일이 그 해에 두 번이면 달마다 한 번씩, 없는 해에는 나오지 않는다', () => {
  expect(staffBirthdaysInMonth(STAFF, '2027-01-03')).toEqual([{ name: '마루', date: '01-02' }]);
  expect(staffBirthdaysInMonth(STAFF, '2027-12-05')).toEqual([{ name: '마루', date: '12-22' }]);
  expect(staffBirthdaysInMonth(STAFF, '2028-01-02')).toEqual([]);
  expect(staffBirthdaysInMonth(STAFF, '2028-12-03')).toEqual([]);
});

test('표에 없는 해(2051년부터)에는 음력 생일을 싣지 않는다(틀린 날짜로 싣지 않는다)', () => {
  expect(staffBirthdaysInMonth(STAFF, '2051-04-02')).toEqual([
    { name: '도담', title: '목사님', date: '04-02' },
    { name: '한가람', date: '04-11' },
  ]);
});

test('주보에 실을 이름: 호칭을 붙인다(없으면 선생님)', () => {
  expect(staffToBirthdays(STAFF, '2027-04-18')).toEqual([
    { name: '도담 목사님', date: '04-02' },
    { name: '윤슬 선생님', date: '04-11' },
    { name: '한가람 선생님', date: '04-11' },
  ]);
});

test('학생 생일과 합칠 때는 날짜순, 같은 날은 이름순', () => {
  expect(
    mergeBirthdays(
      [{ name: '김하늘', date: '04-11' }, { name: '이바다', date: '04-01' }],
      [{ name: '도담 목사님', date: '04-02' }, { name: '윤슬 선생님', date: '04-11' }],
    ),
  ).toEqual([
    { name: '이바다', date: '04-01' },
    { name: '도담 목사님', date: '04-02' },
    { name: '김하늘', date: '04-11' },
    { name: '윤슬 선생님', date: '04-11' },
  ]);
});

test('관리 화면의 생일 글: 음력이면 올해 양력 날짜를 함께 알린다', () => {
  expect(staffBirthdayLabel({ birthday: '04-11', lunar: false }, 2027)).toBe('4월 11일');
  expect(staffBirthdayLabel({ birthday: '03-05', lunar: true }, 2027)).toBe('음력 3월 5일 · 2027년에는 4월 11일');
  expect(staffBirthdayLabel({ birthday: '11-25', lunar: true }, 2027)).toBe('음력 11월 25일 · 2027년에는 1월 2일과 12월 22일, 두 번 와요');
  expect(staffBirthdayLabel({ birthday: '11-25', lunar: true }, 2028)).toBe('음력 11월 25일 · 2028년에는 없어요');
  expect(staffBirthdayLabel({ birthday: '03-05', lunar: true }, 2051)).toBe('음력 3월 5일 · 2051년 날짜는 계산하지 못해요');
});
