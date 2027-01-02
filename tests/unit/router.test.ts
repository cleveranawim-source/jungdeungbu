import { expect, test } from 'vitest';
import { canonicalHash, openHref, parseHash, teacherHref } from '../../src/app/router';

const T = 'AbCdEfGhIjKlMnOpQrSt_-'; // 예전 개인 링크의 토큰(22자 base64url)

test('빈 주소는 누구나 보는 이번 주 주보', () => {
  for (const hash of ['', '#', '#/']) expect(parseHash(hash)).toEqual({ kind: 'open', tab: 'bulletin' });
});
test('모르는 주소도 주보', () => {
  expect(parseHash('#/x/y')).toEqual({ kind: 'open', tab: 'bulletin' });
  expect(parseHash('#/me')).toEqual({ kind: 'open', tab: 'bulletin' });
});
test('공통 화면: 지난 주보·말씀·기도', () => {
  expect(parseHash('#/bulletin/2026-11-01')).toEqual({ kind: 'open', tab: 'bulletin', sub: '2026-11-01' });
  expect(parseHash('#/bulletin/')).toEqual({ kind: 'open', tab: 'bulletin' });
  expect(parseHash('#/sermon')).toEqual({ kind: 'open', tab: 'sermon' });
  expect(parseHash('#/sermon/2026-11-08')).toEqual({ kind: 'open', tab: 'sermon', sub: '2026-11-08' });
  expect(parseHash('#/prayer')).toEqual({ kind: 'open', tab: 'prayer' });
  // 기도에는 안쪽 화면이 없다
  expect(parseHash('#/prayer/anything')).toEqual({ kind: 'open', tab: 'prayer' });
});
test('아래 탭 다섯: 이번 주·소식·우리 반·안내·리조이스, 안내 안쪽은 지난 주보 목록뿐', () => {
  expect(parseHash('#/news')).toEqual({ kind: 'open', tab: 'news' });
  expect(parseHash('#/class')).toEqual({ kind: 'open', tab: 'class' });
  expect(parseHash('#/guide')).toEqual({ kind: 'open', tab: 'guide' });
  expect(parseHash('#/guide/archive')).toEqual({ kind: 'open', tab: 'guide', sub: 'archive' });
  // 탭 안쪽 화면이 없는 주소는 탭으로 모은다(반 이름·학생을 주소에 싣는 길을 두지 않는다)
  expect(parseHash('#/news/anything')).toEqual({ kind: 'open', tab: 'news' });
  expect(parseHash('#/class/anything')).toEqual({ kind: 'open', tab: 'class' });
  expect(parseHash('#/guide/anything')).toEqual({ kind: 'open', tab: 'guide' });
  expect(canonicalHash(parseHash('#/class/anything'))).toBe('#/class');
  expect(canonicalHash(parseHash('#/guide/archive'))).toBe('#/guide/archive');
  expect(openHref('news')).toBe('#/news');
  expect(openHref('class')).toBe('#/class');
  expect(openHref('guide')).toBe('#/guide');
  expect(openHref('guide', 'archive')).toBe('#/guide/archive');
  // 예전 개인 링크에 새 탭 이름이 붙어 와도 토큰은 버린다
  expect(canonicalHash(parseHash('#/s/' + T + '/class'))).toBe('#/class');
});
test('리조이스: 탭과 지난 찬양 한 주일. 날짜가 아닌 안쪽 주소는 탭으로 모은다', () => {
  expect(parseHash('#/rejoice')).toEqual({ kind: 'open', tab: 'rejoice' });
  expect(parseHash('#/rejoice/2027-01-03')).toEqual({ kind: 'open', tab: 'rejoice', sub: '2027-01-03' });
  expect(parseHash('#/rejoice/anything')).toEqual({ kind: 'open', tab: 'rejoice' });
  expect(parseHash('#/rejoice/aaaaaaaaaaa')).toEqual({ kind: 'open', tab: 'rejoice' });
  expect(canonicalHash(parseHash('#/rejoice/anything'))).toBe('#/rejoice');
  expect(canonicalHash(parseHash('#/rejoice/2027-01-03'))).toBe('#/rejoice/2027-01-03');
  expect(openHref('rejoice')).toBe('#/rejoice');
  expect(openHref('rejoice', '2027-01-03')).toBe('#/rejoice/2027-01-03');
  expect(canonicalHash(parseHash('#/s/' + T + '/rejoice'))).toBe('#/rejoice');
});
test('예전 개인 링크는 같은 공통 화면으로 열리고 토큰은 버린다', () => {
  expect(parseHash('#/s/' + T)).toEqual({ kind: 'open', tab: 'bulletin' });
  expect(parseHash('#/s/' + T + '/')).toEqual({ kind: 'open', tab: 'bulletin' });
  // 예전 넘겨 보기 주소(/bulletin/read)는 주보 첫 화면으로
  expect(parseHash('#/s/' + T + '/bulletin/read')).toEqual({ kind: 'open', tab: 'bulletin' });
  expect(parseHash('#/s/' + T + '/home')).toEqual({ kind: 'open', tab: 'bulletin' });
  expect(parseHash('#/s/' + T + '/me')).toEqual({ kind: 'open', tab: 'bulletin' });
  expect(parseHash('#/s/' + T + '/prayer')).toEqual({ kind: 'open', tab: 'prayer' });
  expect(parseHash('#/s/' + T + '/sermon/2026-11-08')).toEqual({ kind: 'open', tab: 'sermon', sub: '2026-11-08' });
  expect(parseHash('#/s/' + T + '/bulletin/2026-11-01')).toEqual({ kind: 'open', tab: 'bulletin', sub: '2026-11-01' });
  expect(parseHash('#/s/' + T + '/nope/2026-11-08')).toEqual({ kind: 'open', tab: 'bulletin' });
  // 형식이 틀린 토큰·토큰 없는 주소도 막지 않는다(토큰은 더 이상 열쇠가 아니다)
  expect(parseHash('#/s/abc')).toEqual({ kind: 'open', tab: 'bulletin' });
  expect(parseHash('#/s')).toEqual({ kind: 'open', tab: 'bulletin' });
});
test('바른 주소에는 토큰이 남지 않는다', () => {
  expect(canonicalHash(parseHash('#/s/' + T))).toBe('#/');
  expect(canonicalHash(parseHash('#/s/' + T + '/prayer'))).toBe('#/prayer');
  expect(canonicalHash(parseHash('#/s/' + T + '/sermon/2026-11-08'))).toBe('#/sermon/2026-11-08');
  expect(canonicalHash(parseHash('#/x/y'))).toBe('#/');
  expect(canonicalHash(parseHash('#/t'))).toBe('#/t');
  expect(canonicalHash(parseHash('#/t/admin/roster'))).toBe('#/t/admin/roster');
});
test('openHref', () => {
  expect(openHref()).toBe('#/');
  expect(openHref('bulletin')).toBe('#/');
  expect(openHref('bulletin', '2026-11-01')).toBe('#/bulletin/2026-11-01');
  expect(openHref('sermon')).toBe('#/sermon');
  expect(openHref('sermon', '2026-11-08')).toBe('#/sermon/2026-11-08');
  expect(openHref('prayer')).toBe('#/prayer');
  expect(parseHash(openHref('sermon', '2026-11-08'))).toEqual({ kind: 'open', tab: 'sermon', sub: '2026-11-08' });
});
test('관리자 경로 기본 탭은 주보', () => {
  expect(parseHash('#/t')).toEqual({ kind: 'teacher', tab: 'bulletin' });
  expect(parseHash('#/t/')).toEqual({ kind: 'teacher', tab: 'bulletin' });
});
test('관리자 탭과 탭 안의 화면', () => {
  expect(parseHash('#/t/admin')).toEqual({ kind: 'teacher', tab: 'admin' });
  expect(parseHash('#/t/admin/roster')).toEqual({ kind: 'teacher', tab: 'admin', sub: 'roster' });
  expect(parseHash('#/t/admin/')).toEqual({ kind: 'teacher', tab: 'admin' });
  expect('sub' in parseHash('#/t/admin')).toBe(false);
});
test('teacherHref', () => {
  expect(teacherHref()).toBe('#/t');
  expect(teacherHref('class')).toBe('#/t/class');
  expect(teacherHref('admin', 'classes')).toBe('#/t/admin/classes');
  expect(parseHash(teacherHref('admin', 'roster'))).toEqual({ kind: 'teacher', tab: 'admin', sub: 'roster' });
});
