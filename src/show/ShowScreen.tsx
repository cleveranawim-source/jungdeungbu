import { useCallback, useEffect, useMemo, useRef, useState, type ButtonHTMLAttributes } from 'react';
import { useOnline } from '../app/OfflineBar';
import { teacherHref } from '../app/router';
import { describeError } from '../app/Toast';
import { useLoader } from '../app/useLoader';
import { getSlides } from '../data/decks';
import { loadShowSource } from '../data/show';
import { formatMonthDay, isDateId } from '../lib/dates';
import { db } from '../lib/firebase';
import { buildShow, sectionAt } from '../lib/show';
import { inBarZone, movedEnough, type Point } from '../lib/showBar';
import { Icon, type IconName } from '../ui/icons';
import { useDeckImages, type SlideImage } from './deckImages';
import { OPENING_ART, ORDER_ART, SlideFace, slideLabel, Stage } from './Stage';
import s from './ShowScreen.module.css';

/**
 * 예배 화면(`#/t/show/{주일}`): 예배실 컴퓨터에서 띄워 담당자가 순서대로 넘긴다.
 * 주보의 예배 순서에 그 주일에 넣어 둔 찬양 곡과 설교 자료가 끼워져 처음부터 끝까지 한 벌이다.
 * 넘기기: → · 스페이스 · 리모컨(PageDown) / 돌아가기: ← · PageUp / F 전체 화면 / B 화면 가리기.
 * 조작 줄은 화면 아래 가장자리로 내렸을 때만 올라온다(docs/intent/show-quiet-bar.md).
 */
export function ShowScreen({ date, thisSunday, onSignOut }: {
  date?: string;
  thisSunday: string;
  /** 서버에 닿지 않은 출석이 남아 있으면 로그아웃하지 않고 'unsynced' 를 돌려준다 */
  onSignOut(): Promise<'unsynced' | void>;
}) {
  const dateId = date && isDateId(date) ? date : thisSunday;
  const loaded = useLoader(useCallback(async () => ({ date: dateId, ...(await loadShowSource(db, dateId)) }), [dateId]));
  // 주소의 주일이 바뀌면 앞 주일의 자료를 붙들고 있지 않는다
  const data = loaded.data?.date === dateId ? loaded.data : undefined;

  const show = useMemo(() => (data ? buildShow({
    date: dateId, order: data.source.order, opening: data.source.opening, motto: data.motto, sermon: data.source.sermon,
    rows: data.plan.rows, sermonDeckId: data.plan.sermonDeckId, decks: data.decks, notices: data.notices,
    members: { birthdays: data.source.birthdays, newFriends: data.source.newFriends },
  }) : null), [data, dateId]);

  // 곡과 설교 자료의 그림은 열자마자 모두 받아 둔다: 넘길 때 기다리지 않게
  const images = useDeckImages(useCallback((id: string) => getSlides(db, id), []));
  const [ready, setReady] = useState<Record<string, SlideImage[]>>({});
  const [failed, setFailed] = useState<string[]>([]);
  const [attempt, setAttempt] = useState(0);
  const deckList = useMemo(() => (data ? [...data.decks].map(([id, d]) => ({ id, pages: d.pages })) : []), [data]);
  const deckIds = useMemo(() => deckList.map((d) => d.id), [deckList]);
  // 순서 장의 그림은 미리 받아 둔다: 넘겼을 때 그림이 늦게 뜨지 않게
  useEffect(() => { for (const src of [OPENING_ART, ...Object.values(ORDER_ART)]) new Image().src = src; }, []);
  useEffect(() => {
    let alive = true;
    setFailed([]);
    void (async () => {
      for (const { id, pages } of deckList) {
        if (!alive) return; // 화면을 닫았으면 남은 자료는 받지 않는다
        try {
          // 장 번호대로 놓고, 한 장이라도 모자라면 못 받은 것으로 친다(연결이 끊겨 일부만 온 때)
          const byN: SlideImage[] = [];
          for (const one of await images.get(id)) byN[one.n] = one;
          for (let n = 0; n < pages; n++) if (!byN[n]) throw new Error('받지 못한 장이 있어요');
          if (alive) setReady((r) => (r[id] ? r : { ...r, [id]: byN }));
        } catch {
          images.forget(id);
          if (alive) setFailed((f) => [...f, id]);
        }
      }
    })();
    return () => { alive = false; };
  }, [images, deckList, attempt]);
  const got = deckIds.filter((id) => ready[id]).length;
  const online = useOnline();

  const [at, setAt] = useState(0);
  const [dim, setDim] = useState(false);
  const [panel, setPanel] = useState(false);
  // 나가기는 한 번 더 묻는다: 예배 중에 잘못 눌러 예배실 화면이 관리 화면으로 바뀌지 않게
  const [leave, setLeave] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [leaveNote, setLeaveNote] = useState('');
  const [full, setFull] = useState(false);
  const total = show?.slides.length ?? 0;
  const here = Math.min(at, Math.max(0, total - 1));
  const go = useCallback((to: number) => {
    setDim(false);
    setAt(Math.max(0, Math.min(total - 1, to)));
  }, [total]);
  useEffect(() => { setAt(0); }, [dateId]);

  // 예배실 화면 위에는 앱의 알림 띠(오프라인)를 띄우지 않는다: 조작 줄이 대신 알린다
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.stage = 'on';
    return () => { delete root.dataset.stage; };
  }, []);

  const toggleFull = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    else void document.documentElement.requestFullscreen?.().catch(() => {});
  }, []);
  useEffect(() => {
    const onChange = () => setFull(document.fullscreenElement !== null);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      // 단추에 초점이 있을 때 스페이스·엔터는 그 단추의 것
      const onControl = e.target instanceof HTMLElement && e.target.closest('button, a') !== null;
      switch (e.key) {
        case 'ArrowRight': case 'ArrowDown': case 'PageDown': go(here + 1); break;
        case ' ': case 'Enter': if (onControl) return; go(here + 1); break;
        case 'ArrowLeft': case 'ArrowUp': case 'PageUp': case 'Backspace': go(here - 1); break;
        case 'Home': go(0); break;
        case 'End': go(total - 1); break;
        case 'f': case 'F': case 'ㄹ': toggleFull(); break;
        case 'b': case 'B': case 'ㅠ': case '.': setDim((d) => !d); break;
        case 'Escape':
          setPanel(false);
          setLeave(false);
          // 키보드로 조작 줄에 들어가 있었으면 나온다: 초점이 남아 조작 줄이 계속 떠 있지 않게
          if (document.activeElement instanceof HTMLElement && document.activeElement.closest('[role="toolbar"]')) document.activeElement.blur();
          return;
        default: return;
      }
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go, here, total, toggleFull]);

  // 손을 떼고 있으면 화살표도 조작 줄도 숨긴다(순서 목록이나 나가기 창이 열려 있으면 그대로 둔다).
  // 화살표는 손을 움직이면 보이지만, 조작 줄은 화면 아래 가장자리로 내렸을 때만 올라온다:
  // 화면을 눌러 넘길 때마다 가사 위로 올라오지 않게.
  const [stirred, stir] = useLinger();
  const [barOn, showBar] = useLinger();
  // 손을 떼었을 때 마우스가 놓여 있던 자리: 누르면서 생기는 떨림으로는 깨우지 않는다
  const rest = useRef<Point | null>(null);
  // 손가락으로 아래 가장자리를 눌러 조작 줄을 불렀으면 그 누름으로는 넘기지 않는다
  const summoned = useRef(false);

  // 예배 중에 화면이 꺼지지 않게(되는 기기에서만)
  useEffect(() => {
    let lock: { release(): Promise<void> } | null = null;
    let gone = false;
    const nav = navigator as Navigator & { wakeLock?: { request(type: 'screen'): Promise<{ release(): Promise<void> }> } };
    const ask = () => {
      if (document.visibilityState !== 'visible') return;
      nav.wakeLock?.request('screen').then((l) => {
        // 화면을 닫은 뒤에 받은 것은 바로 놓는다
        if (gone) void l.release().catch(() => {});
        else lock = l;
      }, () => {});
    };
    ask();
    document.addEventListener('visibilitychange', ask);
    return () => { gone = true; document.removeEventListener('visibilitychange', ask); void lock?.release().catch(() => {}); };
  }, []);

  // 화면을 넘기면 목록에서 지금 순서가 보이게
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    if (panel) list.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'center' });
  }, [panel]);

  const back = teacherHref('admin', 'worship');
  if (!show || !data) {
    return (
      <main className={s.screen}>
        <div className={s.gate}>
          {loaded.error && !loaded.loading ? (
            <>
              <p role="alert">{describeError(loaded.error, 'admin', 'read')}</p>
              <button type="button" className={s.pill} onClick={() => void loaded.reload()}><Icon name="refresh" size={20} />다시 불러오기</button>
            </>
          ) : <p role="status">예배 화면을 준비하는 중이에요</p>}
          <a className={s.pill} href={back}><Icon name="back" size={20} />준비 화면으로</a>
        </div>
      </main>
    );
  }

  const slide = show.slides[here];
  const image = slide.kind === 'deck' ? ready[slide.deckId]?.[slide.n] ?? null : null;
  const missed = slide.kind === 'deck' && failed.includes(slide.deckId);
  const current = sectionAt(show.sections, here);
  const barShown = barOn || panel || leave;
  const still = !stirred && !barShown;
  const loading = deckIds.length > 0 && got < deckIds.length;

  return (
    <main
      className={s.screen}
      data-still={still || undefined}
      onPointerMove={(e) => {
        if (e.pointerType === 'touch') return;
        const to = { x: e.clientX, y: e.clientY };
        if (still) {
          // 열고 나서 처음 닿은 자리는 놓여 있던 자리로만 적어 둔다: 한 번도 움직이지 않은 마우스를 눌러 넘길 때도 조용하게
          if (rest.current === null) { rest.current = to; return; }
          if (!movedEnough(rest.current, to)) return;
        }
        rest.current = to;
        // 조작 줄 위에서 이름을 읽고 고르는 동안에는 손 밑에서 사라지지 않게 오래 남긴다
        const onBar = e.target instanceof Element && e.target.closest('[role="toolbar"]') !== null;
        stir(onBar ? LINGER_ON_BAR : LINGER);
        if (onBar || inBarZone(to.y, window.innerHeight)) showBar(onBar ? LINGER_ON_BAR : LINGER);
      }}
      onPointerDown={(e) => {
        summoned.current = false;
        if (e.pointerType === 'mouse' || barShown || !inBarZone(e.clientY, window.innerHeight)) return;
        summoned.current = true;
        showBar(LINGER_ON_BAR);
      }}
    >
      <h1 className="sr-only">{formatMonthDay(dateId)} 주일 예배 화면</h1>
      <div
        className={s.stage}
        onClick={(e) => {
          if (summoned.current) { summoned.current = false; return; }
          const box = e.currentTarget.getBoundingClientRect();
          go(here + (e.clientX - box.left < box.width * 0.28 ? -1 : 1));
        }}
      >
        <Stage label={dim ? '화면을 가렸어요' : slideLabel(slide)} dim={dim}>
          <SlideFace slide={slide} image={image} missed={missed} />
        </Stage>
      </div>
      <p className="sr-only" role="status">{dim ? '화면을 가렸어요' : `${here + 1}번째 장, ${slideLabel(slide)}`}</p>

      {panel && (
        <nav className={s.panel} aria-label="예배 순서">
          <ol ref={list}>
            {show.sections.map((sec, i) => (
              <li key={`${sec.at}-${sec.label}`}>
                <button type="button" aria-current={i === current ? 'true' : undefined}
                  onClick={() => { go(sec.at); setPanel(false); }}>
                  <b>{sec.label}</b>
                  {sec.songs.length > 0 && <span>{sec.songs.join(' · ')}</span>}
                </button>
              </li>
            ))}
          </ol>
        </nav>
      )}

      {leave && (
        <div className={s.leave} role="dialog" aria-label="예배 화면 끝내기">
          <p><b>예배 화면을 끝낼까요?</b></p>
          <p>예배가 끝났으면 로그아웃해 주세요. 이 컴퓨터에 담당자 로그인과 받아 둔 악보가 남지 않아요.</p>
          {leaveNote && <p role="alert">{leaveNote}</p>}
          <div className={s.leaveActions}>
            <button type="button" className={s.pill} data-strong disabled={leaving} onClick={async () => {
              setLeaving(true);
              setLeaveNote('');
              try {
                // 로그아웃되면 화면이 새로 불린다
                if ((await onSignOut()) === 'unsynced') {
                  setLeaveNote('아직 저장되지 않은 출석이 있어 로그아웃하지 못했어요. 준비 화면으로 가서 연결을 확인해 주세요.');
                  setLeaving(false);
                }
              } catch (e) {
                setLeaveNote(describeError(e));
                setLeaving(false);
              }
            }}>
              <Icon name="logout" size={20} />로그아웃하고 끝내기
            </button>
            <a className={s.pill} href={back}><Icon name="back" size={20} />준비 화면으로</a>
            <button type="button" className={s.pill} onClick={() => setLeave(false)}>계속 보기</button>
          </div>
        </div>
      )}

      {(!online || loading) && (
        <div className={s.notes}>
          {!online && <span className={s.note} data-alert role="status">연결이 끊겼어요</span>}
          {loading && (failed.length > 0 ? (
            <button type="button" className={s.note} onClick={() => setAttempt((n) => n + 1)}>
              <Icon name="refresh" size={18} />못 받은 자료 다시 받기
            </button>
          ) : <span className={s.note} role="status">자료 받는 중 {got} / {deckIds.length}</span>)}
        </div>
      )}

      <span className={s.grip} data-on={(stirred && !barShown) || undefined} aria-hidden="true" />
      <div className={s.bar} role="toolbar" aria-label="예배 화면 조작" data-on={barShown || undefined}
        onFocus={() => showBar()}
        // 마우스나 손가락으로 누른 단추에는 초점을 남기지 않는다: 초점이 남으면 그 뒤 키보드·리모컨으로 넘길 때
        // 조작 줄이 다시 떠서 남고, 스페이스가 다음 장이 아니라 그 단추를 누른다. 키보드로 누른 것(detail 0)은 그대로 둔다
        onClick={(e) => {
          if (e.detail > 0 && document.activeElement instanceof HTMLElement && e.currentTarget.contains(document.activeElement)) document.activeElement.blur();
        }}
      >
        <Tool icon="list" label="순서" aria-expanded={panel} onClick={() => { setLeave(false); setPanel((p) => !p); }} />
        <span className={s.rule} aria-hidden="true" />
        <button type="button" className={s.turn} disabled={here === 0} onClick={() => go(here - 1)}>
          <Icon name="chevronLeft" size={24} label="앞 장" />
        </button>
        <span className={s.where}><b>{here + 1}</b> / {total}</span>
        <button type="button" className={s.turn} disabled={here >= total - 1} onClick={() => go(here + 1)}>
          <Icon name="chevronRight" size={24} label="다음 장" />
        </button>
        <span className={s.rule} aria-hidden="true" />
        <Tool icon="hide" label={dim ? '다시 보이기' : '화면 가리기'} aria-pressed={dim} onClick={() => setDim((d) => !d)} />
        <Tool icon={full ? 'shrink' : 'expand'} label={full ? '전체 화면 끝' : '전체 화면'} onClick={toggleFull} />
        <Tool icon="close" label="나가기" aria-expanded={leave} onClick={() => { setPanel(false); setLeave((l) => !l); }} />
      </div>
    </main>
  );
}

/** 손을 뗀 뒤 화살표와 조작 줄이 남아 있는 시간 */
const LINGER = 2600;
/** 마우스가 조작 줄 위에 있을 때, 손가락으로 불렀을 때(이름표 없이 아이콘을 보고 골라야 한다) */
const LINGER_ON_BAR = 10000;

/** 깨우면 켜졌다가, 다시 깨우지 않으면 `ms` 뒤에 꺼진다. 처음에는 켜져 있다 */
function useLinger(): [boolean, (ms?: number) => void] {
  const [on, setOn] = useState(true);
  const timer = useRef(0);
  const wake = useCallback((ms = LINGER) => {
    setOn(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setOn(false), ms);
  }, []);
  useEffect(() => { wake(); return () => window.clearTimeout(timer.current); }, [wake]);
  return [on, wake];
}

/** 조작 줄의 단추: 아이콘만 두고, 이름은 마우스를 올리거나 키보드로 닿았을 때 위에 뜬다 */
function Tool({ icon, label, ...rest }: { icon: IconName; label: string } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <span className={s.slot}>
      <button type="button" className={s.tool} aria-label={label} {...rest}><Icon name={icon} size={20} /></button>
      <span className={s.tip} role="tooltip">{label}</span>
    </span>
  );
}
