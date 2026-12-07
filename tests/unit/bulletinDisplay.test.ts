import { expect, it } from 'vitest';
import { classLabel, peopleLabel } from '../../src/lib/bulletinDisplay';

it('반 약칭만 풀고 자유롭게 지은 반 이름은 보존한다', () => {
  expect(classLabel(undefined)).toBe('');
  expect(classLabel('1-3')).toBe('1학년 3반');
  expect(classLabel('푸른반')).toBe('푸른반');
});
it('명단은 가운뎃점으로 나누고 호칭과 단체명은 유지한다', () => {
  expect(peopleLabel(null)).toBe('');
  expect(peopleLabel('윤가온 서이든')).toBe('윤가온 · 서이든');
  expect(peopleLabel('윤가온 학생, 서이든 학생')).toBe('윤가온 학생 · 서이든 학생');
  expect(peopleLabel('예배 인도')).toBe('예배 인도');
  expect(peopleLabel('리조이스 찬양팀')).toBe('리조이스 찬양팀');
});

it('직분과 단체명이 이어지는 공백은 유지하고 짧은 인명 목록만 나눈다', () => {
  for (const group of ['예배위원 안내위원', '청년부 대표단', '서기 위원', '한마음 선교회', '새가족 안내팀']) {
    expect(peopleLabel(group)).toBe(group);
  }
  expect(peopleLabel('윤봄 문솔')).toBe('윤봄 · 문솔');
  expect(peopleLabel('청년부 대표단, 예배위원 안내위원')).toBe('청년부 대표단 · 예배위원 안내위원');
});
