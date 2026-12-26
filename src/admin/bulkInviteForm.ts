import { classesForName, nameKey, type ClassOption } from '../lib/classTeachers';
import { TITLE_MAX } from '../lib/korean';

export interface InviteDirectory {
  classes: ClassOption[];
  teachers: { email: string; name: string }[];
  invites: { id: string; name: string }[];
}

export interface InviteRow {
  line: number;
  name: string;
  email: string;
  title: string;
  classNames: string;
  classIds: string[];
  autoLinked?: boolean;
  status: 'ready' | 'fix' | 'skip' | 'check';
  reason: string;
}

export const canInvite = (row: InviteRow) => row.status === 'ready' || row.status === 'check';

const checkDomains = new Set(['naver.com', 'daum.net', 'hanmail.net', 'kakao.com', 'nate.com']);
export const checkGoogleDomain = (domain: string) => checkDomains.has(domain.toLowerCase());

const compact = (s: string) => s.replace(/\s/g, '');
const normalizeEmail = (s: string) => s.trim().toLowerCase();

/** 로그인한 뒤에도 초대 문서가 남는다. 그때는 현재 등록된 이름만 본다. */
export function knownTeacherNames({ teachers, invites }: InviteDirectory) {
  const registered = new Set(teachers.map((teacher) => normalizeEmail(teacher.email)));
  const pending = invites.filter((invite) => !registered.has(normalizeEmail(invite.id)));
  return new Set([...teachers, ...pending].map((person) => nameKey(person.name)));
}

/** 설문 응답 시트의 첫 칸: '타임스탬프' 머리글이나 '2027. 1. 3 오후 2:10:05' 같은 날짜·시각. */
function isTimestamp(cell: string) {
  return /^(타임스탬프|timestamp)$/i.test(cell) || /^\d{4}\s*[.\-/]\s*\d{1,2}\s*[.\-/]\s*\d{1,2}/.test(cell);
}

function isHeader(first: string, second: string) {
  // 머리글에는 주소가 없고 '이메일'이라는 말이 있다. 설문 문항처럼 설명이 길게 붙어 있어도 알아본다.
  if (first.includes('@') || second.includes('@')) return false;
  return /이메일|메일|e-?mail/i.test(first + ' ' + second);
}

// 공백은 반 이름 안에도, 여러 반 사이에도 올 수 있어 가장 긴 이름부터 맞춘다.
// 예를 들어 '1학년 1반 1학년 2반'은 두 반이고, 공백만 다른 동명 반은 임의로 고르지 않는다.
function resolveClasses(raw: string, byName: Map<string, ClassOption | null>) {
  const selected = new Map<string, string>();
  for (const group of raw.split('/')) {
    const words = group.trim().split(/\s+/).filter(Boolean);
    let start = 0;
    while (start < words.length) {
      let end = words.length;
      while (end > start && !byName.has(words.slice(start, end).join(''))) end--;
      if (end === start) return { error: words.slice(start).join(' ') + ' 반이 없어요' };
      const cls = byName.get(words.slice(start, end).join(''));
      if (!cls) return { error: '공백을 뺀 반 이름이 겹쳐요. 반 이름을 확인해 주세요' };
      selected.set(cls.id, cls.name);
      start = end;
    }
  }
  return { classIds: [...selected.keys()], classNames: [...selected.values()].join(', ') };
}

export function parseBulkInvites(text: string, directory: InviteDirectory): InviteRow[] {
  const byName = new Map<string, ClassOption | null>();
  for (const cls of directory.classes) {
    const key = compact(cls.name);
    byName.set(key, byName.has(key) ? null : cls);
  }
  const existing = new Set([
    ...directory.teachers.map((t) => normalizeEmail(t.email)),
    ...directory.invites.map((i) => normalizeEmail(i.id)),
  ]);
  const seen = new Set<string>();
  const seenNames = new Set<string>();
  const ambiguous = knownTeacherNames(directory);
  const rows: InviteRow[] = [];
  let first = true;
  text.split(/\r\n?|\n/).forEach((raw, index) => {
    if (!raw.trim()) return;
    const cells = raw.split(raw.includes('\t') ? '\t' : ',').map((s) => s.trim());
    // 구글 설문 응답 시트를 첫 칸(타임스탬프)부터 복사해도 되게 그 칸은 건너뛴다.
    if (cells.length > 2 && isTimestamp(cells[0])) cells.shift();
    const [a, b = '', classes = '', title = ''] = cells;
    const header = first && isHeader(a, b);
    first = false;
    if (header) return;

    const [name, address] = a.includes('@') ? [b, a] : [a, b];
    const key = nameKey(name);
    if (seenNames.has(key)) ambiguous.add(key);
    seenNames.add(key);
    const email = normalizeEmail(address);
    const row = { line: index + 1, name, email, title, classIds: [], classNames: classes };
    const fix = (reason: string) => rows.push({ ...row, status: 'fix', reason });
    // 이메일은 초대 문서 이름으로도 쓰므로 경로를 나누는 슬래시는 허용하지 않는다.
    if (!/^[^\s@,/]+@(?:[^\s@.,/]+\.)+[^\s@.,/]+$/.test(email)) return fix('이메일 모양이 아니에요');
    if (seen.has(email)) return fix('붙여 넣은 명단에 같은 이메일이 있어요');
    seen.add(email);
    if (existing.has(email)) return rows.push({ ...row, status: 'skip', reason: '이미 등록되어 있어요' });
    if (!name) return fix('이름이 없어요');
    if (name.length > 20) return fix('이름은 20자까지 적어 주세요');
    if (title.length > TITLE_MAX) return fix(`호칭은 ${TITLE_MAX}자까지 적어 주세요`);
    const resolved = resolveClasses(classes, byName);
    if (resolved.error !== undefined) return fix(resolved.error);
    if (classes && !resolved.classIds.length) return fix('반 이름을 확인해 주세요');
    const check = checkGoogleDomain(email.split('@')[1]);
    rows.push({
      ...row,
      ...resolved,
      status: check ? 'check' : 'ready',
      reason: check ? 'Google 계정이 아니면 들어올 수 없어요. 선생님께 확인해 주세요' : '',
    });
  });
  // 마지막 줄에 같은 이름이 나와도 첫 줄부터 자동 연결을 풀어야 한다.
  return rows.map((row) => {
    if (!canInvite(row) || row.classNames) return row;
    const matches = classesForName(row.name, directory.classes);
    if (!matches.length) return row;
    if (ambiguous.has(nameKey(row.name))) {
      const reason = '같은 이름이 있어 반을 자동으로 연결하지 않았어요. 초대한 뒤 담당 반을 골라 주세요';
      return { ...row, status: 'check', reason: row.reason ? reason + '. ' + row.reason : reason };
    }
    return {
      ...row,
      autoLinked: true,
      classIds: matches.map((match) => match.id),
      classNames: matches.map((match) => `${match.name} (${match.part})`).join(', '),
    };
  });
}
