import type { Firestore } from 'firebase/firestore';
import { birthdaysInMonth, isFirstAttendance, mergeBirthdays, rosterClasses, summarizeAttendance } from '../lib/bulletin';
import { shiftDateId } from '../lib/dates';
import { staffToBirthdays } from '../lib/staffBirthdays';
import type { AttendanceSummary, BulletinMembers, Invite, Teacher, WithId } from '../types';
import { listAttendanceByDate, listStudentAttendance } from './attendance';
import { listClasses } from './classes';
import { listStaffBirthdaysIfAllowed } from './staffBirthdays';
import { listStudents } from './students';
import { listInvites, listTeachers } from './teachers';

/** 주보 날짜 앞으로 이 주 수까지 거슬러 올라가며 출석 기록이 있는 주일을 찾는다. */
export const LOOKBACK_WEEKS = 8;

/**
 * 관리자만. 에디터가 「불러오기」로 채울 값: 가장 최근 출석 주일의 반별 인원과 반별 명단(이름·출석 표시),
 * 새 친구 이름, 이번 달 생일(학생과 선생님 — 선생님은 이름 뒤에 호칭이 붙고, 음력 생일은 그 해 양력 날짜로).
 * 출석은 주보 날짜 당일·이후는 보지 않는다.
 * 기록이 없으면 attendance 는 null, 명단도 null, 새 친구는 빈 목록.
 */
export async function loadBulletinExtras(
  db: Firestore,
  dateId: string,
): Promise<{ attendance: AttendanceSummary | null; members: BulletinMembers }> {
  // listStudents 는 활성 학생만 준다 — 죽은 토큰의 출석 기록은 집계에서 자연히 빠진다.
  const [students, classes, teachers, invites, staffBirthdays] = await Promise.all([
    listStudents(db), listClasses(db), listTeachers(db), listInvites(db), listStaffBirthdaysIfAllowed(db),
  ]);
  const birthdays = mergeBirthdays(birthdaysInMonth(students, dateId), staffToBirthdays(staffBirthdays, dateId));

  // 주일 수가 적고 대개 첫 번에 끝나므로 차례로 부른다.
  let attendance: AttendanceSummary | null = null;
  let present = new Map<string, boolean>();
  for (let n = 1; n <= LOOKBACK_WEEKS && attendance === null; n++) {
    const sunday = shiftDateId(dateId, -7 * n);
    present = await listAttendanceByDate(db, sunday);
    attendance = summarizeAttendance(sunday, students, classes, present);
  }
  if (attendance === null) return { attendance: null, members: { newFriends: [], birthdays, roster: null } };

  const sunday = attendance.sunday;
  const candidates = students.filter((s) => s.newcomer === true && present.get(s.id) === true);
  const firsts = await Promise.all(
    candidates.map(async (s) => (isFirstAttendance(await listStudentAttendance(db, s.id), sunday) ? s.name : null)),
  );
  const newFriends = firsts.filter((n): n is string => n !== null).sort((a, b) => a.localeCompare(b, 'ko'));
  const roster = { sunday, classes: rosterClasses(classes, students, staffOf(teachers, invites), present) };
  return { attendance, members: { newFriends, birthdays, roster } };
}

/** 담임 칸: 반에 적어 둔 이름이 없을 때만 그 반을 맡은 계정(아직 로그인 전인 초대 포함)의 이름을 쓴다. */
function staffOf(teachers: WithId<Teacher>[], invites: WithId<Invite>[]) {
  const registered = new Set(teachers.map((t) => t.email.toLowerCase()));
  return [...teachers, ...invites.filter((i) => !registered.has(i.id.toLowerCase()))];
}
