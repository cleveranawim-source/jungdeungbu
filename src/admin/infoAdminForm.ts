import { parseLines, safeHttpUrl } from '../lib/bulletin';
import { groupServants } from '../lib/servants';
import type { ChurchInfo, MemberInfo, ServantGroup } from '../types';
import { fromPairs, toPairs, type Pair } from './PairRows';

export const MAP_ERROR = 'https:// 로 시작하는 주소를 붙여 넣어 주세요';

export type PaperView = { face: 'cover' | 'guide'; edge: 'top' | 'bottom' };

/** 한 면이 미리보기 칸보다 길면 고치는 내용이 있는 쪽부터 보여 준다. */
export function paperViewForSection(id: string): PaperView | undefined {
  switch (id) {
    case 'info-motto': return { face: 'cover', edge: 'top' };
    case 'info-servants':
    case 'info-teams': return { face: 'cover', edge: 'bottom' };
    case 'info-etiquette': return { face: 'guide', edge: 'top' };
    case 'info-place':
    case 'info-contacts': return { face: 'guide', edge: 'bottom' };
  }
}

// 화면용 폼(줄 목록은 key 를 붙인 Pair, 에티켓은 한 줄에 하나인 긴 글)
export interface Form {
  title: string;
  subtitle: string;
  verse: string;
  ref: string;
  people: Pair[];
  teams: Pair[];
  etiquette: string;
  placeName: string;
  address: string;
  mapUrl: string;
  churchPhone: string;
  contacts: Pair[];
}

// ---------- 폼 ↔ 저장값 ----------

// 위 표의 한 줄 입력 칸으로 옮길 때 줄바꿈 양쪽의 이름이 붙지 않게 한다.
const singleLine = (text: string) => text.split(/[\r\n]+/).map((line) => line.trim()).filter(Boolean).join(' · ');

export function moveServant(form: Form, from: ServantGroup, index: number): Form {
  const to = from === 'people' ? 'teams' : 'people';
  const row = form[from][index];
  return {
    ...form,
    [from]: form[from].filter((_, i) => i !== index),
    [to]: [...form[to], to === 'people' ? { ...row, b: singleLine(row.b) } : row],
  };
}

export function fromSaved(church: ChurchInfo, members: MemberInfo | null): Form {
  const { people, teams } = groupServants(members?.servants ?? []);
  return {
    title: church.motto.title,
    subtitle: church.motto.subtitle,
    verse: church.motto.verse,
    ref: church.motto.ref,
    people: toPairs(people, (x) => x.role, (x) => singleLine(x.names)),
    teams: toPairs(teams, (x) => x.role, (x) => x.names),
    etiquette: church.etiquette.join('\n'),
    placeName: church.place.name,
    address: church.place.address,
    mapUrl: church.place.mapUrl,
    churchPhone: church.churchPhone,
    contacts: toPairs(
      members?.contacts ?? [],
      (x) => x.label,
      (x) => x.phone,
    ),
  };
}

/**
 * 폼 → 저장할 두 문서. settings/info(공개)에는 표어·에티켓·장소·교회 전화만,
 * 사람 이름·개인 번호는 memberInfo/main 에만 나뉘어 담긴다.
 */
export function readForm(f: Form): {
  church: ChurchInfo;
  members: MemberInfo;
  mapInvalid: boolean;
} {
  const mapUrl = f.mapUrl.trim();
  return {
    church: {
      motto: {
        title: f.title.trim(),
        subtitle: f.subtitle.trim(),
        verse: f.verse.trim(),
        ref: f.ref.trim(),
      },
      etiquette: parseLines(f.etiquette),
      place: { name: f.placeName.trim(), address: f.address.trim(), mapUrl },
      churchPhone: f.churchPhone.trim(),
    },
    members: {
      servants: [
        ...fromPairs(f.people).map((p) => ({ role: p.a, names: p.b, group: 'people' as const })),
        ...fromPairs(f.teams).map((p) => ({ role: p.a, names: p.b, group: 'teams' as const })),
      ],
      contacts: fromPairs(f.contacts).map((p) => ({ label: p.a, phone: p.b })),
    },
    mapInvalid: mapUrl !== '' && safeHttpUrl(mapUrl) === null,
  };
}

/** 저장할 모양으로 다듬은 값(바뀐 것이 있는지 비교용) */
export const snapshot = (f: Form): string => {
  const { church, members } = readForm(f);
  return JSON.stringify({ church, members });
};
