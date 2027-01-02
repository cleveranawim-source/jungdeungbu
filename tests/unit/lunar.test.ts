import { expect, test } from 'vitest';
import { LUNAR_FROM, LUNAR_TO, lunarInSolarYear } from '../../src/lib/lunar';

// 기대값은 한국천문연구원 자료로 만든 다른 표(korean-lunar-calendar 0.4.0)에서 따로 뽑았다.

test('명절로 확인: 설날(1월 1일)·부처님오신날(4월 8일)·추석(8월 15일)', () => {
  expect(lunarInSolarYear(2026, 1, 1)).toEqual(['02-17']);
  expect(lunarInSolarYear(2026, 8, 15)).toEqual(['09-25']);
  expect(lunarInSolarYear(2027, 1, 1)).toEqual(['02-07']); // 중국 달력은 2월 6일 — 한국 날짜여야 한다
  expect(lunarInSolarYear(2027, 4, 8)).toEqual(['05-13']);
  expect(lunarInSolarYear(2027, 8, 15)).toEqual(['09-15']);
  expect(lunarInSolarYear(2027, 3, 5)).toEqual(['04-11']);
});

test('윤달이 낀 해에는 윤달만큼 뒤로 밀린다(2028년 윤5월)', () => {
  expect(lunarInSolarYear(2028, 5, 29)).toEqual(['06-21']);
  expect(lunarInSolarYear(2028, 6, 1)).toEqual(['07-22']);
  expect(lunarInSolarYear(2028, 8, 15)).toEqual(['10-03']);
});

test('음력 섣달은 이듬해 1·2월에 온다: 그 양력 해의 날짜로 돌려준다', () => {
  expect(lunarInSolarYear(2027, 12, 30)).toEqual(['02-06']); // 음력 2026년 12월 30일
  expect(lunarInSolarYear(2028, 12, 29)).toEqual(['01-25']); // 음력 2027년 12월 29일
});

test('양력 한 해에 두 번 오거나 한 번도 오지 않는 음력 날짜가 있다', () => {
  expect(lunarInSolarYear(2027, 11, 25)).toEqual(['01-02', '12-22']);
  expect(lunarInSolarYear(2028, 11, 25)).toEqual([]);
  expect(lunarInSolarYear(2029, 11, 25)).toEqual(['01-09', '12-29']);
});

test('그 해 그 달에 30일이 없으면 그 달의 마지막 날(29일)로 본다', () => {
  expect(lunarInSolarYear(2027, 1, 29)).toEqual(['03-07']);
  expect(lunarInSolarYear(2027, 1, 30)).toEqual(['03-07']);
});

test('표에 없는 해와 없는 날짜는 null(짐작하지 않는다)', () => {
  expect(lunarInSolarYear(LUNAR_FROM - 1, 1, 1)).toBeNull();
  expect(lunarInSolarYear(LUNAR_TO + 1, 1, 1)).toBeNull();
  expect(lunarInSolarYear(LUNAR_FROM, 1, 1)).not.toBeNull();
  expect(lunarInSolarYear(LUNAR_TO, 12, 30)).not.toBeNull();
  expect(lunarInSolarYear(2027, 13, 1)).toBeNull();
  expect(lunarInSolarYear(2027, 0, 1)).toBeNull();
  expect(lunarInSolarYear(2027, 1, 31)).toBeNull();
  expect(lunarInSolarYear(2027, 1, 0)).toBeNull();
});
