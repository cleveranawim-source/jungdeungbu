import type { IconName } from '../ui/icons';

export type AdminSectionKey = 'bulletin' | 'sermon' | 'announcements' | 'info' | 'roster' | 'staff' | 'classes' | 'attendance' | 'offerings' | 'prayers' | 'worship' | 'songs' | 'rejoice';

export interface AdminSection {
  key: AdminSectionKey;
  label: string;
  /** 메뉴 줄의 설명(무엇을 하는 곳인지) */
  desc: string;
  icon: IconName;
}

/** 관리 메뉴(브리프 순서). `#/t/admin/{key}` */
export const ADMIN_SECTIONS: readonly AdminSection[] = [
  { key: 'bulletin', label: '주보 작성', desc: '예배 순서와 소식을 담아 주보를 게시해요', icon: 'write' },
  { key: 'sermon', label: '설교 작성', desc: '말씀 요약과 나눔 질문을 올려요', icon: 'sermon' },
  { key: 'worship', label: '예배 화면', desc: '순서에 찬양 곡과 설교 자료를 넣어 예배실에 띄워요', icon: 'screen' },
  { key: 'rejoice', label: '리조이스', desc: '미리 들을 찬양의 유튜브 링크를 올려요', icon: 'play' },
  { key: 'announcements', label: '광고', desc: '기간을 정해 주보에 실어요', icon: 'megaphone' },
  { key: 'info', label: '중등부 안내', desc: '표어·섬기는 분들·연락처를 고쳐요', icon: 'info' },
  { key: 'roster', label: '학생 명단', desc: '학생을 등록하고 반을 옮겨요', icon: 'list' },
  { key: 'staff', label: '선생님 생일', desc: '선생님 생일을 적어 두면 주보에 함께 실려요', icon: 'cake' },
  { key: 'classes', label: '반·관리자', desc: '반을 만들고 관리자를 초대해요', icon: 'class' },
  { key: 'attendance', label: '출석 현황', desc: '주일마다 반별 출석을 봐요', icon: 'chart' },
  { key: 'offerings', label: '드린 예물', desc: '주일마다 헌금하신 분 이름을 적어요', icon: 'gift' },
  { key: 'songs', label: '곡 보관함', desc: '찬양 악보를 한 번 올려 두고 주일마다 골라 써요', icon: 'music' },
  { key: 'prayers', label: '기도 제목', desc: '보내온 기도 제목을 읽어요', icon: 'prayer' },
];

export function findAdminSection(sub: string | undefined): AdminSection | undefined {
  return ADMIN_SECTIONS.find((x) => x.key === sub);
}

interface AdminMenuGroup {
  title: string;
  description: string;
  keys: readonly AdminSectionKey[];
}

/** 관리 메뉴는 얼마나 자주 하는 일인지로 나눈다: 주일마다 손대는 것이 위, 학기에 몇 번 손대는 것이 아래. */
export const ADMIN_MENU_GROUPS: readonly AdminMenuGroup[] = [
  {
    title: '매주 하는 일',
    description: '주일마다 준비하고 적는 것',
    keys: ['bulletin', 'sermon', 'worship', 'rejoice', 'announcements', 'offerings'],
  },
  {
    title: '가끔 하는 일',
    description: '명단과 안내처럼 바뀔 때만 고치는 것',
    keys: ['roster', 'staff', 'classes', 'attendance', 'songs', 'info', 'prayers'],
  },
];
