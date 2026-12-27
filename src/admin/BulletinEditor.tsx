import { focusReturningStoryLink, rememberStoryOrigin } from '../app/storyOrigin';
import { lazy, Suspense, useCallback, useEffect, useId, useRef, useState } from 'react';
import { useGuardedLinkClick } from '../app/leaveGuard';
import { teacherHref } from '../app/router';
import { useLoader } from '../app/useLoader';
import {
  activeAnnouncements,
  getSermon,
  getTemplate,
  listBulletins,
} from '../data/content';
import { loadBulletinForEdit } from '../data/bulletinDrafts';
import { offeringsForBulletin } from '../data/offerings';
import { getChurchInfo, getMemberInfo } from '../data/info';
import { nextIssue } from '../lib/bulletin';
import { formatAgo, formatMonthDay, shiftDateId } from '../lib/dates';
import { db } from '../lib/firebase';
import { EMPTY_BULLETIN_EXTRAS, type Bulletin, type BulletinEditStatus } from '../types';
import { AnnouncementList } from '../ui/AnnouncementList';
import { Button, LinkButton } from '../ui/Button';
import { ConfirmAction } from '../ui/ConfirmAction';
import { Disclosure } from '../ui/Disclosure';
import { Field, TextArea } from '../ui/Field';
import { LoadError } from '../ui/LoadError';
import { Loading } from '../ui/Loading';
import { BulletinExtrasEditor } from './BulletinExtrasEditor';
import {
  comparable,
  fromSaved,
  isForm,
  readForm,
  toHymns,
  toRows,
  type BulletinForm,
} from './bulletinEditorForm';
import { EditorBar, EditorErrorLink, EditorHead, StateBadge } from './EditorBar';
import { EditorLayout, EditorSection } from './EditorLayout';
import { HymnEditor } from './HymnEditor';
import { OrderEditor } from './OrderEditor';
import { PairRows } from './PairRows';
import { useEditorDraft, useSaveShortcut } from './useEditorDraft';
import { useNow } from './editorUtils';
import { useBulletinActions } from './useBulletinActions';
import { BulletinPreview } from './BulletinPreview';
import { PublishManagement } from './PublishManagement';
import s from './BulletinEditor.module.css';

const PrintBulletin = lazy(() => import('../print/PrintBulletin'));

const STATUS: Record<BulletinEditStatus, string> = {
  new: '새 주보',
  draft: '초안',
  published: '게시 중',
  'published-with-draft': '게시 중 · 고친 초안 있음',
};
export function BulletinEditor({
  myUid,
  thisSunday,
  initialDate = thisSunday,
  onDateChange,
  onOpenGifts,
}: {
  myUid: string;
  thisSunday: string;
  initialDate?: string;
  onDateChange?(date: string): void;
  /** 「드린 예물 적기」를 누를 때: 이 주보에 실릴 주일(주보 날짜의 한 주 전) */
  onOpenGifts?(sunday: string): void;
}) {
  const [date, setDate] = useState(initialDate);
  const guardedClick = useGuardedLinkClick();
  const [printing, setPrinting] = useState(false);
  const draft = useEditorDraft<BulletinForm>('bulletin', date, setDate, comparable, isForm);
  const [copied, setCopied] = useState<{
    date: string;
    from: string;
    before: Pick<BulletinForm, 'order' | 'hymns'>;
  } | null>(null);
  const [checked, setChecked] = useState<string | null>(null);
  const [focusBad, setFocusBad] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const publishedLink = useRef<HTMLAnchorElement>(null);
  const statusId = useId();
  const refocusTitle = useRef(false);
  const now = useNow();
  useEffect(() => {
    onDateChange?.(date);
  }, [date, onDateChange]);
  const one = useLoader(
    useCallback(async () => {
      const [edit, sermon] = await Promise.all([
        loadBulletinForEdit(db, date),
        getSermon(db, date),
      ]);
      if (edit.content) return { date, edit, sermon, start: null };
      const [template, recent] = await Promise.all([
        getTemplate(db),
        listBulletins(db).catch(() => []),
      ]);
      const prev = recent.find((b) => b.date < date);
      return {
        date,
        edit,
        sermon,
        start: { order: template.order, issue: prev ? nextIssue(prev.issue) : '' },
      };
    }, [date]),
  );
  const past = useLoader(useCallback(() => listBulletins(db), []));
  const news = useLoader(useCallback(() => activeAnnouncements(db, date), [date]));
  // 「하나님께 드린 예물」: 편집 폼에 두지 않고 지난주일에 적어 둔 명단을 그대로 보여 준다(게시할 때 새로 읽어 싣는다).
  const gifts = useLoader(useCallback(async () => ({ date, names: await offeringsForBulletin(db, date) }), [date]));
  const offerings = gifts.data?.date === date ? gifts.data.names : null;
  const info = useLoader(
    useCallback(
      async () => ({ church: await getChurchInfo(db), members: await getMemberInfo(db) }),
      [],
    ),
  );
  const loaded = one.data?.date === date ? one.data : undefined;
  const { open } = draft;
  useEffect(() => {
    if (!loaded) return;
    open(
      loaded.edit.content
        ? fromSaved(loaded.edit.content, loaded.edit.members)
        : fromSaved(
            {
              ...EMPTY_BULLETIN_EXTRAS,
              order: loaded.start!.order,
              hymns: [],
              scripture: '',
              sermonTitle: '',
              issue: loaded.start!.issue,
            },
            null,
          ),
      Math.max(loaded.edit.draftSavedAt?.toMillis() ?? 0, loaded.edit.publishedAt?.toMillis() ?? 0),
    );
  }, [loaded, open]);
  useEffect(() => {
    if (!focusBad) return;
    const frame = requestAnimationFrame(() => rootRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
    return () => cancelAnimationFrame(frame);
  }, [focusBad]);
  function focusProblem() {
    setChecked(date);
    setFocusBad((n) => n + 1);
  }
  const { busy, meta, hasPublished, save, saveAsTemplate, takeDown, discard } = useBulletinActions({
    date, myUid, edit:loaded?.edit, draft, focusProblem,
    onSaved: (published) => { setCopied(null); setChecked(null); if(published) void past.reload(); },
    onDestructive: () => { refocusTitle.current = true; },
  });
  // 게시하면 실리는 학생 이름을 누르기 전에 알린다. 명단은 「불러오기」로 가져온 것만 실린다.
  const rosterNames = (draft.value?.roster?.classes ?? []).reduce((n, c) => n + c.students.length, 0);
  const rosterNotice = rosterNames > 0 ? ` 반별 명단(학생 ${rosterNames}명의 이름과 출석 표시)도 함께 실려요.` : '';
  useEffect(() => {
    if (!busy && refocusTitle.current) {
      refocusTitle.current = false;
      titleRef.current?.focus();
    }
  }, [busy]);
  useSaveShortcut(() => {
    if (printing) return;
    if (rootRef.current?.querySelector('[data-confirm-action]:not([hidden] *)')) return;
    if (!busy && loaded && draft.value && !draft.pending && (draft.dirty || meta.status === 'new')) void save(false);
  });
  const form = draft.value;
  if (!loaded || !form)
    return one.error && !one.loading ? (
      <LoadError error={one.error} onRetry={one.reload} />
    ) : (
      <Loading />
    );
  const read = readForm(form);
  const errors = checked === date ? read.errors : null;
  const source = past.data?.find((b) => b.date < date);
  const update = (patch: Partial<BulletinForm>) => draft.set((f) => ({ ...f, ...patch }));
  function copyFrom(b: Bulletin) {
    setCopied({ date, from: b.date, before: { order: form!.order, hymns: form!.hymns } });
    update({ order: toRows(b.order), hymns: toHymns(b.hymns) });
  }
  const pending = draft.pending;
  const status = (
    <>
      {form.issue && <span>{form.issue}</span>}
      <StateBadge
        tone={meta.status === 'published' ? 'ok' : meta.status === 'new' ? 'new' : 'draft'}
      >
        {STATUS[meta.status]}
      </StateBadge>
      <span>
        {meta.draftAt
          ? `${formatAgo(meta.draftAt, now)} 초안 저장`
          : meta.publishedAt
            ? `${formatAgo(meta.publishedAt, now)} 게시`
            : meta.status === 'new'
              ? '기본 순서로 시작했어요'
              : '학생에게 보이지 않아요'}
      </span>
      {meta.draftAt && meta.publishedAt && <span>학생이 보는 게시본: {formatAgo(meta.publishedAt, now)} 게시</span>}
    </>
  );
  return (
    <div className={s.stack} ref={rootRef}>
      <div inert={busy === 'discard' || busy === 'unpublish'}>
        <EditorLayout
          bulletinRoute
          preview={
            <section id="editor-preview" tabIndex={-1} className={s.previewSection}>
              <BulletinPreview date={date} read={read} offerings={offerings} sermon={loaded.sermon} announcements={news.data ?? []} info={info.data} />
              <PublishManagement hasPublished={hasPublished} hasDraft={meta.status === 'published-with-draft'} busy={busy !== null} takeDown={takeDown} discard={discard} />
            </section>
          }
          sections={[
            { id: 'editor-date', title: '날짜·호수·상태' },
            { id: 'editor-word', title: '이번 주 말씀' },
            { id: 'editor-order', title: '예배 순서', summary: `${form.order.length}개 순서` },
            { id: 'editor-hymns', title: '찬양' },
            { id: 'editor-news', title: '광고' },
            { id: 'editor-servers', title: '다음 주 예배위원' },
            { id: 'editor-extras', title: '출석·새 친구·생일' },
            { id: 'editor-preview', title: '게시 전 확인' },
          ]}
        >
          <EditorSection id="editor-date" title="날짜·호수·상태">
            <EditorHead
              label="주보 날짜"
              date={date}
              thisSunday={thisSunday}
              latest={shiftDateId(thisSunday, 28)}
              disabled={busy !== null}
              onRequestDate={draft.requestDate}
              confirmDate={pending?.kind === 'date' ? { onStay: draft.stay, onLeave: draft.leave } : null}
              recovered={draft.recovered}
              serverNewer={draft.serverNewer}
              onRevert={draft.revert}
              status={status}
            />
            <Field
              label="호수"
              value={form.issue}
              onChange={(e) => update({ issue: e.target.value })}
            />
            <Button variant="secondary" disabled={!!busy || !!pending} onClick={() => setPrinting(true)}>
              인쇄용 PDF 받기
            </Button>
          </EditorSection>
          <EditorSection
            id="editor-word"
            title="이번 주 말씀"
            description="말씀을 먼저 적고 예배를 준비해요."
            tone="tint"
          >
            <div className={s.fields}>
              <div className={s.wordPair}>
                <Field
                  ref={titleRef}
                  label="설교 제목"
                  value={form.sermonTitle}
                  onChange={(e) => update({ sermonTitle: e.target.value })}
                />
                <Field
                  label="성경 본문"
                  value={form.scripture}
                  onChange={(e) => update({ scripture: e.target.value })}
                />
              </div>
              {loaded.sermon?.title && loaded.sermon.title !== form.sermonTitle && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    update({
                      sermonTitle: loaded.sermon!.title,
                      scripture: form.scripture || loaded.sermon!.scripture,
                    })
                  }
                >
                  설교 제목 가져오기
                </Button>
              )}
              <p className={s.hint}>
                순서표의 성경봉독·설교 내용을 비우면 여기 적은 말씀이 보여요.
              </p>
              <Field
                label="인도자"
                value={form.leader}
                onChange={(e) => update({ leader: e.target.value })}
              />
              <div className={s.openingPair}>
                <TextArea
                  label="여는 말씀"
                  rows={2}
                  value={form.openingText}
                  onChange={(e) => update({ openingText: e.target.value })}
                />
                <Field
                  label="말씀 출처"
                  value={form.openingRef}
                  onChange={(e) => update({ openingRef: e.target.value })}
                />
              </div>
            </div>
          </EditorSection>
          <EditorSection
            id="editor-order"
            title="예배 순서"
            description="순서를 눌러 고쳐요. 넓은 화면에서는 표에서 바로 입력해요."
          >
            <div className={s.tools}>
              <Button
                variant="secondary"
                size="sm"
                aria-describedby={!source ? 'previous-bulletin-reason' : undefined}
                disabled={!source || busy !== null}
                onClick={() => source && copyFrom(source)}
              >
                지난 주에서 가져오기
              </Button>
              <ConfirmAction key={date} tone="action" quiet label="기본 순서 저장"
                message={`다음 새 주보부터 이 ${read.doc.order.length}줄로 시작해요. 기본 순서를 바꿀까요?`}
                confirmLabel="기본 순서로 적용" disabled={busy !== null && busy !== 'template'} onConfirm={saveAsTemplate} />
            </div>
            {!source && <p id="previous-bulletin-reason" className={s.hint}>{past.loading ? '지난 주보를 찾고 있어요.' : past.error ? '지난 주보를 불러오지 못했어요.' : '이 날짜보다 앞서 게시한 주보가 없어 가져올 순서가 없어요.'}</p>}
            {copied?.date === date && (
              <p role="status" className={s.note}>
                {formatMonthDay(copied.from)} 주보의 순서와 찬양을 가져왔어요.
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    update(copied.before);
                    setCopied(null);
                  }}
                >
                  되돌리기
                </Button>
              </p>
            )}
            <OrderEditor
              rows={form.order}
              scripture={form.scripture}
              sermonTitle={form.sermonTitle}
              onChange={(order) => update({ order })}
            />
          </EditorSection>
          <EditorSection id="editor-hymns" title="찬양">
            <Disclosure
              title="찬양 목록 고치기"
              sub={`${form.hymns.filter((h) => h.text.trim()).length}곡을 적었어요`}
            >
              <HymnEditor hymns={form.hymns} onChange={(hymns) => update({ hymns })} />
            </Disclosure>
          </EditorSection>
          <EditorSection
            id="editor-news"
            title="광고"
            description="이 주일 주보에 보일 소식이에요."
          >
            {news.data === undefined ? (
              news.error ? (
                <LoadError error={news.error} onRetry={news.reload} />
              ) : (
                <Loading />
              )
            ) : news.data.length ? (
              <AnnouncementList items={news.data} dates />
            ) : (
              <p className={s.hint}>이 주일에 보일 광고가 없어요.</p>
            )}
            <LinkButton
              variant="secondary"
              size="sm"
              href={teacherHref('admin', 'announcements')}
              onClick={(e) => {
                if (busy) {
                  e.preventDefault();
                  return;
                }
                draft.keepLocal();
              }}
            >
              광고 관리
            </LinkButton>
            <p className={s.hint}>다녀와도 지금 쓰는 내용과 주일은 이 기기에 남아 있어요.</p>
          </EditorSection>
          <EditorSection
            id="editor-servers"
            title="다음 주 예배위원"
            description={`${formatMonthDay(shiftDateId(date, 7))} 주일을 준비해요.`}
          >
            <Disclosure
              title="예배위원 고치기"
              sub={
                read.doc.nextServers.map((x) => `${x.role} ${x.name}`).join(', ') ||
                '아직 적은 예배위원이 없어요'
              }
            >
              <PairRows
                legend="다음 주 예배위원"
                labelA="맡은 일"
                labelB="이름"
                addLabel="예배위원 추가"
                rows={form.servers}
                onChange={(servers) => update({ servers })}
              />
            </Disclosure>
          </EditorSection>
          <EditorSection
            id="editor-extras"
            title="출석·새 친구·생일"
            tone="community"
            description="불러온 내용을 확인하고 필요한 곳만 고쳐요."
          >
            <BulletinExtrasEditor
              date={date}
              value={form}
              errors={errors}
              revealErrors={focusBad}
              onChange={(fn) => draft.set((f) => ({ ...f, ...fn(f) }))}
            />
            <p className={s.giftNote} data-gift-note>
              <strong>하나님께 드린 예물</strong>
              {offerings
                ? ` ${formatMonthDay(offerings.sunday)} 주일에 적어 둔 이름 ${offerings.tithe.length + offerings.thanks.length + offerings.weekly.length}명이 게시할 때 함께 실려요.`
                : ` ${formatMonthDay(shiftDateId(date, -7))} 주일 명단이 아직 없어요. 적어 두면 게시할 때 함께 실려요.`}
              {' '}
              <a href={teacherHref('admin', 'offerings')}
                onClick={(e) => { onOpenGifts?.(shiftDateId(date, -7)); guardedClick(e); }}>드린 예물 적기</a>
            </p>
          </EditorSection>
        </EditorLayout>
      </div>
      <EditorBar
        statusId={statusId}
        dirty={draft.dirty}
        note={
          meta.status === 'published' && !draft.dirty
            ? <LinkButton onClick={rememberStoryOrigin} ref={el => { publishedLink.current = el; focusReturningStoryLink(el); }} variant="ghost" size="sm" href={teacherHref('bulletin', date)}>게시된 주보 보기</LinkButton>
            : hasPublished
            ? '초안 저장은 학생이 보는 주보를 바꾸지 않아요.'
            : '게시해야 학생에게 보여요.'
        }
        validation={
          errors ? (
            <EditorErrorLink onClick={focusProblem}>
              {errors.classes.length || errors.teachers ? '출석 인원' : '생일 날짜'}을 확인해 주세요
              — 고칠 곳으로
            </EditorErrorLink>
          ) : undefined
        }
        leave={pending?.kind === 'nav' ? { onStay: draft.stay, onLeave: draft.leave } : null}
      >
        <Button
          variant="secondary"
          busy={busy === 'draft'}
          disabled={(busy !== null && busy !== 'draft') || (!draft.dirty && meta.status !== 'new')}
          aria-describedby={!draft.dirty && meta.status !== 'new' ? statusId : undefined}
          aria-keyshortcuts="Control+S Meta+S"
          onClick={() => save(false)}
        >
          초안 저장
        </Button>
        <ConfirmAction key={date} tone="action" label="게시"
          message={`누구나 보는 주보에 바로 올라가요.${rosterNotice} 게시할까요?`} confirmLabel="지금 게시하기"
          disabled={(busy !== null && busy !== 'publish') || (meta.status === 'published' && !draft.dirty)}
          describedBy={meta.status === 'published' && !draft.dirty ? statusId : undefined}
          successFocus={publishedLink}
          onConfirm={() => save(true)} />
      </EditorBar>
      {printing && (
        <Suspense fallback={<Loading>인쇄 화면을 열고 있어요</Loading>}>
          <PrintBulletin
            db={db}
            bulletin={{ ...read.doc, date }}
            newFriends={read.members.newFriends}
            news={news}
            info={info}
            onClose={() => setPrinting(false)}
          />
        </Suspense>
      )}
    </div>
  );
}
