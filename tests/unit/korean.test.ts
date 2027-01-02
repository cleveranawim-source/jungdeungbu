import { expect, test } from 'vitest';
import { DEFAULT_TITLE, splitTitle, TITLE_PRESETS, vocative, withTitle } from '../../src/lib/korean';

test('받침 있으면 아', () => {
  expect(vocative('김하늘')).toBe('김하늘아');
  expect(vocative('최별')).toBe('최별아');
});
test('받침 없으면 야', () => {
  expect(vocative('이바다')).toBe('이바다야');
  expect(vocative('한빛나')).toBe('한빛나야');
});
test('한글이 아니면 야', () => {
  expect(vocative('Lee')).toBe('Lee야');
  expect(vocative('민준2')).toBe('민준2야');
});


test('호칭이 없거나 비면 선생님', () => {
  expect(withTitle('김하나')).toBe('김하나 선생님');
  expect(withTitle('김하나', '')).toBe('김하나 선생님');
  expect(withTitle('김하나', '   ')).toBe('김하나 선생님');
  expect(DEFAULT_TITLE).toBe('선생님');
});
test('호칭이 있으면 그 호칭', () => {
  expect(withTitle('이승열', '목사님')).toBe('이승열 목사님');
  expect(withTitle('박은혜', ' 부장 집사님 ')).toBe('박은혜 부장 집사님');
});
test('자주 쓰는 호칭 목록', () => {
  expect(TITLE_PRESETS).toEqual(['목사님', '전도사님', '선생님', '부장님', '부감님']);
});

test('생일 칸: 이름 뒤의 호칭(「님」으로 끝나는 마지막 낱말)만 떼어 낸다', () => {
  expect(splitTitle('한가람 선생님')).toEqual(['한가람', '선생님']);
  expect(splitTitle('도담 교육전도사님')).toEqual(['도담', '교육전도사님']);
  expect(splitTitle('남궁 가온 목사님')).toEqual(['남궁 가온', '목사님']);
  // 학생 이름과 손으로 고친 글은 그대로 둔다
  expect(splitTitle('김하늘')).toEqual(['김하늘', null]);
  expect(splitTitle('김 하늘')).toEqual(['김 하늘', null]);
  expect(splitTitle('선생님')).toEqual(['선생님', null]);
  expect(splitTitle(' 선생님')).toEqual([' 선생님', null]);
  // 띄어 쓴 이름의 끝 낱말이 「님」으로 끝나도 두 글자면 이름이다
  expect(splitTitle('김 별님')).toEqual(['김 별님', null]);
  // 「님」으로 끝나지 않는 호칭은 나누지 않는다(글은 그대로 보인다)
  expect(splitTitle('한가람 교사')).toEqual(['한가람 교사', null]);
  expect(splitTitle('남궁 가온\u3000선생님')).toEqual(['남궁 가온', '선생님']);
});
