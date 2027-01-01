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
  const teams = groups.teams.map(({ role, names }) => ({ role, names: split(names, /[·,/\r\n]/) }));
  const half = Math.ceil(teams.length / 2);
  const left = teams.slice(0, half);
  const right = teams.slice(half);
  // 위 표는 적은 순서대로 가로 세 칸씩 채운다. 여러 분을 적은 줄(찬양팀 등)은 그 자리에서 한 줄 전체를 쓴다.
  const rows: ServantRow[] = [];
  for (const { role, names } of groups.people) {
    const list = split(names, /[·,/\r\n]/);
    const last = rows.at(-1);
    if (list.length > 1) rows.push({ wide: true, cells: [{ role, names: list }] });
    // 한 분인 줄은 한 칸에 입력한 이름 전체를 보존한다.
    else if (last && !last.wide && last.cells.length < 3) last.cells.push({ role, names: [names.trim()] });
    else rows.push({ wide: false, cells: [{ role, names: [names.trim()] }] });
  }
  return {
    rows,
    // 아래 표는 왼쪽 단을 먼저 채운다. 한 명이어도 해당 단에 둔다.
    columns: left.flatMap((team, i) => right[i] ? [team, right[i]] : [team]),
  };
}

/**
 * 단위 mm. 「섬기는 분들」의 직책 칸 폭: 가장 긴 직책에 맞추되(두 글자 직책만 있어도 6.2mm),
 * 세 칸 가운데 한 칸의 45%를 넘지 않는다 — 이름 자리가 남게. 더 긴 직책은 그 줄에서만 칸이 늘어난다.
 */
export function servantRoleWidth(longestRole: number) {
  return Math.min((116.5 / 3) * 0.45, Math.max(6.2, longestRole + 0.1));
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
