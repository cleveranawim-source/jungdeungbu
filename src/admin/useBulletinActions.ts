import { useState } from 'react';
import { describeError, useToast } from '../app/Toast';
import {
  loadBulletinForEdit,
  saveBulletinDraft,
  publishBulletin,
  unpublishBulletin,
  discardBulletinDraft,
} from '../data/bulletinDrafts';
import { loadRoster } from '../data/bulletinExtras';
import { saveTemplate } from '../data/content';
import { db } from '../lib/firebase';
import type { BulletinEditStatus, BulletinForEdit } from '../types';
import { fromSaved, readForm, toOrder, type BulletinForm } from './bulletinEditorForm';
import type { EditorDraft } from './useEditorDraft';
interface Meta {
  status: BulletinEditStatus;
  draftAt: number | null;
  publishedAt: number | null;
}
export function useBulletinActions({
  date,
  myUid,
  edit,
  draft,
  focusProblem,
  onSaved,
  onDestructive,
}: {
  date: string;
  myUid: string;
  edit?: BulletinForEdit;
  draft: EditorDraft<BulletinForm>;
  focusProblem(): void;
  onSaved(published: boolean): void;
  onDestructive(): void;
}) {
  const { show } = useToast();
  const [busy, setBusy] = useState<
    'draft' | 'publish' | 'template' | 'unpublish' | 'discard' | null
  >(null);
  const [savedMeta, setSavedMeta] = useState<{ date: string; meta: Meta } | null>(null);
  const meta: Meta =
    savedMeta?.date === date
      ? savedMeta.meta
      : {
          status: edit?.status ?? 'new',
          draftAt: edit?.draftSavedAt?.toMillis() ?? null,
          publishedAt: edit?.publishedAt?.toMillis() ?? null,
        };
  const hasPublished = meta.status === 'published' || meta.status === 'published-with-draft';
  async function save(published: boolean): Promise<void | false> {
    const sent = readForm(draft.value!);
    if (sent.errors) {
      focusProblem();
      return false;
    }
    setBusy(published ? 'publish' : 'draft');
    try {
      const content = { date, ...sent.doc };
      let members = sent.members;
      // 「불러오기」를 누르지 않고 처음 게시하는 주보도 출석을 싣는다면 반별 명단을 함께 싣는다
      // (게시 확인 문구가 먼저 알린다 — willAttachRoster). 이미 게시된 주보에는 저절로 붙이지 않는다:
      // 지난 주보를 고쳐 다시 게시할 때 지금 명단이 그 주보에 새로 실리지 않게. 거기서는 「불러오기」를 눌러야 실린다.
      if (published && !hasPublished && sent.doc.attendance && !members.roster) {
        members = { ...members, roster: await loadRoster(db, sent.doc.attendance.sunday) };
      }
      if (published) await publishBulletin(db, myUid, content, members);
      else await saveBulletinDraft(db, myUid, content, members);
      draft.saved(fromSaved(sent.doc, members));
      setSavedMeta({
        date,
        meta: {
          status: published ? 'published' : hasPublished ? 'published-with-draft' : 'draft',
          draftAt: published ? null : Date.now(),
          publishedAt: published ? Date.now() : meta.publishedAt,
        },
      });
      onSaved(published);
      show(published ? '게시했어요' : '초안을 저장했어요');
    } catch (e) {
      if (published) throw e;
      show(describeError(e), 'error');
    } finally {
      setBusy(null);
    }
  }
  async function saveAsTemplate() {
    setBusy('template');
    try {
      await saveTemplate(db, { order: toOrder(draft.value!.order) });
      show('기본 순서를 저장했어요');
    } finally {
      setBusy(null);
    }
  }
  async function takeDown() {
    setBusy('unpublish');
    try {
      await unpublishBulletin(db, myUid, date);
      setSavedMeta({ date, meta: { ...meta, status: 'draft', publishedAt: null } });
      onDestructive();
      show('게시를 내렸어요');
    } finally {
      setBusy(null);
    }
  }
  async function discard() {
    setBusy('discard');
    try {
      await discardBulletinDraft(db, date);
      setSavedMeta({ date, meta: { ...meta, status: 'published', draftAt: null } });
      const edit = await loadBulletinForEdit(db, date);
      if (edit.content) draft.replace(fromSaved(edit.content, edit.members));
      setSavedMeta({
        date,
        meta: {
          status: edit.status,
          draftAt: edit.draftSavedAt?.toMillis() ?? null,
          publishedAt: edit.publishedAt?.toMillis() ?? null,
        },
      });
      onSaved(false);
      onDestructive();
      show('초안을 버렸어요');
    } finally {
      setBusy(null);
    }
  }
  return { busy, meta, hasPublished, save, saveAsTemplate, takeDown, discard };
}
