// 주보 한 부를 화면에 옮길 때의 표시 규칙. 종이 주보와 같은 내용을, 종이의 ‘면’이 아니라 내용 종류로 나눠 쓴다.
// 화면(이번 주·소식·우리 반·안내·지난 주보)은 모두 이 한 곳에서 같은 값을 받는다.
import { displayOrder, hasOfferingNames, safeHttpUrl, type OrderRowView } from '../lib/bulletin';
import { groupServants } from '../lib/servants';
import { WORSHIP_TIME } from '../lib/worshipGuide';
import type {
  Announcement, Birthday, BulletinContent, BulletinMembers, ChurchInfo, MemberInfo, PublicOfferings, RosterClass, Sermon, WithId,
} from '../types';

export interface SheetInput {
  bulletin: BulletinContent;
  sermon: Sermon | null;
  announcements: WithId<Announcement>[];
  /** 새 친구·생일·반별 명단·드린 예물. null 이면(아직 못 읽었거나 없는 주보) 출석 숫자만 남는다. */
  members: BulletinMembers | null;
  /** 표어·예배 에티켓·예배장소·교회 번호(누구나 읽는 안내) */
  church?: ChurchInfo;
  /** 섬기는 분들·연락처 */
  memberInfo?: MemberInfo | null;
  /** 설교 문서가 있을 때 「말씀 읽기」가 갈 곳 */
  sermonHref?: string;
}

/** 반 이름이 모두 「1-2」 꼴이면 학년으로 묶는다(학년을 고르고 반을 고른다). 하나라도 아니면 한 줄로 늘어놓는다. */
export function groupByGrade(classes: readonly RosterClass[]): { grade: string; classes: { room: string; index: number }[] }[] | null {
  const grades: { grade: string; classes: { room: string; index: number }[] }[] = [];
  for (const [index, c] of classes.entries()) {
    const match = /^\s*([1-9])\s*-\s*(\d+)\s*$/.exec(c.name);
    if (!match) return null;
    let group = grades.find((g) => g.grade === match[1]);
    if (!group) grades.push(group = { grade: match[1], classes: [] });
    group.classes.push({ room: match[2], index });
  }
  return grades.length > 0 ? grades : null;
}

export function sheetModel({ bulletin, sermon, announcements, members, church, memberInfo, sermonHref }: SheetInput) {
  // ---------- 오늘 말씀과 예배 순서 ----------
  // 주보에 적지 않았으면 그 주 설교 문서의 제목·본문을 쓴다
  const sermonTitle = (bulletin.sermonTitle || sermon?.title || '').trim();
  const scripture = (bulletin.scripture || sermon?.scripture || '').trim();
  const { rows } = displayOrder(bulletin.order ?? [], scripture, sermonTitle);
  const hymns = (bulletin.hymns ?? []).filter(Boolean);
  const opening = bulletin.opening;
  const servers = (bulletin.nextServers ?? []).filter((x) => x.role || x.name);
  const att = bulletin.attendance;
  const attendance = att && att.students.total > 0 ? att : null;

  // ---------- 생일·명단·예물 ----------
  const newFriends = (members?.newFriends ?? []).filter(Boolean);
  const birthdays: Birthday[] = (members?.birthdays ?? []).filter((b) => b && b.name && typeof b.date === 'string' && b.date);
  const roster = (members?.roster?.classes ?? []).filter((c) => c && c.name);
  const offerings: PublicOfferings | null = hasOfferingNames(members?.offerings) ? members!.offerings! : null;

  // ---------- 안내 ----------
  const { people: servants, teams } = groupServants(memberInfo?.servants ?? []);
  const [worshipOrg, worshipTime] = WORSHIP_TIME.split(' · ');
  const place = church?.place;
  const mapUrl = place ? safeHttpUrl(place.mapUrl) : null;

  return {
    date: bulletin.date,
    issue: bulletin.issue?.trim() ?? '',
    sermonTitle,
    scripture,
    summary: sermon?.summary?.trim() ?? '',
    /** 설교 문서가 있어 이어 읽을 수 있을 때만 */
    sermonHref: sermon && sermonHref ? sermonHref : undefined,
    hasWord: Boolean(sermonTitle || scripture || sermon?.summary),
    leader: bulletin.leader?.trim() ?? '',
    opening: opening?.text || opening?.ref ? opening : null,
    rows: rows as OrderRowView[],
    hasStanding: rows.some((r) => r.standing),
    hymns,
    hasOrder: rows.length > 0 || Boolean(bulletin.leader) || hymns.length > 0,
    announcements,
    servers,
    attendance,
    newFriends,
    birthdays,
    roster,
    rosterSunday: members?.roster?.sunday,
    /** 명단이 없는 예전 주보: 반별 인원 표만 */
    classCounts: roster.length === 0 && attendance ? (attendance.classes ?? []) : [],
    offerings,
    motto: {
      title: church?.motto?.title?.trim() ?? '',
      subtitle: church?.motto?.subtitle?.trim() ?? '',
      verse: church?.motto?.verse?.trim() ?? '',
      ref: church?.motto?.ref?.trim() ?? '',
    },
    etiquette: (church?.etiquette ?? []).filter(Boolean),
    worshipOrg,
    worshipTime,
    placeName: place?.name?.trim() ?? '',
    placeAddress: place?.address?.trim() ?? '',
    mapUrl,
    contacts: [
      ...(church?.churchPhone ? [{ label: '교회 대표', phone: church.churchPhone }] : []),
      ...(memberInfo?.contacts ?? []).filter((c) => c && (c.label || c.phone)),
    ],
    servants,
    teams,
  };
}

export type SheetModel = ReturnType<typeof sheetModel>;

/** 안내 화면처럼 주보 없이도 보여 줄 수 있는 값만 채운 빈 주보. */
export function emptySheet(date: string, church?: ChurchInfo, memberInfo?: MemberInfo | null,
  announcements: WithId<Announcement>[] = []): SheetModel {
  return sheetModel({
    bulletin: { date } as BulletinContent, sermon: null, announcements, members: null, church, memberInfo,
  });
}
