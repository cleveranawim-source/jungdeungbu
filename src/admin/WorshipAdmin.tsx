import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { teacherHref } from '../app/router';
import { describeError, useToast } from '../app/Toast';
import { useLoader } from '../app/useLoader';
import { activeAnnouncements } from '../data/content';
import { deleteDeck, getDeck, listDecks } from '../data/decks';
import { loadOrderSource, type OrderStatus } from '../data/show';
import {
  addSong, changePlan, clearSermon, dropRow, getPlan, moveSong, removeSong, type PlanContent,
} from '../data/worshipPlans';
import { formatMonthDay, shiftDateId } from '../lib/dates';
import { byTitle, matchesTitle } from '../lib/deckFiles';
import { db } from '../lib/firebase';
import { buildShow, orphanRows, rowKeys, sermonRowIndex, type DeckInfo } from '../lib/show';
import type { Deck, WithId } from '../types';
import { Button, LinkButton } from '../ui/Button';
import { ConfirmAction } from '../ui/ConfirmAction';
import { Icon } from '../ui/icons';
import { LoadError } from '../ui/LoadError';
import { Loading } from '../ui/Loading';
import { SundayStepper } from '../ui/SundayStepper';
import { FilePick, UploadError, UploadJobs, useDeckUpload } from './deckUpload';
import s from './worship.module.css';

const STATUS: Record<OrderStatus, string> = {
  published: '게시된 주보의 예배 순서예요.',
  draft: '아직 게시하지 않은 주보(초안)의 예배 순서예요.',
  none: '이 주일의 주보가 아직 없어서 기본 순서를 보여 드려요.',
};

/** 올리다 멈춘 자료로 보기까지의 시간: 그 안의 것은 다른 분이 지금 올리는 중일 수 있다 */
const STALE_AFTER_MS = 10 * 60 * 1000;

type Apply = (change: (now: PlanContent) => PlanContent) => Promise<PlanContent | null>;

/**
 * 관리 → 예배 화면. 주일마다 예배 순서의 줄에 찬양 곡을 넣고 설교 자료를 올린 뒤 「예배 화면 열기」.
 * 넣는 대로 저장된다. 곡은 「곡 보관함」에 한 번 올려 둔 것을 고른다(여기서 바로 올려도 보관함에 남는다).
 */
export function WorshipAdmin({ myUid, thisSunday }: { myUid: string; thisSunday: string }) {
  const { show } = useToast();
  const [date, setDate] = useState(thisSunday);
  const loaded = useLoader(useCallback(async () => {
    const [source, plan, songs, sermons, notices] = await Promise.all([
      loadOrderSource(db, date), getPlan(db, date), listDecks(db, 'song'), listDecks(db, 'sermon'), activeAnnouncements(db, date),
    ]);
    return { date, source, plan, songs, sermons, notices };
  }, [date]));
  const data = loaded.data?.date === date ? loaded.data : undefined;

  // 올리기는 오래 걸려서 그 사이 주일을 바꿀 수 있다: 끝난 뒤의 일은 「지금 보고 있는 주일」을 기준으로 한다
  const dateNow = useRef(date);
  dateNow.current = date;
  const reloadNow = useRef(loaded.reload);
  reloadNow.current = loaded.reload;
  const reload = useCallback(() => reloadNow.current(), []);

  // 준비는 주일과 함께 들고 있는다: 앞 주일에서 늦게 끝난 저장이 지금 주일의 준비를 덮지 않게
  const [planAt, setPlanAt] = useState<{ date: string; value: PlanContent } | null>(null);
  const plan = planAt?.date === date ? planAt.value : null;
  const [busy, setBusy] = useState(false);
  const [picking, setPicking] = useState<string | null>(null);
  useEffect(() => { setPlanAt(data ? { date: data.date, value: data.plan } : null); }, [data]);
  useEffect(() => { setPicking(null); }, [date]);

  // 이 화면이 이미 아는 자료. 저장하고 보니 모르는 자료가 준비에 들어와 있으면(그 사이 다른 분이 올린 것) 목록을 다시 받는다
  const known = useRef(new Set<string>());
  useEffect(() => { for (const d of [...(data?.songs ?? []), ...(data?.sermons ?? [])]) known.current.add(d.id); }, [data]);

  const apply = useCallback<Apply>(async (change) => {
    setBusy(true);
    try {
      const next = await changePlan(db, myUid, date, change);
      if (dateNow.current === date) {
        setPlanAt({ date, value: next });
        const fresh = [...next.rows.flatMap((r) => r.deckIds), ...(next.sermonDeckId ? [next.sermonDeckId] : [])].filter((id) => !known.current.has(id));
        if (fresh.length > 0) {
          for (const id of fresh) known.current.add(id);
          void reloadNow.current();
        }
      }
      return next;
    } catch (e) {
      show(describeError(e), 'error');
      return null;
    } finally {
      setBusy(false);
    }
  }, [myUid, date, show]);

  const decks = useMemo(() => {
    const map = new Map<string, WithId<Deck>>();
    for (const d of [...(data?.songs ?? []), ...(data?.sermons ?? [])]) if (d.ready) map.set(d.id, d);
    return map;
  }, [data]);

  const total = useMemo(() => {
    if (!data || !plan) return 0;
    const info = new Map<string, DeckInfo>([...decks].map(([id, d]) => [id, { kind: d.kind, title: d.title, pages: d.pages, made: d.made ?? 'pages', box: d.box ?? null }]));
    return buildShow({
      date, order: data.source.order, opening: data.source.opening, motto: { title: '', subtitle: '', verse: '', ref: '' }, sermon: data.source.sermon,
      rows: plan.rows, sermonDeckId: plan.sermonDeckId, decks: info, notices: data.notices,
      members: { birthdays: data.source.birthdays, newFriends: data.source.newFriends },
    }).slides.length;
  }, [data, plan, decks, date]);

  if (!data || !plan) {
    return (
      <div className={s.page}>
        <SundayStepper label="예배 주일" value={date} thisSunday={thisSunday} latest={shiftDateId(thisSunday, 56)} onChange={setDate} />
        {loaded.error && !loaded.loading ? <LoadError error={loaded.error} onRetry={() => void loaded.reload()} /> : <Loading />}
      </div>
    );
  }

  const { source } = data;
  const keys = rowKeys(source.order);
  const byKey = new Map(plan.rows.map((r) => [r.key, r.deckIds]));
  const orphans = orphanRows(source.order, plan.rows);
  // 곡 자리에는 곡만, 설교 자리에는 설교 자료만 자료로 친다(예배 화면과 같은 기준)
  const songOf = (id: string) => { const d = decks.get(id); return d?.kind === 'song' ? d : undefined; };
  const linked = plan.sermonDeckId ? decks.get(plan.sermonDeckId) : undefined;
  const sermon = linked?.kind === 'sermon' ? linked : null;
  const sermonAt = sermonRowIndex(source.order);
  const songCount = keys.reduce((n, k) => n + (byKey.get(k) ?? []).filter((id) => songOf(id)).length, 0);
  // 이 주일에 올리다 멈췄거나 이어지지 못한 설교 자료(보관함에 보이지 않으므로 여기서 지우게 한다)
  const stale = data.sermons.filter((d) => d.date === date && d.id !== plan.sermonDeckId
    && d.createdAt != null && Date.now() - d.createdAt.toMillis() > STALE_AFTER_MS);
  const sermonSlot = (
    <SermonSlot key={date} date={date} myUid={myUid} deck={sermon} missing={plan.sermonDeckId !== null && !sermon}
      stale={stale} busy={busy} apply={apply} reload={reload} />
  );

  return (
    <div className={s.page}>
      <div className={s.top}>
        <SundayStepper label="예배 주일" value={date} thisSunday={thisSunday} latest={shiftDateId(thisSunday, 56)} onChange={setDate} />
        <div className={s.open}>
          <div className={s.openText}>
            <p className={s.openCount}><b>{total}</b>장</p>
            <p>찬양 {songCount}곡 · 설교 자료 {sermon ? `${sermon.pages}장` : '없음'}</p>
          </div>
          <LinkButton href={teacherHref('show', date)} size="lg" icon={<Icon name="screen" />}>예배 화면 열기</LinkButton>
        </div>
        <p className={s.lead}>
          {STATUS[source.status]}{' '}
          {source.status !== 'published' && <a href={teacherHref('admin', 'bulletin')}>주보 작성으로 가기</a>}
          {' '}곡은 넣는 대로 저장돼요.
        </p>
        {source.heldNames > 0 && (
          <p className={s.lead}>
            <Icon name="info" size={16} /> 주보를 게시하기 전이라 생일·새 친구 이름 {source.heldNames}명은 예배 화면에 나오지 않아요. 게시하면 나와요.
          </p>
        )}
      </div>

      <ol className={s.order} aria-label="예배 순서">
        {source.order.map((row, i) => {
          const key = keys[i];
          const ids = byKey.get(key) ?? [];
          const sermonRow = i === sermonAt;
          return (
            <li key={key} className={s.row} data-has={ids.length > 0 || (sermonRow && sermon !== null) || undefined}>
              <span className={s.no} aria-hidden="true">{i + 1}</span>
              <div className={s.rowMain}>
                <div className={s.rowHead}>
                  <div className={s.rowName}>
                    <h2 className={s.rowType}>{row.type || `순서 ${i + 1}`}</h2>
                    {(row.title || row.detail) && <p className={s.rowSub}>{[row.title, row.detail].filter(Boolean).join(' · ')}</p>}
                  </div>
                  {/* 곡이 없는 줄은 조용한 단추 하나로: 곡을 넣지 않는 순서가 더 많다 */}
                  {ids.length === 0 && picking !== key && (
                    <button type="button" className={s.addQuiet} onClick={() => setPicking(key)}>
                      <Icon name="plus" size={18} />곡 넣기
                    </button>
                  )}
                </div>

                {ids.length > 0 && (
                  <ul className={s.songs} aria-label={`${row.type}에 넣은 곡`}>
                    {ids.map((id, n) => {
                      const deck = songOf(id);
                      const name = deck?.title ?? '지워진 곡';
                      return (
                        <li key={id} className={s.song} data-gone={!deck || undefined}>
                          <Icon name={deck ? 'music' : 'alert'} size={18} />
                          <span className={s.songName}><b>{name}</b>{deck && <span>{deck.pages}장</span>}</span>
                          <span className={s.songTools}>
                            {ids.length > 1 && (
                              <>
                                <button type="button" disabled={busy || n === 0} onClick={() => void apply(moveSong(key, id, -1))}>
                                  <Icon name="arrowUp" size={18} label={`${name} 앞으로`} />
                                </button>
                                <button type="button" disabled={busy || n === ids.length - 1} onClick={() => void apply(moveSong(key, id, 1))}>
                                  <Icon name="arrowDown" size={18} label={`${name} 뒤로`} />
                                </button>
                              </>
                            )}
                            <button type="button" disabled={busy} onClick={() => void apply(removeSong(key, id))}>
                              <Icon name="close" size={18} label={`${name} 빼기`} />
                            </button>
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}

                {sermonRow && sermonSlot}

                {picking === key ? (
                  <SongPicker
                    rowName={row.type}
                    songs={data.songs}
                    picked={ids}
                    myUid={myUid}
                    busy={busy}
                    onPick={(id) => apply(addSong(key, id))}
                    onUnpick={(id) => apply(removeSong(key, id))}
                    onUploaded={async (id) => {
                      const added = await apply(addSong(key, id));
                      await reload();
                      if (!added) throw new UploadError('보관함에는 올렸지만 이 순서에 넣지 못했어요. 위 목록에서 골라 넣어 주세요');
                    }}
                    onClose={() => setPicking(null)}
                  />
                ) : ids.length > 0 && (
                  <button type="button" className={s.add} onClick={() => setPicking(key)}>
                    <Icon name="plus" size={18} />곡 더 넣기
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ol>

      {sermonAt < 0 && plan.sermonDeckId !== null && (
        <section className={s.orphans} aria-labelledby="no-sermon-row">
          <h2 id="no-sermon-row"><Icon name="alert" size={20} />설교 순서를 찾지 못했어요</h2>
          <p>주보의 예배 순서에 「설교」나 「말씀」이 들어간 줄이 없어서, 올려 둔 설교 자료가 예배 화면에 나오지 않아요. 주보 작성에서 순서 이름을 확인해 주세요.</p>
          {sermonSlot}
        </section>
      )}

      {orphans.length > 0 && (
        <section className={s.orphans} aria-labelledby="orphans">
          <h2 id="orphans"><Icon name="alert" size={20} />자리를 잃은 곡이 있어요</h2>
          <p>주보에서 순서의 이름이 바뀌어 붙을 줄이 없어졌어요. 빼고, 위에서 맞는 순서에 다시 넣어 주세요.</p>
          <ul>
            {orphans.map((r) => (
              <li key={r.key}>
                <span><b>{r.key.replace(/#\d+$/, '')}</b> {r.deckIds.map((id) => songOf(id)?.title ?? '지워진 곡').join(' · ')}</span>
                <Button variant="secondary" size="sm" disabled={busy} onClick={() => void apply(dropRow(r.key))}>빼기</Button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <p className={s.foot}>
        <Icon name="info" size={18} />
        <span>악보와 설교 자료는 로그인한 담당자와 예배실 화면에서만 열려요. 학생이 보는 주보에는 나오지 않아요. {formatMonthDay(date)} 예배가 끝나면 예배 화면의 「나가기」에서 로그아웃해 주세요.</span>
      </p>
    </div>
  );
}

/** 설교 줄: 이 주일의 설교 자료(PDF) 한 벌 */
function SermonSlot({ date, myUid, deck, missing, stale, busy, apply, reload }: {
  date: string;
  myUid: string;
  deck: WithId<Deck> | null;
  missing: boolean;
  /** 이 주일에 올리다 멈췄거나 이어지지 못하고 남은 설교 자료 */
  stale: WithId<Deck>[];
  busy: boolean;
  apply: Apply;
  reload(): Promise<void>;
}) {
  const { show } = useToast();
  const [clearing, setClearing] = useState(false);
  const upload = useDeckUpload({
    kind: 'sermon', myUid, date,
    onUploaded: async (id) => {
      // 저장하는 그 순간에 이어져 있던 자료를 적어 둔다(내 화면이 본 것이 아니라 — 그 사이 다른 분이 바꿨을 수 있다)
      const before = { id: null as string | null };
      const next = await apply((now) => { before.id = now.sermonDeckId; return { ...now, sermonDeckId: id }; });
      if (!next) {
        // 이어지지 못한 자료는 어디에도 보이지 않으므로 거둔다
        await deleteDeck(db, id).catch(() => {});
        throw new UploadError('올린 자료를 이 주일에 잇지 못했어요. 연결을 확인하고 다시 올려 주세요');
      }
      // 바꿔 올리면 앞의 자료는 지운다(설교 자료는 보관함에 쌓아 두지 않는다). 곡은 건드리지 않는다
      if (before.id && before.id !== id) await dropSermonDeck(before.id, date).catch(() => {});
      await reload();
    },
  });
  return (
    <div className={s.sermon}>
      {deck ? (
        <div className={s.song}>
          <Icon name="screen" size={18} />
          <span className={s.songName}><b>{deck.title}</b><span>{deck.pages}장</span></span>
          <ConfirmAction
            label="설교 자료 빼기"
            icon="trash"
            quiet
            disabled={busy || upload.busy}
            confirmLabel="빼고 지우기"
            message="이 주일의 설교 자료를 지워요. 다시 쓰려면 파일을 다시 올려야 해요."
            onConfirm={async () => {
              // 그 사이 다른 분이 새 자료로 바꿨으면 그 연결은 그대로 두고, 내가 보던 자료만 지운다
              if (!(await apply(clearSermon(deck.id)))) return;
              await dropSermonDeck(deck.id, date);
              show('설교 자료를 뺐어요');
              await reload();
            }}
          />
        </div>
      ) : (
        <p className={s.hint}>
          {missing ? '올려 둔 설교 자료를 찾지 못했어요. 다시 올려 주세요.' : '설교 PPT를 파워포인트에서 「PDF로 저장」해 올리면 설교 순서에 이어서 나와요.'}
        </p>
      )}
      <FilePick label={deck ? '다른 파일로 바꾸기' : '설교 자료 올리기'} variant="secondary" busy={upload.busy}
        onFiles={(files) => void upload.start(files.slice(0, 1))} />
      {/* 다 올린 자료는 위에 이미 보인다: 올리는 중이거나 못 올린 것만 알린다 */}
      <UploadJobs jobs={upload.jobs.filter((j) => j.phase !== 'done')} />
      {stale.length > 0 && !upload.busy && (
        <p className={s.hint}>
          올리다 멈춘 설교 자료가 {stale.length}개 남아 있어요.{' '}
          <Button variant="ghost" size="sm" busy={clearing} onClick={async () => {
            setClearing(true);
            try {
              for (const d of stale) await deleteDeck(db, d.id);
              show('남은 자료를 지웠어요');
            } catch (e) {
              show(describeError(e), 'error');
            } finally {
              setClearing(false);
              await reload();
            }
          }}>지우기</Button>
        </p>
      )}
    </div>
  );
}

/** 이 주일의 설교 자료일 때만 지운다: 잘못 이어진 곡이나 다른 주일의 자료는 건드리지 않는다 */
async function dropSermonDeck(id: string, date: string): Promise<void> {
  const deck = await getDeck(db, id);
  if (deck && deck.kind === 'sermon' && (deck.date === date || deck.date == null)) await deleteDeck(db, id);
}

/** 한 순서에 넣을 곡 고르기: 보관함에서 찾거나, 없는 곡은 바로 올린다 */
function SongPicker({ rowName, songs, picked, myUid, busy, onPick, onUnpick, onUploaded, onClose }: {
  rowName: string;
  songs: WithId<Deck>[];
  picked: string[];
  myUid: string;
  busy: boolean;
  onPick(id: string): Promise<unknown>;
  onUnpick(id: string): Promise<unknown>;
  onUploaded(id: string): Promise<void>;
  onClose(): void;
}) {
  const [query, setQuery] = useState('');
  const upload = useDeckUpload({ kind: 'song', myUid, onUploaded });
  const ready = useMemo(() => songs.filter((d) => d.ready).sort(byTitle), [songs]);
  const shown = ready.filter((d) => matchesTitle(d.title, query));
  return (
    <section className={s.picker} aria-label={`${rowName}에 넣을 곡 고르기`}>
      <header className={s.pickerHead}>
        <label className={s.find}>
          <Icon name="search" size={20} />
          <span className="sr-only">곡 찾기</span>
          {/* 고르기를 열면 바로 찾을 수 있게 */}
          <input type="search" value={query} placeholder="곡 제목으로 찾기" autoComplete="off" autoFocus onChange={(e) => setQuery(e.target.value)} />
        </label>
        <Button variant="ghost" size="sm" onClick={onClose}>닫기</Button>
      </header>
      {ready.length === 0 ? (
        <p className={s.hint}>보관함에 곡이 아직 없어요. 아래에서 악보나 PDF를 올리면 바로 이 순서에 들어가요.</p>
      ) : shown.length === 0 ? (
        <p className={s.hint}>「{query.trim()}」 제목의 곡이 없어요. 아래에서 새로 올릴 수 있어요.</p>
      ) : (
        <ul className={s.choices}>
          {shown.map((d) => {
            const on = picked.includes(d.id);
            return (
              <li key={d.id}>
                <button type="button" aria-pressed={on} disabled={busy} onClick={() => void (on ? onUnpick(d.id) : onPick(d.id))}>
                  <span className={s.tick} aria-hidden="true">{on && <Icon name="check" size={18} />}</span>
                  <b>{d.title}</b>
                  <span>{d.pages}장</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <footer className={s.pickerFoot}>
        <span>보관함에 없는 곡이에요?</span>
        <FilePick label="새 곡 올리기" variant="secondary" multiple busy={upload.busy} onFiles={(files) => void upload.start(files)} />
      </footer>
      <UploadJobs jobs={upload.jobs} />
    </section>
  );
}
