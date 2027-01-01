// 예배 화면의 차례를 짓는 계산(docs/intent/worship-screen.md).
// 주보의 예배 순서를 뼈대로, 줄마다 넣어 둔 곡과 설교 자료·광고·축하를 끼워 예배 처음부터 끝까지 한 벌로 만든다.
import type { Birthday, DeckKind, DeckMade, OrderItem, PlanRow } from '../types';

export type ShowSlide =
  | { kind: 'cover'; date: string; motto: string; sub: string }
  | { kind: 'opening'; text: string; ref: string }
  | { kind: 'row'; step: number; steps: number; type: string; title: string; detail: string; standing: boolean }
  | { kind: 'deck'; deckId: string; deckKind: DeckKind; title: string; n: number; pages: number; made: DeckMade; box: number[] | null }
  | { kind: 'notice'; title: string; body: string; nth: number; count: number }
  | { kind: 'celebrate'; birthdays: Birthday[]; newFriends: string[] }
  | { kind: 'end'; motto: string };

/** 순서 건너뛰기 목록의 한 줄: 그 순서가 시작하는 장 */
export interface ShowSection { label: string; at: number; songs: string[] }

export interface DeckInfo { kind: DeckKind; title: string; pages: number; made: DeckMade; box: number[] | null }

export interface ShowInput {
  date: string;
  order: OrderItem[];
  opening: { text: string; ref: string };
  motto: { title: string; subtitle: string };
  rows: PlanRow[];
  sermonDeckId: string | null;
  /** 보관함에 있는 자료. 여기에 없는 곡(지워진 곡)은 건너뛴다 */
  decks: ReadonlyMap<string, DeckInfo>;
  notices: { title: string; body: string }[];
  members: { birthdays: Birthday[]; newFriends: string[] };
}

/**
 * 순서 줄마다 붙이는 열쇠: `순서 이름#그 이름으로 몇 번째`. 줄 번호로 붙이면 주보에서 줄을 하나 끼워 넣을 때
 * 그 아래 곡이 모두 한 칸씩 밀린다. 이름으로 붙이면 이름을 바꾼 줄의 곡만 떨어진다.
 */
export function rowKeys(order: readonly Pick<OrderItem, 'type'>[]): string[] {
  const seen = new Map<string, number>();
  return order.map((row) => {
    const type = row.type.trim();
    const n = seen.get(type) ?? 0;
    seen.set(type, n + 1);
    return `${type}#${n}`;
  });
}

/**
 * 설교 자료가 붙는 줄. 순서 이름은 주보에서 자유롭게 적으므로 「설교」가 꼭 그대로는 아니다:
 * 「설교」 그대로인 줄 → 이름에 「설교」가 든 줄 → 「말씀」이 든 줄(「말씀 선포」) 차례로 찾는다. 없으면 -1.
 */
export function sermonRowIndex(order: readonly Pick<OrderItem, 'type'>[]): number {
  const names = order.map((row) => row.type.replace(/\s/g, ''));
  const exact = names.indexOf('설교');
  if (exact >= 0) return exact;
  const has = names.findIndex((name) => name.includes('설교'));
  return has >= 0 ? has : names.findIndex((name) => name.includes('말씀'));
}
const isNews = (type: string) => /소식|광고/.test(type);
const isCelebration = (type: string) => /축하/.test(type);

export function buildShow(input: ShowInput): { slides: ShowSlide[]; sections: ShowSection[] } {
  const slides: ShowSlide[] = [];
  const sections: ShowSection[] = [];
  // 곡 자리에는 곡만, 설교 자리에는 설교 자료만(잘못 이어진 자료는 띄우지 않는다)
  const pushDeck = (deckId: string, kind: DeckKind): string | null => {
    const deck = input.decks.get(deckId);
    if (!deck || deck.kind !== kind) return null;
    for (let n = 0; n < deck.pages; n++) slides.push({ kind: 'deck', deckId, deckKind: deck.kind, title: deck.title, n, pages: deck.pages, made: deck.made, box: deck.box });
    return deck.title;
  };

  sections.push({ label: '시작', at: 0, songs: [] });
  slides.push({ kind: 'cover', date: input.date, motto: input.motto.title.trim(), sub: input.motto.subtitle.trim() });
  // 주보처럼 본문 없이 출처만 적어도 한 장으로 띄운다
  if (input.opening.text.trim() || input.opening.ref.trim()) slides.push({ kind: 'opening', text: input.opening.text.trim(), ref: input.opening.ref.trim() });

  const keys = rowKeys(input.order);
  const byKey = new Map(input.rows.map((r) => [r.key, r.deckIds]));
  const sermonAt = sermonRowIndex(input.order);
  input.order.forEach((row, i) => {
    const type = row.type.trim();
    const section: ShowSection = { label: type || `순서 ${i + 1}`, at: slides.length, songs: [] };
    sections.push(section);
    slides.push({ kind: 'row', step: i + 1, steps: input.order.length, type, title: row.title.trim(), detail: row.detail.trim(), standing: row.standing === true });
    for (const id of byKey.get(keys[i]) ?? []) {
      const title = pushDeck(id, 'song');
      if (title) section.songs.push(title);
    }
    if (i === sermonAt && input.sermonDeckId) pushDeck(input.sermonDeckId, 'sermon');
    if (isNews(type)) {
      input.notices.forEach((n, k) => slides.push({ kind: 'notice', title: n.title.trim(), body: n.body.trim(), nth: k + 1, count: input.notices.length }));
    }
    if (isCelebration(type) && (input.members.birthdays.length > 0 || input.members.newFriends.length > 0)) {
      slides.push({ kind: 'celebrate', birthdays: input.members.birthdays, newFriends: input.members.newFriends });
    }
  });

  sections.push({ label: '마침', at: slides.length, songs: [] });
  slides.push({ kind: 'end', motto: input.motto.title.trim() });
  return { slides, sections };
}

/** at 번째 장이 속한 순서(건너뛰기 목록에서 지금 자리를 표시할 때) */
export function sectionAt(sections: readonly ShowSection[], at: number): number {
  let found = 0;
  sections.forEach((s, i) => { if (s.at <= at) found = i; });
  return found;
}

/** 주보 순서가 바뀌어 더는 붙을 줄이 없는 곡 묶음(준비 화면이 알려 준다) */
export function orphanRows(order: readonly Pick<OrderItem, 'type'>[], rows: readonly PlanRow[]): PlanRow[] {
  const keys = new Set(rowKeys(order));
  return rows.filter((r) => r.deckIds.length > 0 && !keys.has(r.key));
}

/**
 * 광고 본문이 화면에 다 들어오게 글자 크기를 고른다. 한 줄에 스물여섯 자쯤 들어간다고 보고
 * 화면에서 차지할 줄 수를 어림한다(짧은 줄을 여러 개 적은 광고도 잘리지 않게).
 */
export function noticeFit(body: string): 'long' | 'longer' | 'longest' | undefined {
  const rows = body.split('\n').map((line) => line.trim()).filter(Boolean)
    .reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / 26)), 0);
  return rows > 14 ? 'longest' : rows > 9 ? 'longer' : rows > 5 || body.length > 140 ? 'long' : undefined;
}
