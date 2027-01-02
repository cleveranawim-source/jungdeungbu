import { useRef, useState } from 'react';
import type { RejoiceSong } from '../lib/rejoice';
import { embedUrl, ENDED, PAUSED, PLAYING, watchUrl } from '../lib/youtube';
import { Action } from '../sheet/parts';
import { Icon } from '../ui/icons';
import { useYouTube } from './useYouTube';
import s from './Rejoice.module.css';

/**
 * 한 주일의 찬양: 영상 한 칸과 그 아래 곡 목록. 곡을 누르면 이 자리에서 재생되고, 끝나면 다음 곡으로 넘어간다.
 * 재생 틀은 하나를 계속 쓴다(곡마다 새로 만들면 휴대폰이 이어 틀기를 막는다).
 * 이 자리에서 틀 수 없는 영상(올린 분이 막아 둔 영상)은 그렇다고 알리고 「유튜브에서 열기」를 내민다.
 */
export function Playlist({ songs }: { songs: readonly RejoiceSong[] }) {
  const origin = location.origin;
  const frame = useRef<HTMLIFrameElement>(null);
  // 재생기가 답하지 않을 때만 틀을 새로 만든다(key 를 바꾼다 — 주소만 바꾸면 뒤로 가기가 영상 안에서 돈다)
  const [shot, setShot] = useState(() => ({ key: 0, src: embedUrl(songs[0].videoId, origin) }));
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [blocked, setBlocked] = useState<ReadonlySet<number>>(() => new Set());
  /** 저절로 이어지다 틀 수 없어 건너뛴 곡(화면 읽기에 알린다 — 눈에는 그 곡 줄의 작은 글로 보인다) */
  const [skipped, setSkipped] = useState<number | null>(null);
  const at = useRef(0);
  /** 지금 곡이 앞 곡이 끝나서 저절로 이어진 것인가(그렇다면 틀 수 없을 때 다음 곡으로 넘어간다) */
  const carried = useRef(false);

  /** 지금 곡을 튼 때와, 그 곡이 실제로 소리를 냈는지(앞 곡의 「끝남」이 한 번 더 와도 곡을 건너뛰지 않게) */
  const begun = useRef(0);
  const heard = useRef(false);

  const player = useYouTube(frame, shot.key, (e) => {
    // 상태를 고치는 함수는 나중에 돌기 때문에, 어느 곡의 일인지는 지금 적어 둔다
    const i = at.current;
    if (e.kind === 'error') {
      setPlaying(false);
      setBlocked((prev) => new Set(prev).add(i));
      if (carried.current && i + 1 < songs.length) { setSkipped(i); next(); }
    } else if (e.kind === 'state') {
      if (e.state === PLAYING) {
        heard.current = true;
        setPlaying(true);
        // 다시 눌러 틀어졌으면 「틀 수 없어요」를 거둔다
        setBlocked((prev) => { if (!prev.has(i)) return prev; const n = new Set(prev); n.delete(i); return n; });
      } else if (e.state === PAUSED) setPlaying(false);
      else if (e.state === ENDED) {
        if (!heard.current && Date.now() - begun.current < 1500) return;
        heard.current = false;
        setPlaying(false);
        next();
      }
    }
  });

  function start(i: number, byHand: boolean) {
    at.current = i;
    carried.current = !byHand;
    begun.current = Date.now();
    heard.current = false;
    setIndex(i);
    if (byHand) setSkipped(null);
    // 소리가 실제로 나기 전에는 「지금 듣는 곡」이라고 하지 않는다(재생기가 틀었다고 알려 오면 바뀐다)
    setPlaying(false);
    if (!player.send('loadVideoById', [songs[i].videoId])) {
      setShot((prev) => ({ key: prev.key + 1, src: embedUrl(songs[i].videoId, origin, true) }));
    }
  }

  function next() {
    if (at.current + 1 < songs.length) start(at.current + 1, false);
  }

  function choose(i: number) {
    // 듣던 곡을 다시 누르면 멈추고, 멈춘 곡을 누르면 이어 듣는다
    if (i === index && !blocked.has(i) && player.send(playing ? 'pauseVideo' : 'playVideo')) return;
    start(i, true);
  }

  const song = songs[index];
  const stuck = blocked.has(index);
  return (
    <div className={s.set}>
      <div className={s.screen} data-ready={player.ready || undefined}>
        <iframe
          key={shot.key}
          ref={frame}
          src={shot.src}
          title={`찬양 영상: ${song.title}`}
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
          // 우리 사이트는 어디서 왔는지 알리지 않게 해 두었는데(firebase.json), 유튜브 재생기는 그것을 알아야 틀어 준다(오류 153).
          // 이 틀에만 사이트 주소(경로는 빼고)를 알린다.
          referrerPolicy="strict-origin-when-cross-origin"
        />
      </div>

      <div className={s.now} aria-live="polite">
        <p className={s.kicker}>
          <span className={s.bars} data-on={playing || undefined} aria-hidden="true"><i /><i /><i /></span>
          {playing ? '지금 듣는 곡' : '들을 곡'}
          <span className={s.count}>{index + 1} / {songs.length}</span>
        </p>
        <p className={s.title}><span>{song.title}</span></p>
      </div>

      {stuck && (
        <div className={s.stuck} role="status">
          <p><Icon name="info" size={20} /><span>이 영상은 여기서 틀 수 없어요. 유튜브에서 열면 들을 수 있어요.</span></p>
          <Action href={watchUrl(song.videoId)} icon="play" external>유튜브에서 열기</Action>
        </div>
      )}

      <p className="sr-only" role="status">
        {skipped !== null && `${skipped + 1}번 곡 「${songs[skipped].title}」: 여기서 틀 수 없어 다음 곡으로 넘어갔어요.`}
      </p>

      <ol className={s.songs} aria-label="곡 목록">
        {songs.map((x, i) => {
          const current = i === index;
          const on = current && playing;
          return (
            <li key={`${i}-${x.videoId}`} data-row>
              <button type="button" className={s.song} aria-current={current || undefined}
                aria-label={`${i + 1}번 ${x.title} ${on ? '멈추기' : '듣기'}${blocked.has(i) ? ' (유튜브에서 열어야 들을 수 있어요)' : ''}`}
                onClick={() => choose(i)}>
                <b aria-hidden="true">{i + 1}</b>
                <span className={s.name}>
                  <strong>{x.title}</strong>
                  {blocked.has(i) && <small>유튜브에서 열어야 들을 수 있어요</small>}
                </span>
                <Icon name={on ? 'pause' : 'play'} size={19} />
              </button>
            </li>
          );
        })}
      </ol>

      <p className={s.hint}>한 곡이 끝나면 다음 곡으로 넘어가요. 화면을 끄면 소리도 멈춰요.</p>
      {!stuck && (
        <p className={s.out}>
          <a href={watchUrl(song.videoId)} target="_blank" rel="noopener noreferrer">
            이 곡을 유튜브에서 열기<Icon name="external" size={17} />
          </a>
        </p>
      )}
    </div>
  );
}
