import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { teacherHref } from '../app/router';
import { describeError } from '../app/Toast';
import { formatMonthDay } from '../lib/dates';
import { sectionAt, type ShowSlide } from '../lib/show';
import { stageRatio } from '../lib/showLink';
import { Icon } from '../ui/icons';
import type { SlideImage } from './deckImages';
import { SlideFace, slideLabel, Stage } from './Stage';
import { askFull, saveResume } from './split';
import { useShowData, useShowKeys, useStageChrome } from './useShow';
import { useShowLink } from './useShowLink';
import s from './DeskScreen.module.css';

/**
 * 발표자 화면(`#/t/presenter/{주일}`): 넘기는 사람만 보는 노트북의 창(docs/intent/presenter-screen.md).
 * 지금 장(크게) · 다음 장(작게) · 예배 순서 · 넘기는 단추와 시계. 프로젝터의 청중 화면에는 슬라이드만 나간다.
 * 예배 화면의 조작 줄에서 「발표자 화면 열기」를 누르면 뜬다. 넘기는 키는 예배 화면과 같다.
 */
export function DeskScreen({ date, thisSunday }: { date?: string; thisSunday: string }) {
  const { dateId, loaded, data, show, ready, failed, got, online, decks, loading, retry } = useShowData(date, thisSunday);
  const [at, setAt] = useState(0);
  const [dim, setDim] = useState(false);
  const [ending, setEnding] = useState(false);
  // 청중 화면을 여기서 펼치지 못했다(브라우저가 막았다): 그 창에서 직접 펼치는 법을 알려 준다
  const [stuck, setStuck] = useState(false);
  const total = show?.slides.length ?? 0;
  const here = Math.min(at, Math.max(0, total - 1));
  const go = useCallback((to: number) => {
    setDim(false);
    setAt(Math.max(0, Math.min(total - 1, to)));
  }, [total]);
  useStageChrome();

  const link = useShowLink(dateId, 'desk', {
    at, dim,
    onState: (to, hidden) => { setAt(to); setDim(hidden); },
    onNoFull: () => setStuck(true),
  });
  const { peer, stage } = link;
  useEffect(() => { if (stage.full) setStuck(false); }, [stage.full]);
  const spread = useCallback(() => { setStuck(!askFull()); }, []);

  // 창을 열자마자는 청중 화면의 첫 소식이 오기 전이다: 그 잠깐 동안 「닫혔어요」라고 알리지 않는다
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(true), 1500);
    return () => window.clearTimeout(timer);
  }, []);

  useShowKeys({
    here, total, go,
    toggleDim: useCallback(() => setDim((d) => !d), []),
    toggleFull: spread,
    onEscape: useCallback(() => setEnding(false), []),
  });

  // 넘기면 순서 목록에서 지금 순서가 보이게
  const list = useRef<HTMLOListElement>(null);
  const current = show ? sectionAt(show.sections, here) : 0;
  useEffect(() => {
    list.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [current, show]);

  const clock = useClock();
  const back = teacherHref('admin', 'worship');

  if (!show || !data) {
    return (
      <main className={s.desk} data-gate>
        <div className={s.gate}>
          {loaded.error && !loaded.loading ? (
            <>
              <p role="alert">{describeError(loaded.error, 'admin', 'read')}</p>
              <button type="button" className={s.button} onClick={() => void loaded.reload()}><Icon name="refresh" size={20} />다시 불러오기</button>
            </>
          ) : <p role="status">발표자 화면을 준비하는 중이에요</p>}
        </div>
      </main>
    );
  }

  const slide = show.slides[here];
  const next = here < total - 1 ? show.slides[here + 1] : null;
  const imageOf = (one: ShowSlide): SlideImage | null => (one.kind === 'deck' ? ready[one.deckId]?.[one.n] ?? null : null);
  const missedOf = (one: ShowSlide) => one.kind === 'deck' && failed.includes(one.deckId);
  const ratio = stageRatio(stage.w, stage.h);
  // 자리에 꽉 차게: 폭이나 높이 가운데 먼저 닿는 쪽에 맞춘다(청중 화면과 같은 비율)
  const fit: CSSProperties = { aspectRatio: ratio, width: `min(100cqw, calc(100cqh * ${ratio}))` };
  // 청중 화면 창이 없다: 지금 장이 아무에게도 나가지 않는다
  const off = !peer && settled;
  const section = show.sections[current];
  const sectionEnd = show.sections[current + 1]?.at ?? total;

  // 이 창에서 이어 하기: 청중 화면 창이 닫혔을 때, 보던 장부터 한 화면으로 넘긴다
  const carryOn = () => {
    saveResume(dateId, here);
    window.location.hash = teacherHref('show', dateId);
  };
  const end = () => {
    if (peer) link.leave();
    // 예배 화면에서 띄운 창은 닫힌다. 주소로 바로 연 창이면 준비 화면으로 간다
    window.close();
    window.setTimeout(() => { window.location.hash = back; }, 300);
  };

  return (
    <main
      className={s.desk}
      // 마우스로 누른 단추에는 초점을 남기지 않는다: 그 뒤 스페이스·리모컨이 그 단추가 아니라 다음 장으로 가게
      onClick={(e) => {
        if (e.detail > 0 && document.activeElement instanceof HTMLButtonElement) document.activeElement.blur();
      }}
    >
      <header className={s.top}>
        <div className={s.title}>
          <h1>발표자 화면</h1>
          <p>{formatMonthDay(dateId)} 주일 예배</p>
        </div>

        <div className={s.states}>
          {peer && stage.full && <p className={s.state} data-live role="status">청중 화면에 나가고 있어요</p>}
          {peer && !stage.full && (
            <div className={s.state} data-warn role="status">
              <Icon name="alert" size={18} />
              <span>
                {stuck
                  ? '여기서는 펼치지 못했어요. 청중 화면 창을 한 번 누른 뒤 F 키를 눌러 주세요.'
                  : stage.auto
                    ? '청중 화면이 전체 화면이 아니에요'
                    : '청중 화면이 전체 화면이 아니에요. 그 창을 프로젝터 쪽으로 옮긴 뒤 펼쳐 주세요.'}
              </span>
              {!stuck && <button type="button" className={s.stateAction} onClick={spread}>전체 화면으로 펼치기</button>}
            </div>
          )}
          {off && <p className={s.state} data-warn role="status"><Icon name="alert" size={18} />청중 화면 창이 닫혔어요</p>}
          {!online && <p className={s.state} data-warn role="status"><Icon name="alert" size={18} />연결이 끊겼어요</p>}
          {loading && (failed.length > 0 ? (
            <button type="button" className={s.stateAction} onClick={retry}><Icon name="refresh" size={18} />못 받은 자료 다시 받기</button>
          ) : <p className={s.state} role="status">자료 받는 중 {got} / {decks}</p>)}
        </div>

        <p className={s.clock} aria-label={`지금 시각 ${clock.half} ${clock.time}`}>
          <small aria-hidden="true">{clock.half}</small><span aria-hidden="true">{clock.time}</span>
        </p>
        <button type="button" className={s.end} aria-expanded={ending} onClick={() => setEnding((v) => !v)}>
          <Icon name="close" size={20} />끝내기
        </button>
      </header>

      <section className={s.now} aria-label="지금 장">
        <p className={s.caption}>
          {off ? <b className={s.tag}>청중 화면 없음</b> : <b className={s.tag} data-now>지금</b>}
          <SlideName slide={slide} />
        </p>
        <div className={s.frame}>
          <div className={s.screen} style={fit} data-off={off || undefined}>
            <Stage label={dim ? '화면을 가렸어요' : slideLabel(slide)} dim={dim}>
              <SlideFace slide={slide} image={imageOf(slide)} missed={missedOf(slide)} />
            </Stage>
            {dim && !off && <p className={s.veil}><Icon name="hide" size={22} />청중 화면을 가렸어요</p>}
            {off && (
              <div className={s.offNote}>
                <span>지금은 청중에게 나가지 않아요</span>
                <button type="button" className={s.stateAction} onClick={carryOn}>이 창에서 이어 하기</button>
              </div>
            )}
          </div>
        </div>
      </section>

      <div className={s.controls} role="toolbar" aria-label="넘기기">
        <button type="button" className={s.button} disabled={here === 0} onClick={() => go(here - 1)}>
          <Icon name="chevronLeft" size={22} />앞 장
        </button>
        <p className={s.where} role="status" aria-label={`${total}장 가운데 ${here + 1}번째 장`}><b>{here + 1}</b> / {total}</p>
        <button type="button" className={s.button} data-strong disabled={here >= total - 1} onClick={() => go(here + 1)}>
          다음 장<Icon name="chevronRight" size={22} />
        </button>
        <p className={s.keys} aria-hidden="true">
          <span><kbd>→</kbd><kbd>스페이스</kbd>다음</span>
          <span><kbd>←</kbd>앞</span>
          <span><kbd>B</kbd>가리기</span>
        </p>
        {/* 넘기는 단추에서 멀리: 빗나간 손이 화면을 가리지 않게 */}
        <button type="button" className={s.button} data-apart aria-pressed={dim} onClick={() => setDim((d) => !d)}>
          <Icon name="hide" size={20} />{dim ? '다시 보이기' : '화면 가리기'}
        </button>
      </div>

      <aside className={s.side}>
        <section className={s.next} aria-label="다음 장">
          <p className={s.caption}>
            <b className={s.tag}>다음</b>
            {next ? <SlideName slide={next} /> : <span>마지막 장이에요</span>}
          </p>
          {next ? (
            <button type="button" className={s.peek} style={{ aspectRatio: ratio }} onClick={() => go(here + 1)} aria-label={`다음 장으로: ${slideLabel(next)}`}>
              <Stage><SlideFace slide={next} image={imageOf(next)} missed={missedOf(next)} /></Stage>
            </button>
          ) : <div className={s.peek} style={{ aspectRatio: ratio }} data-empty>예배를 마치면 오른쪽 위 「끝내기」를 눌러 주세요</div>}
        </section>

        <nav className={s.order} aria-label="예배 순서">
          <h2>예배 순서</h2>
          <ol ref={list}>
            {show.sections.map((sec, i) => (
              <li key={`${sec.at}-${sec.label}`}>
                <button type="button" aria-current={i === current ? 'true' : undefined} data-done={i < current || undefined} onClick={() => go(sec.at)}>
                  <span className={s.step}>
                    <b>{sec.label}</b>
                    {sec.songs.length > 0 && <span>{sec.songs.join(' · ')}</span>}
                  </span>
                  <span className={s.count}>
                    {i === current ? `${here - section.at + 1} / ${sectionEnd - section.at}` : `${(show.sections[i + 1]?.at ?? total) - sec.at}장`}
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </nav>
      </aside>

      {ending && (
        <div className={s.ending} role="dialog" aria-label="예배 화면 끝내기">
          <p><b>예배 화면을 끝낼까요?</b></p>
          <p>
            {peer
              ? '청중 화면이 전체 화면에서 나오고 이 창은 닫혀요. 로그아웃은 이어서 나오는 화면에서 할 수 있어요.'
              : '이 창을 닫아요.'}
          </p>
          <div className={s.endingActions}>
            <button type="button" className={s.button} data-strong onClick={end}>끝내기</button>
            <button type="button" className={s.button} onClick={() => setEnding(false)}>계속하기</button>
          </div>
        </div>
      )}
    </main>
  );
}

/** 장의 이름: 순서 이름은 굵게, 제목이나 쪽수는 가볍게. 순서 번호는 쪽 번호와 헷갈려서 뺀다 */
function SlideName({ slide }: { slide: ShowSlide }) {
  const [head, tail] = slide.kind === 'row' ? [slide.type, slide.title]
    : slide.kind === 'deck' || slide.kind === 'creed' ? [slide.title, `${slide.n + 1} / ${slide.pages}`]
      : slide.kind === 'notice' ? ['소식', slide.title]
        : [slideLabel(slide), ''];
  return <span className={s.name}><b>{head}</b>{tail && <small>{tail}</small>}</span>;
}

/** 지금 시각(분이 바뀔 때만 다시 그린다) */
function useClock(): { half: string; time: string } {
  const read = () => {
    const now = new Date();
    const h = now.getHours();
    return `${h < 12 ? '오전' : '오후'} ${h % 12 || 12}:${String(now.getMinutes()).padStart(2, '0')}`;
  };
  const [text, setText] = useState(read);
  useEffect(() => {
    const timer = window.setInterval(() => setText(read()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const [half, time] = text.split(' ');
  return { half, time };
}
