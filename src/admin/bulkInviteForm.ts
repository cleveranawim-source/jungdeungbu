import { TITLE_MAX } from '../lib/korean';

type ClassOption = { id: string; name: string };

export interface InviteDirectory {
  classes: ClassOption[];
  teachers: { email: string }[];
  invites: { id: string }[];
}

export interface InviteRow {
  line: number;
  name: string;
  email: string;
  title: string;
  classNames: string;
  classIds: string[];
  status: 'ready' | 'fix' | 'skip' | 'check';
  reason: string;
}

export const canInvite = (row: InviteRow) => row.status === 'ready' || row.status === 'check';

const checkDomains = new Set(['naver.com', 'daum.net', 'hanmail.net', 'kakao.com', 'nate.com']);
export const checkGoogleDomain = (domain: string) => checkDomains.has(domain.toLowerCase());

const compact = (s: string) => s.replace(/\s/g, '');
const normalizeEmail = (s: string) => s.trim().toLowerCase();

function isHeader(first: string, second: string) {
  const name = /^(?:선생님)?(?:이름|성명|성함|name)$/i;
  const email = /^(?:google|구글)?(?:계정)?(?:이메일|메일|e-mail|email)(?:주소)?$/i;
  const a = compact(first);
  const b = compact(second);
  return (name.test(a) && email.test(b)) || (name.test(b) && email.test(a));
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
  const rows: InviteRow[] = [];
  let first = true;
  text.split(/\r\n?|\n/).forEach((raw, index) => {
    if (!raw.trim()) return;
    const [a, b = '', classes = '', title = ''] = raw.split(raw.includes('\t') ? '\t' : ',').map((s) => s.trim());
    const header = first && isHeader(a, b);
    first = false;
    if (header) return;

    const [name, address] = a.includes('@') ? [b, a] : [a, b];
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
    if (title.length > TITLE_MAX) return fix(`직책은 ${TITLE_MAX}자까지 적어 주세요`);
    const resolved = resolveClasses(classes, byName);
    if (resolved.error !== undefined) return fix(resolved.error);
    const check = checkGoogleDomain(email.split('@')[1]);
    rows.push({
      ...row,
      ...resolved,
      status: check ? 'check' : 'ready',
      reason: check ? 'Google 계정이 아니면 들어올 수 없어요. 선생님께 확인해 주세요' : '',
    });
  });
  return rows;
}
