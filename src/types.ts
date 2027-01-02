import type { Bytes, Timestamp } from 'firebase/firestore';

export type Role = 'admin' | 'teacher';

export interface Teacher { email: string; name: string; role: Role; classIds: string[]; title?: string }
export interface Invite { name: string; role: Role; classIds: string[]; title?: string }
export interface ClassDoc {
  name: string;
  grade: number;
  order: number;
  homeroom?: string;
  assistant?: string;
}
export interface Student { name: string; classId: string; birthday: string | null; active: boolean; streak: number; lastPresent: string | null; newcomer?: boolean }
export interface AttendanceDoc { date: string; present: boolean; by: string; at: Timestamp }
export interface OrderItem { type: string; title: string; detail: string; standing?: boolean }
export interface OpeningVerse { text: string; ref: string }
export interface ServerRole { role: string; name: string }
export interface Tally { present: number; total: number }
/** 공개 주보에 실리는 반 줄. 반 ID는 넣지 않는다(반 ID는 그 반 기도 제목을 여는 열쇠). */
export interface ClassCount extends Tally { name: string }
export interface AttendanceSummary { sunday: string; classes: ClassCount[]; students: Tally; teachers: Tally | null }
export interface Bulletin {
  date: string; order: OrderItem[]; hymns: string[]; scripture: string; sermonTitle: string; published: boolean; updatedBy: string; updatedAt: Timestamp;
  issue: string; leader: string; opening: OpeningVerse; nextServers: ServerRole[]; attendance: AttendanceSummary | null;
}
/** 편집기가 다루는 주보 내용: 게시 상태·저장자·저장 시각은 빼고 학생에게 보일 칸만. */
export type BulletinContent = Omit<Bulletin, 'published' | 'updatedBy' | 'updatedAt'>;
export interface Birthday { name: string; date: string /* mm-dd */ }
/**
 * 선생님 생일(staffBirthdays/{자동 ID}). 로그인하지 않는 선생님도 있어 계정(teachers)과 따로 둔다. 관리자만 읽고 쓴다.
 * birthday 는 월-일뿐이다(태어난 해는 두지 않는다). lunar 가 true 면 음력 월-일이고 주보에는 그 해 양력 날짜로 싣는다.
 * title 은 호칭: 목사님·부장님·부감님 가운데 하나(없으면 화면에서 "선생님").
 */
export interface StaffBirthday { name: string; birthday: string /* mm-dd */; lunar: boolean; title?: string }
/** 공개 주보에 실리는 반별 명단. 이름과 출석 표시만 — 반 문서 ID·학생 문서 ID·생일은 싣지 않는다. */
export interface RosterStudent { name: string; present: boolean }
export interface RosterClass { name: string; teachers: string[]; students: RosterStudent[] }
/** sunday = 출석 표시의 기준 주일 */
export interface BulletinRoster { sunday: string; classes: RosterClass[] }
/** 헌금하신 분 이름. 금액 칸은 어디에도 없다(docs/intent/four-faces-and-records.md). */
export interface OfferingNames { tithe: string[]; thanks: string[]; weekly: string[] }
/** 관리자만 읽는 원본: offerings/{주일 날짜} */
export interface OfferingDoc extends OfferingNames { date: string; updatedBy: string; updatedAt: Timestamp }
/** 공개 주보에 복사해 두는 것. sunday = 예물을 드린 주일 */
export interface PublicOfferings extends OfferingNames { sunday: string }
/**
 * 게시된 주보의 것은 누구나 읽는다. roster·offerings 는 새 주보부터 실린다(옛 주보에는 없다).
 * roster 는 주보 작성 화면이 불러와 게시하고, offerings 는 게시할 때와 「드린 예물」을 저장할 때 복사된다.
 */
export interface BulletinMembers {
  newFriends: string[];
  birthdays: Birthday[];
  roster?: BulletinRoster | null;
  offerings?: PublicOfferings | null;
}
/** 관리자 전용 초안(bulletinDrafts/{날짜}). 새 친구·생일 이름이 들어 있어 학생·교사에게는 열지 않는다. */
export interface BulletinDraft { date: string; bulletin: BulletinContent; members: BulletinMembers; updatedBy: string; updatedAt: Timestamp }
export type BulletinEditStatus = 'new' | 'draft' | 'published' | 'published-with-draft';
export interface BulletinForEdit {
  status: BulletinEditStatus;
  content: BulletinContent | null;          // 'new' 일 때만 null
  members: BulletinMembers;                 // 없으면 { newFriends: [], birthdays: [] }
  draftSavedAt: Timestamp | null;           // 초안 문서의 updatedAt
  publishedAt: Timestamp | null;            // 게시된 주보의 updatedAt
}
export interface ChurchInfo {
  motto: { title: string; subtitle: string; verse: string; ref: string };
  etiquette: string[];
  place: { name: string; address: string; mapUrl: string };
  churchPhone: string;
}
export type ServantGroup = 'people' | 'teams';
export interface MemberInfo {
  servants: { role: string; names: string; group?: ServantGroup }[];
  contacts: { label: string; phone: string }[];
}
export interface Sermon { date: string; title: string; scripture: string; summary: string; body: string; questions: string[] }
/** order: 관리 → 광고에서 정한 자리(0부터, 작을수록 먼저). 손대지 않은 광고에는 없다. pinned 는 예전 「맨 위에 고정」 — order 가 없는 광고에만 쓰인다. */
export interface Announcement { title: string; body: string; startDate: string; endDate: string; pinned: boolean; order?: number; createdAt: Timestamp }
/** 예전 기도 글(개인 링크 시절의 「우리 반」·「선생님께만」). 새로 쓰지 않는다. */
export interface Prayer { authorUid: string; studentName: string; text: string; createdAt: Timestamp; classId?: string }
/**
 * 기도함(prayerInbox): Google 계정으로 로그인한 사람이 쓰고 기도 읽는 사람만 읽는다.
 * email 은 보낸 계정의 주소. 2027-01-01 전의 글에는 email 이 없고 이름이 비어 있을 수 있다.
 */
export interface InboxPrayer { name: string; email?: string; text: string; createdAt: Timestamp }
/** 기도 읽는 한 사람(roles/prayerReader). */
export interface PrayerReader { uid: string; name: string }
export interface BulletinTemplate { order: OrderItem[] }

// ---------- 예배 화면(docs/intent/worship-screen.md) ----------
// 찬양 악보와 설교 자료는 관리자만 읽는다(악보 저작권). 학생이 보는 주보에는 곡 제목만 나온다.
export type DeckKind = 'song' | 'sermon';
/** ink = 검은 잉크만 남겨 우리 배경 위에 올린다 / plain = 올린 화면 그대로 */
export type SlideMode = 'ink' | 'plain';
export type DeckMade = 'sheet' | 'pages';
/** 잉크가 있는 네모(0~1 비율: 왼쪽, 위, 오른쪽, 아래). 한 곡의 모든 장을 같은 크기로 키워 보일 때 쓴다 */
export type InkBox = [number, number, number, number];
/**
 * 한 곡 또는 한 편의 설교 자료: decks/{id}. 화면 그림은 decks/{id}/slides/{0부터} 에 한 장씩.
 * ready = 모든 장이 올라갔는가(올리다 멈춘 것은 false 로 남는다). date 는 설교 자료의 주일.
 */
export interface Deck {
  kind: DeckKind; title: string; date: string | null; pages: number; look: SlideMode | 'mixed'; box: number[] | null;
  /** sheet = 악보 한 장을 잘라 새로 만든 화면(곡 제목 띠를 우리가 단다) / pages = 올린 쪽 그대로 */
  made: DeckMade;
  ready: boolean; createdBy: string; createdAt: Timestamp; updatedAt: Timestamp;
}
export interface DeckSlide { n: number; mode: SlideMode; w: number; h: number; data: Bytes }
/** 예배 순서의 한 줄에 넣은 곡들. key = `순서 이름#그 이름으로 몇 번째 줄인지`(주보 순서를 고쳐도 덜 어긋나게) */
export interface PlanRow { key: string; deckIds: string[] }
/** 그 주일의 예배 화면 준비: worshipPlans/{주일 날짜} */
export interface WorshipPlan { date: string; rows: PlanRow[]; sermonDeckId: string | null; updatedBy: string; updatedAt: Timestamp }

export type WithId<T> = T & { id: string };

/** 종이 주보의 예배 순서 12줄. standing 은 서서 하는 순서(true 인 줄에만 둔다). */
export const DEFAULT_ORDER: OrderItem[] = [
  { type: '경배와 찬양', title: '', detail: '리조이스 찬양팀' },
  { type: '신앙고백', title: '사도신경', detail: '다함께', standing: true },
  { type: '영광찬송', title: '', detail: '다함께', standing: true },
  { type: '합심기도', title: '', detail: '다함께', standing: true },
  { type: '기도', title: '', detail: '', standing: true },
  { type: '봉헌', title: '', detail: '' },
  { type: '성경봉독', title: '', detail: '다함께' },
  { type: '설교', title: '', detail: '' },
  { type: '찬송', title: '', detail: '다함께', standing: true },
  { type: '축복기도', title: '', detail: '', standing: true },
  { type: '소식나눔', title: '', detail: '김형준 부장님' },
  { type: '축하나눔', title: '', detail: '학생임원' },
];

export const EMPTY_CHURCH_INFO: ChurchInfo = {
  motto: { title: '', subtitle: '', verse: '', ref: '' },
  etiquette: [],
  place: { name: '', address: '', mapUrl: '' },
  churchPhone: '',
};

export const EMPTY_BULLETIN_EXTRAS: Pick<Bulletin, 'issue' | 'leader' | 'opening' | 'nextServers' | 'attendance'> = {
  issue: '', leader: '', opening: { text: '', ref: '' }, nextServers: [], attendance: null,
};
