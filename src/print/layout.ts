import type { ClassDoc, Invite, MemberInfo, Student, Teacher, WithId } from '../types';
import { rosterClasses } from '../lib/bulletin';
import { groupServants } from '../lib/servants';

export const CHURCH = '명지대학교교회 1416 중등부';
export { SELF_CHECK, WORSHIP_TIME } from '../lib/worshipGuide';

export const OFFERINGS = ['십일조', '감사헌금', '주일헌금'] as const;

function split(text: string, separator: RegExp) {
  return text.split(separator).map((s) => s.trim()).filter(Boolean);
}

type ServantCell = { role: string; names: string[] };
export type ServantRow = { wide: boolean; cells: ServantCell[] };

export function servantsTables(servants: MemberInfo['servants']) {
  const groups = groupServants(servants);
  // 두 표 모두 적은 순서대로 가로 세 칸씩 채운다(같은 틀을 써서 칸이 위아래로 맞는다).
  // 위 표에서 여러 분을 적은 줄(찬양팀 등)은 그 자리에서 한 줄 전체를 쓴다.
  const rows: ServantRow[] = [];
  for (const { role, names } of groups.people) {
    const list = split(names, /[·,/\r\n]/);
    const last = rows.at(-1);
    if (list.length > 1) rows.push({ wide: true, cells: [{ role, names: list }] });
    // 한 분인 줄은 한 칸에 입력한 이름 전체를 보존한다.
    else if (last && !last.wide && last.cells.length < 3) last.cells.push({ role, names: [names.trim()] });
    else rows.push({ wide: false, cells: [{ role, names: [names.trim()] }] });
  }
  // 아래 표는 한 칸에 두 명까지 함께 둔다(예배팀장 두 명 등). 그보다 많으면 한 줄 전체를 쓴다.
  const teams: ServantRow[] = [];
  for (const { role, names } of groups.teams) {
    const list = split(names, /[·,/\r\n]/);
    const last = teams.at(-1);
    if (list.length > TEAM_CELL_NAMES) teams.push({ wide: true, cells: [{ role, names: list }] });
    else if (last && !last.wide && last.cells.length < 3) last.cells.push({ role, names: list });
    else teams.push({ wide: false, cells: [{ role, names: list }] });
  }
  return { rows, teams };
}

const TEAM_CELL_NAMES = 2;
/** 단위 mm. 앞표지 두 표의 너비, 직책과 이름 사이, 칸 사이의 최소 간격(PrintBulletin.module.css 의 값과 같다). */
export const PEOPLE_WIDTH = 116.5;
const ROLE_GAP = 2.4;
const COLUMN_GAP = 2;

/**
 * 단위 mm. 칸마다 내용(직책 + 가장 긴 이름)의 폭만큼만 쓰고, 남는 자리는 칸 사이에 고르게 나눈다:
 * 첫 칸은 왼쪽 끝에서 시작하고 마지막 칸의 가장 긴 이름은 오른쪽 끝에서 끝나, 양옆 여백이 같아진다.
 * 그렇게 놓을 수 없을 만큼 길면 null — 같은 너비 세 칸으로 두고 이름을 줄바꿈한다.
 */
export function spreadColumns(names: number[], role: number): number[] | null {
  const columns = names.map((name) => role + ROLE_GAP + name + 0.3);
  const used = columns.reduce((sum, width) => sum + width, 0) + COLUMN_GAP * (columns.length - 1);
  return columns.length > 0 && used <= PEOPLE_WIDTH ? columns : null;
}

/**
 * 단위 mm. 「섬기는 분들」의 직책 칸 폭: 가장 긴 직책에 맞추되(두 글자 직책만 있어도 6.2mm),
 * 세 칸 가운데 한 칸의 45%를 넘지 않는다 — 이름 자리가 남게. 더 긴 직책은 그 줄에서만 칸이 늘어난다.
 */
export function servantRoleWidth(longestRole: number) {
  return Math.min((PEOPLE_WIDTH / 3) * 0.45, Math.max(6.2, longestRole + 0.1));
}

/** 너비를 재는 일은 화면에 맡기고, 새 줄로 옮길 이름의 위치만 구한다. */
export function lineStarts(widths: number[], separator: number, available: number) {
  const starts = new Set<number>();
  let used = 0;
  widths.forEach((width, i) => {
    if (i > 0 && used + separator + width > available) {
      starts.add(i);
      used = width;
    } else {
      used += (i ? separator : 0) + width;
    }
  });
  return starts;
}

export interface BirthdayEntry { name: string; grade: string; day: number }

export function birthdayCalendar(date: string, birthdays: BirthdayEntry[]) {
  const [year, month] = date.split('-').map(Number);
  const first = new Date(year, month - 1, 1).getDay();
  const last = new Date(year, month, 0).getDate();
  const weeks = Math.ceil((first + last) / 7);
  const cells = Array.from({ length: weeks * 7 }, (_, i) => {
    const day = i - first + 1;
    if (day < 1 || day > last) return null;
    const names = birthdays.filter((b) => b.day === day);
    return { day, names };
  });
  return { year, month, weeks, cells };
}

/** 학생 토큰·반 ID·이메일은 여기서만 대조한다. 반환하는 모델에는 표시할 값만 남긴다. */
export function community(
  date: string,
  classes: WithId<ClassDoc>[],
  students: WithId<Student>[],
  teachers: Teacher[],
  invites: WithId<Invite>[],
  present: ReadonlyMap<string, boolean>,
) {
  const registered = new Set(teachers.map((t) => t.email.toLowerCase()));
  const staff = [...teachers, ...invites.filter((i) => !registered.has(i.id.toLowerCase()))];
  const active = students.filter((s) => s.active).sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  const labels = new Map(classes.map((c) => [c.id, c.name]));
  const birthdays = active.flatMap(({ birthday, name, classId }) =>
    birthday && birthday.slice(0, 2) === date.slice(5, 7)
      ? [{ day: Number(birthday.slice(3)), name, grade: labels.get(classId) ?? '' }]
      : [],
  );
  const roster = rosterClasses(classes, students, staff, present);
  return { roster, calendar: birthdayCalendar(date, birthdays), count: active.length };
}
