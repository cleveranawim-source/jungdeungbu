import type { Firestore } from 'firebase/firestore';
import { displayOrder } from '../lib/bulletin';
import type { DeckInfo } from '../lib/show';
import type { Birthday, OrderItem } from '../types';
import { loadBulletinForEdit } from './bulletinDrafts';
import { activeAnnouncements, getBulletin, getBulletinMembers, getTemplate } from './content';
import { getDeck } from './decks';
import { getChurchInfo } from './info';
import { getPlan, type PlanContent } from './worshipPlans';

// 예배 화면이 따라가는 예배 순서(docs/intent/worship-screen.md). 관리자 전용.

/** published = 게시된 주보 / draft = 아직 게시 전(초안) / none = 주보가 없어 기본 순서 */
export type OrderStatus = 'published' | 'draft' | 'none';

export interface OrderSource {
  status: OrderStatus;
  order: OrderItem[];
  opening: { text: string; ref: string };
  /** 그날 설교 제목과 본문(예배 화면 표지에 나온다) */
  sermon: { title: string; scripture: string };
  birthdays: Birthday[];
  newFriends: string[];
  /** 게시 전이라 화면에 내지 않은 생일·새 친구 이름의 수(준비 화면이 알려 준다) */
  heldNames: number;
}

/**
 * 그 주일의 예배 순서. 게시된 주보가 있으면 그것을(고치는 중인 초안이 따로 있어도 학생이 보는 쪽을 따른다),
 * 없으면 초안, 그것도 없으면 기본 순서를 쓴다.
 * 생일·새 친구 이름은 게시된 주보의 것만 낸다: 예배실 화면은 방 전체가 보므로, 아직 게시하지 않았거나
 * 게시를 내린 주보의 이름은 띄우지 않는다(firestore.rules 「게시 전 주보의 것은 관리자만」과 같은 선).
 */
/** 주보·인쇄본과 같은 줄: 제목이 빈 성경봉독·설교 줄은 본문과 설교 제목으로 채우고, 완전히 빈 줄은 뺀다 */
const sermonOf = (b: { scripture: string; sermonTitle: string }) => ({ title: b.sermonTitle ?? '', scripture: b.scripture ?? '' });
const shownOrder = (b: { order: OrderItem[]; scripture: string; sermonTitle: string }): OrderItem[] =>
  displayOrder(b.order, b.scripture ?? '', b.sermonTitle ?? '').rows.map((row) => ({
    type: row.type, title: row.title, detail: row.detail, ...(row.standing ? { standing: true } : {}),
  }));

export async function loadOrderSource(db: Firestore, dateId: string): Promise<OrderSource> {
  const edit = await loadBulletinForEdit(db, dateId);
  if (edit.status === 'published-with-draft') {
    const [bulletin, members] = await Promise.all([getBulletin(db, dateId), getBulletinMembers(db, dateId)]);
    if (bulletin) {
      return {
        status: 'published', order: shownOrder(bulletin), opening: bulletin.opening, sermon: sermonOf(bulletin),
        birthdays: members?.birthdays ?? [], newFriends: members?.newFriends ?? [], heldNames: 0,
      };
    }
  }
  if (edit.content) {
    const published = edit.status === 'published';
    return {
      status: published ? 'published' : 'draft', order: shownOrder(edit.content), opening: edit.content.opening, sermon: sermonOf(edit.content),
      birthdays: published ? edit.members.birthdays : [], newFriends: published ? edit.members.newFriends : [],
      heldNames: published ? 0 : edit.members.birthdays.length + edit.members.newFriends.length,
    };
  }
  const template = await getTemplate(db);
  return { status: 'none', order: template.order, opening: { text: '', ref: '' }, sermon: { title: '', scripture: '' }, birthdays: [], newFriends: [], heldNames: 0 };
}

export interface ShowSource {
  source: OrderSource;
  plan: PlanContent;
  decks: Map<string, DeckInfo>;
  notices: { title: string; body: string }[];
  motto: { title: string; subtitle: string; verse: string; ref: string };
}

/** 예배 화면을 띄우는 데 필요한 것 모두(그림은 빼고 — 그림은 화면이 따로 받는다). */
export async function loadShowSource(db: Firestore, dateId: string): Promise<ShowSource> {
  const [source, plan, notices, church] = await Promise.all([
    loadOrderSource(db, dateId), getPlan(db, dateId), activeAnnouncements(db, dateId), getChurchInfo(db),
  ]);
  const ids = [...new Set([...plan.rows.flatMap((r) => r.deckIds), ...(plan.sermonDeckId ? [plan.sermonDeckId] : [])])];
  const found = await Promise.all(ids.map((id) => getDeck(db, id)));
  const decks = new Map<string, DeckInfo>();
  for (const d of found) {
    // 올리다 멈춘 자료는 띄우지 않는다
    if (d?.ready) decks.set(d.id, { kind: d.kind, title: d.title, pages: d.pages, made: d.made ?? 'pages', box: d.box ?? null });
  }
  return {
    source, plan, decks,
    notices: notices.map((n) => ({ title: n.title, body: n.body })),
    motto: { title: church.motto.title, subtitle: church.motto.subtitle, verse: church.motto.verse, ref: church.motto.ref },
  };
}
