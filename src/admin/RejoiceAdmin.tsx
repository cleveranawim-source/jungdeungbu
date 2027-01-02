import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useLeaveGuard } from '../app/leaveGuard';
import { openHref } from '../app/router';
import { describeError, useToast } from '../app/Toast';
import { useLoader } from '../app/useLoader';
import { listRejoice, RejoiceChanged, saveRejoice } from '../data/rejoice';
import { formatMonthDay, shiftDateId, toDateId } from '../lib/dates';
import { db } from '../lib/firebase';
import {
  comingSunday, moveRow, pastSongs, REJOICE_MAX_SONGS, REJOICE_TITLE_MAX, rowProblem, rowsFromSongs, rowsProblem,
  rowsSnapshot, songsFromRows, withWeek, type RejoiceSong, type RejoiceWeek, type RowProblem, type SongRow,
} from '../lib/rejoice';
import { thumbUrl, videoIdFrom, watchUrl } from '../lib/youtube';
import { Button } from '../ui/Button';
import { Disclosure } from '../ui/Disclosure';
import { Icon } from '../ui/icons';
import { LoadError } from '../ui/LoadError';
import { Loading } from '../ui/Loading';
import { SundayStepper } from '../ui/SundayStepper';
import { EditorBar, LeaveConfirm } from './EditorBar';
import { newKey } from './editorUtils';
import ed from './editor.module.css';
import s from './RejoiceAdmin.module.css';

const blank = (): SongRow => ({ k: newKey(), title: '', link: '' });
const PROBLEM: Record<RowProblem, string> = {
  'title-missing': '곡 제목을 적어 주세요.',
  'link-missing': '유튜브 링크를 붙여 넣어 주세요.',
  'link-invalid': '유튜브 영상 주소가 아니에요. 유튜브에서 「공유 → 링크 복사」한 주소를 붙여 넣어 주세요.',
};
/** 「지난 찬양에서 가져오기」에 보이는 곡 수 */
const PAST_SHOWN = 30;

/**
 * 관리 → 리조이스(docs/intent/rejoice-tab.md). 주일을 고르고 그 주에 부를 찬양의 제목과 유튜브 링크를 순서대로 적는다.
 * 저장하면 누구나 보는 「리조이스」 탭에 올라간다. 지난 주일 것은 지우지 않으면 「지난 찬양」에 남는다.
 * 곡 보관함·예배 화면·주보의 찬양 칸과는 이어져 있지 않다.
 */
export function RejoiceAdmin({ myUid, thisSunday }: { myUid: string; thisSunday: string }) {
  const { show } = useToast();
  // 올리는 것은 늘 다가오는 주일 것이다: 월~목에도 지난 주일이 아니라 다음 주일로 연다
  const coming = comingSunday(thisSunday, toDateId(new Date()));
  const [date, setDate] = useState(coming);
  const shownDate = useRef(date);
  shownDate.current = date;
  const [rows, setRows] = useState<SongRow[] | null>(null);
  const [base, setBase] = useState('');
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<{ go(): void } | null>(null);
  const [wanted, setWanted] = useState<string | null>(null);
  /** 방금 지운 곡(되돌릴 수 있게 자리와 함께 둔다). 다른 곡을 지우거나 저장하거나 주일을 옮기면 잊는다. */
  const [removed, setRemoved] = useState<{ row: SongRow; at: number } | null>(null);
  const listRef = useRef<HTMLOListElement>(null);
  const addRef = useRef<HTMLButtonElement>(null);
  /** 다음에 초점을 줄 곳: 앞에서부터 맞는(꺼지지 않은) 것 하나. 빈 목록이면 「곡 더하기」. */
  const focus = useRef<string[] | null>(null);

  // 올린 주일을 모두 한 번에 읽는다(주일을 옮길 때마다 기다리지 않고, 「지난 찬양에서 가져오기」에도 쓴다)
  const weeks = useLoader(useCallback(() => listRejoice(db, { max: 300 }), []));
  // 이 화면에서 저장한 것(과 저장하다 알게 된 다른 분의 것)은 다시 읽어 오기를 기다리지 않고 바로 반영한다.
  // 다시 읽어 온 목록이 오면(weeks.data 가 바뀌면) 그것이 더 새것이므로 이 덧댐은 버린다.
  const [patch, setPatch] = useState<{ over: RejoiceWeek[] | undefined; saved: Record<string, RejoiceSong[]> }>({ over: undefined, saved: {} });
  const listed = weeks.data;
  const all = useMemo(() => {
    if (!listed || patch.over !== listed) return listed;
    return Object.entries(patch.saved).reduce<RejoiceWeek[]>((list, [d, songs]) => withWeek(list, d, songs), listed);
  }, [listed, patch]);
  const remember = (d: string, songs: RejoiceSong[]) => setPatch((p) => ({ over: listed, saved: { ...(p.over === listed ? p.saved : {}), [d]: songs } }));
  const saved = useMemo(() => all?.find((w) => w.date === date)?.songs, [all, date]);
  const ready = all !== undefined;

  // 주일을 옮기거나 처음 읽어 왔을 때 그 주일의 곡으로 줄을 채운다. 아직 없는 주일은 빈 줄 하나로 연다.
  const filled = useRef<string | null>(null);
  /** 지금 줄들이 바탕으로 삼은 저장본. 저장할 때 서버의 것이 이것과 다르면 그 사이 다른 분이 고친 것이다. */
  const seen = useRef<RejoiceSong[]>([]);
  useEffect(() => {
    if (!ready || filled.current === date) return;
    filled.current = date;
    seen.current = saved ?? [];
    const start = saved?.length ? rowsFromSongs(saved, newKey) : [blank()];
    setRows(start);
    setBase(rowsSnapshot(start));
    setTried(false);
    setRemoved(null);
  }, [ready, date, saved]);

  // 줄을 더하면 새 줄의 제목 칸으로, 지우면 이웃 줄(없으면 「곡 더하기」)로, 옮기면 옮긴 줄의 같은 단추로 초점을 옮긴다
  useLayoutEffect(() => {
    const want = focus.current;
    if (want === null) return;
    focus.current = null;
    const page = listRef.current?.closest('fieldset');
    const target = want.flatMap((sel) => [...(page?.querySelectorAll<HTMLElement>(sel) ?? [])])
      .find((el) => !(el as HTMLButtonElement).disabled);
    (target ?? addRef.current)?.focus();
  });

  const dirty = rows !== null && rowsSnapshot(rows) !== base;
  useLeaveGuard(useMemo(() => (dirty ? (go: () => void) => setPending({ go }) : null), [dirty]), true);

  const others = useMemo(
    () => (all && rows ? pastSongs(all, date, songsFromRows(rows)).slice(0, PAST_SHOWN) : []),
    [all, date, rows],
  );

  if (!rows) {
    if (weeks.error && !weeks.loading) return <LoadError error={weeks.error} onRetry={weeks.reload} />;
    return <Loading />;
  }

  const songs = songsFromRows(rows);
  const full = rows.length >= REJOICE_MAX_SONGS;
  const problem = tried ? rowsProblem(rows) : null;
  const set = (k: string, patch: Partial<SongRow>) => setRows((list) => list && list.map((r) => (r.k === k ? { ...r, ...patch } : r)));

  function requestDate(next: string) {
    if (dirty) setWanted(next);
    else setDate(next);
  }
  function add(row = blank()) {
    focus.current = [`[data-song="${row.k}"] input`];
    setRows((list) => (list && list.length < REJOICE_MAX_SONGS ? [...list, row] : list));
  }
  function remove(k: string) {
    const i = rows!.findIndex((r) => r.k === k);
    const near = rows![i + 1] ?? rows![i - 1];
    const row = rows![i];
    // 적어 둔 것이 있는 줄만 되돌릴 수 있게 남긴다. 되돌리기 단추가 나오면 초점도 그리로 보낸다(잘못 눌렀을 때 바로 되돌리게)
    const kept = row.title.trim() || row.link.trim() ? { row, at: i } : null;
    focus.current = kept ? ['[data-undo]'] : near ? [`[data-song="${near.k}"] input`] : [];
    setRemoved(kept);
    setRows((list) => list && list.filter((r) => r.k !== k));
  }
  function undo() {
    if (!removed || rows!.length >= REJOICE_MAX_SONGS) return;
    const { row, at } = removed;
    focus.current = [`[data-song="${row.k}"] input`];
    setRemoved(null);
    setRows((list) => list && [...list.slice(0, at), row, ...list.slice(at)]);
  }
  function move(k: string, by: -1 | 1) {
    // 맨 위나 맨 아래에 닿아 그 단추가 꺼지면 반대쪽 단추로 간다
    focus.current = [`[data-song="${k}"] [data-move="${by}"]`, `[data-song="${k}"] [data-move]`];
    setRows((list) => list && moveRow(list, k, by));
  }
  /** 지난 곡을 가져온다: 빈 줄이 있으면 그 줄을 채우고, 없으면 줄을 더한다 */
  function bring(title: string, videoId: string) {
    const row = { title, link: watchUrl(videoId) };
    const empty = rows!.find((r) => !r.title.trim() && !r.link.trim());
    if (empty) {
      // 누른 단추는 목록에서 빠진다: 채운 줄의 제목 칸으로 초점을 옮긴다
      focus.current = [`[data-song="${empty.k}"] input`];
      set(empty.k, row);
    } else add({ k: newKey(), ...row });
  }

  async function save() {
    setWanted(null);
    setTried(true);
    const bad = rowsProblem(rows!);
    if (bad) {
      focus.current = [`[data-song="${rows![bad.n - 1].k}"] ${bad.problem === 'title-missing' ? 'input' : 'input[inputmode="url"]'}`];
      setRows((list) => list && [...list]);
      return;
    }
    setBusy(true);
    const savedDate = date;
    try {
      const clean = await saveRejoice(db, myUid, savedDate, songsFromRows(rows!), seen.current);
      remember(savedDate, clean);
      // 늦게 끝난 저장이 다른 주일의 줄을 덮지 않게
      if (shownDate.current === savedDate) {
        seen.current = clean;
        const next = clean.length ? rowsFromSongs(clean, newKey) : [blank()];
        setRows(next);
        setBase(rowsSnapshot(next));
        setTried(false);
        setRemoved(null);
      }
      show(clean.length
        ? `저장했어요. ${formatMonthDay(savedDate)} 주일 찬양 ${clean.length}곡을 올렸어요`
        : `${formatMonthDay(savedDate)} 주일 찬양을 비웠어요`);
      void weeks.reload();
    } catch (e) {
      if (e instanceof RejoiceChanged) {
        // 그 사이 다른 분이 이 주일을 고쳤다: 덮어쓰지 않고 알린다. 적은 것은 그대로 두고, 한 번 더 누르면 알고서 바꾸는 것이다
        remember(savedDate, e.now);
        if (shownDate.current === savedDate) seen.current = e.now;
        show('그 사이 다른 분이 이 주일 찬양을 고쳤어요. 적은 곡은 그대로 두었어요. 저장을 한 번 더 누르면 지금 적은 곡으로 바꿔요.', 'error');
      } else show(describeError(e), 'error');
    } finally {
      setBusy(false);
    }
  }

  // 이 주일 것이 「리조이스」 탭의 어디에 보이는지
  const comingReady = all?.some((w) => w.date === coming) ?? false;
  const where = date === coming
    ? '저장하면 「리조이스」 탭 맨 위에 바로 나와요.'
    : date > coming
      ? `${formatMonthDay(shiftDateId(date, -6))}(월)부터 「리조이스」 탭 맨 위에 나와요. 그 전에는 보이지 않아요.`
      // 월~목에는 다가오는 주일 것을 올리기 전까지 지난 주일 것이 맨 위에 서 있다
      : date === thisSunday && !comingReady
        ? `지난 주일이에요. ${formatMonthDay(coming)} 주일 찬양을 올리기 전까지는 「리조이스」 탭 맨 위에 나와요.`
        : '지난 주일이에요. 「리조이스」 탭의 「지난 찬양」에 남아요.';

  return (
    <div className={s.page}>
      <div className={s.head}>
        <fieldset className={s.plain} disabled={busy}>
          <SundayStepper label="찬양을 부를 주일" value={date} thisSunday={coming} onChange={requestDate} />
        </fieldset>
        {wanted && !busy && (
          <LeaveConfirm
            detail="날짜를 옮기면 지금 고친 곡이 사라져요."
            leaveLabel="저장하지 않고 옮기기"
            onStay={() => setWanted(null)}
            onLeave={() => { filled.current = null; setDate(wanted); setWanted(null); }}
          />
        )}
        <p className={s.lead}>
          유튜브에서 <strong>공유 → 링크 복사</strong>한 주소를 붙여 넣어 주세요. 누구나 들을 수 있어요.{' '}
          <span role="status">{where}</span>
        </p>
      </div>

      <fieldset className={s.plain} disabled={busy}>
        <legend className="sr-only">{formatMonthDay(date)} 주일 찬양</legend>
        <ol className={s.rows} ref={listRef}>
          {rows.map((r, i) => {
            const n = i + 1;
            const id = `song-${r.k}`;
            const videoId = videoIdFrom(r.link);
            // 잘못된 주소는 적는 자리에서 바로 알리고, 빠뜨린 칸은 저장을 눌렀을 때 알린다
            const issue = tried ? rowProblem(r) : r.link.trim() && !videoId ? 'link-invalid' as const : null;
            return (
              <li key={r.k} className={s.row} data-song={r.k}>
                <div className={s.top}>
                  <span className={ed.num} aria-hidden="true">{n}</span>
                  <label className={`${ed.mini} ${s.grow}`} htmlFor={`${id}-t`}><span className="sr-only">{n}번 </span>곡 제목</label>
                  <button type="button" className={ed.icon} data-move="-1" aria-label={`${n}번 곡 위로`} disabled={i === 0}
                    onClick={() => move(r.k, -1)}><Icon name="arrowUp" size={20} /></button>
                  <button type="button" className={ed.icon} data-move="1" aria-label={`${n}번 곡 아래로`} disabled={i === rows.length - 1}
                    onClick={() => move(r.k, 1)}><Icon name="arrowDown" size={20} /></button>
                  <button type="button" className={`${ed.icon} ${s.trash}`} aria-label={`${n}번 곡 지우기`} onClick={() => remove(r.k)}>
                    <Icon name="trash" size={20} />
                  </button>
                </div>
                <input id={`${id}-t`} className={ed.input} value={r.title} maxLength={REJOICE_TITLE_MAX} autoComplete="off"
                  placeholder="예: 은혜 아니면" enterKeyHint="next"
                  aria-invalid={issue === 'title-missing' || undefined} aria-describedby={issue ? `${id}-issue` : undefined}
                  onChange={(e) => set(r.k, { title: e.target.value })} />
                <label className={ed.mini} htmlFor={`${id}-l`}><span className="sr-only">{n}번 </span>유튜브 링크</label>
                <input id={`${id}-l`} className={ed.input} value={r.link} inputMode="url" autoComplete="off" autoCapitalize="none"
                  autoCorrect="off" spellCheck={false} placeholder="https://youtu.be/…" enterKeyHint="done"
                  aria-invalid={issue === 'link-missing' || issue === 'link-invalid' || undefined}
                  aria-describedby={issue ? `${id}-issue` : undefined}
                  onChange={(e) => set(r.k, { link: e.target.value })} />
                {issue ? (
                  // 저장을 눌러 알리는 것은 저장 줄이 한 번만 소리 내어 알린다(줄마다 알리면 12번 겹친다). 적는 중의 잘못된 주소만 바로 알린다
                  <p className={s.issue} id={`${id}-issue`} role={tried ? undefined : 'alert'}>{PROBLEM[issue]}</p>
                ) : videoId && <Found key={videoId} videoId={videoId} n={n} />}
              </li>
            );
          })}
        </ol>
        <Button ref={addRef} variant="secondary" block icon={<Icon name="plus" size={18} />} disabled={full} onClick={() => add()}>
          곡 더하기
        </Button>
        {removed && (
          <p className={s.undo} role="status">
            <span>「{removed.row.title.trim() || '제목 없는 곡'}」 줄을 지웠어요.</span>
            <button type="button" data-undo disabled={full} onClick={undo}>되돌리기</button>
          </p>
        )}
        {full && <p className={s.quiet}>한 주일에 {REJOICE_MAX_SONGS}곡까지 올릴 수 있어요.</p>}

        {others.length > 0 && (
          <Disclosure title="지난 찬양에서 가져오기" sub="전에 올린 곡을 누르면 이 주일에 더해요">
            <ul className={s.olds}>
              {others.map((x) => (
                <li key={x.videoId}>
                  <button type="button" className={s.old} disabled={full && !rows.some((r) => !r.title.trim() && !r.link.trim())}
                    onClick={() => bring(x.title, x.videoId)}>
                    <Icon name="plus" size={17} />
                    <span>{x.title}</span>
                    <small>{formatMonthDay(x.date)}</small>
                  </button>
                </li>
              ))}
            </ul>
          </Disclosure>
        )}
      </fieldset>

      <p className={s.see}>
        <a href={openHref('rejoice')}>「리조이스」 탭에서 들어 보기<Icon name="arrow" size={17} /></a>
      </p>

      <EditorBar
        dirty={dirty}
        note={songs.length === 0 && saved?.length
          ? `${formatMonthDay(date)} 주일 · 곡이 없어요. 저장하면 이 주일 찬양이 지워져요`
          : `${formatMonthDay(date)} 주일 · ${songs.length}곡`}
        validation={problem && <p className={s.barIssue} role="alert">{problem.n}번 곡: {PROBLEM[problem.problem]}</p>}
        leave={pending ? {
          onStay: () => setPending(null),
          onLeave: () => { const { go } = pending; setPending(null); go(); },
        } : null}
      >
        <Button busy={busy} disabled={!dirty} onClick={save}>저장</Button>
      </EditorBar>
    </div>
  );
}

/** 영상의 작은 그림이 실제로 왔는가. 없는 영상에는 유튜브가 120px 짜리 회색 그림을 대신 주므로 너비로 가린다. */
const THUMB_PLACEHOLDER_WIDTH = 120;

/**
 * 링크에서 영상 ID 를 알아봤을 때의 한 줄. 영상의 작은 그림을 실제로 받았을 때만 「영상을 찾았어요」라고 말한다 —
 * 링크 모양만 맞고 없는 영상일 수도 있어서다. 받지 못했으면(없는 영상·끊긴 연결) 열어서 확인해 달라고 한다.
 */
function Found({ videoId, n }: { videoId: string; n: number }) {
  const [seen, setSeen] = useState<'wait' | 'yes' | 'no'>('wait');
  return (
    <p className={s.found} data-seen={seen}>
      {seen !== 'no' && (
        <img className={s.thumb} src={thumbUrl(videoId)} alt="" width={96} height={54} decoding="async" referrerPolicy="no-referrer"
          hidden={seen === 'wait'}
          onLoad={(e) => setSeen(e.currentTarget.naturalWidth > THUMB_PLACEHOLDER_WIDTH ? 'yes' : 'no')}
          onError={() => setSeen('no')} />
      )}
      {/* 그림 옆에 두 줄: 찾았는지, 그리고 열어 보는 링크(좁은 휴대폰에서도 한 덩어리로 보이게) */}
      <span className={s.side}>
        {seen === 'yes'
          ? <span className={s.ok}><Icon name="check" size={17} />영상을 찾았어요</span>
          : <span>{seen === 'wait' ? '영상을 찾는 중이에요' : '영상을 확인하지 못했어요. 열어서 확인해 주세요.'}</span>}
        <a href={watchUrl(videoId)} target="_blank" rel="noopener noreferrer" aria-label={`${n}번 곡 유튜브에서 보기`}>
          유튜브에서 보기<Icon name="external" size={16} />
        </a>
      </span>
    </p>
  );
}
