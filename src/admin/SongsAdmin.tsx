import { useCallback, useMemo, useState } from 'react';
import { describeError, useToast } from '../app/Toast';
import { useLoader } from '../app/useLoader';
import { deleteDeck, getSlides, listDecks, renameDeck } from '../data/decks';
import { byTitle, matchesTitle, TITLE_MAX } from '../lib/deckFiles';
import { db } from '../lib/firebase';
import { DeckFace, Stage } from '../show/Stage';
import { useDeckImages, useDeckSlides, type DeckImages } from '../show/deckImages';
import type { Deck, WithId } from '../types';
import { Button } from '../ui/Button';
import { ConfirmAction } from '../ui/ConfirmAction';
import { EmptyState } from '../ui/EmptyState';
import { Field } from '../ui/Field';
import { List, ListRow } from '../ui/List';
import { LoadError } from '../ui/LoadError';
import { Loading } from '../ui/Loading';
import { FilePick, lookLabel, UploadJobs, useDeckUpload } from './deckUpload';
import s from './worship.module.css';

/**
 * 관리 → 곡 보관함. 찬양 곡을 한 번 올려 두면 주일마다 「예배 화면」에서 골라 넣기만 한다.
 * 악보는 로그인한 담당자와 예배실 화면에서만 열린다(학생이 보는 주보에는 곡 제목만).
 */
export function SongsAdmin({ myUid }: { myUid: string }) {
  const songs = useLoader(useCallback(() => listDecks(db, 'song'), []));
  const upload = useDeckUpload({ kind: 'song', myUid, onUploaded: () => songs.reload() });
  const images = useDeckImages(useCallback((id: string) => getSlides(db, id), []));
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<string | null>(null);

  const all = useMemo(() => [...(songs.data ?? [])].sort(byTitle), [songs.data]);
  const shown = useMemo(() => all.filter((d) => matchesTitle(d.title, query)), [all, query]);

  return (
    <div className={s.page}>
      <section className={s.drop} aria-labelledby="songs-upload">
        <div className={s.dropText}>
          <h2 id="songs-upload">곡 올리기</h2>
          <p>악보 그림이나 PDF를 올리면 예배 화면이 만들어져요. 파일 이름이 곡 제목이 되고, 여러 곡을 한꺼번에 골라도 돼요.</p>
        </div>
        <FilePick label="파일 고르기" multiple busy={upload.busy} onFiles={(files) => void upload.start(files)} />
        <ul className={s.kinds}>
          <li><b>악보 한 장</b><span>줄마다 잘라 「가락 두 줄 + 큰 가사」 화면으로 새로 만들어요</span></li>
          <li><b>받은 PPT</b><span>파워포인트에서 「PDF로 저장」한 파일을 올려요</span></li>
        </ul>
        <UploadJobs jobs={upload.jobs} />
      </section>

      <section className={s.library} aria-labelledby="songs-list">
        <header className={s.libraryHead}>
          <h2 id="songs-list">보관한 곡 <span className={s.num}>{all.length}</span></h2>
          {(all.length > 5 || query !== '') && (
            <Field label="곡 찾기" type="search" value={query} placeholder="제목으로 찾기" autoComplete="off"
              onChange={(e) => setQuery(e.target.value)} />
          )}
        </header>
        {songs.data === undefined ? (
          songs.error ? <LoadError error={songs.error} onRetry={() => void songs.reload()} /> : <Loading />
        ) : all.length === 0 ? (
          <EmptyState icon="music" title="아직 올린 곡이 없어요">
            이번 주일에 부를 곡부터 올려 보세요. 한 번 올린 곡은 다시 올리지 않아도 돼요.
          </EmptyState>
        ) : shown.length === 0 ? (
          <p className={s.none}>「{query.trim()}」 제목의 곡이 없어요.</p>
        ) : (
          <List label="보관한 곡">
            {shown.map((d) => (
              <ListRow key={d.id} title={d.title} open={open === d.id} onToggle={() => setOpen(open === d.id ? null : d.id)}
                meta={d.ready ? `${d.pages}장 · ${lookLabel(d.made ?? 'pages', d.look)}` : '올리다 멈춘 곡이에요. 지우고 다시 올려 주세요'}>
                <SongPanel deck={d} images={images} onChanged={() => songs.reload()} onGone={() => { setOpen(null); return songs.reload(); }} />
              </ListRow>
            ))}
          </List>
        )}
      </section>
    </div>
  );
}

function SongPanel({ deck, images, onChanged, onGone }: {
  deck: WithId<Deck>;
  images: DeckImages;
  onChanged(): Promise<void>;
  onGone(): Promise<void>;
}) {
  const { show } = useToast();
  const [attempt, setAttempt] = useState(0);
  const slides = useDeckSlides(images, deck.ready ? deck.id : null, attempt);
  const [title, setTitle] = useState(deck.title);
  const [busy, setBusy] = useState(false);
  const clean = title.trim();

  async function rename() {
    setBusy(true);
    try {
      await renameDeck(db, deck.id, clean);
      await onChanged();
      show('곡 제목을 고쳤어요');
    } catch (e) {
      show(describeError(e), 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={s.panel}>
      {deck.ready && (
        slides.status === 'error' ? <LoadError error={slides.error} onRetry={() => setAttempt((n) => n + 1)} />
          : slides.status === 'loading' ? <Loading>화면을 받는 중이에요</Loading>
            : (
              <ol className={s.thumbs} aria-label={`${deck.title} 화면 ${slides.slides.length}장`}>
                {slides.slides.map((image, n) => (
                  <li key={image.url}>
                    <Stage label={`${n + 1}번째 장`}>
                      <DeckFace image={image} made={deck.made ?? 'pages'} box={deck.box ?? null} title={deck.title} n={n} pages={slides.slides.length} />
                    </Stage>
                  </li>
                ))}
              </ol>
            )
      )}
      <form className={s.rename} onSubmit={(e) => { e.preventDefault(); if (clean && clean !== deck.title) void rename(); }}>
        <Field label="곡 제목" value={title} maxLength={TITLE_MAX} autoComplete="off" onChange={(e) => setTitle(e.target.value)} />
        <Button type="submit" variant="secondary" busy={busy} disabled={!clean || clean === deck.title}>제목 고치기</Button>
      </form>
      <ConfirmAction
        label="이 곡 지우기"
        icon="trash"
        quiet
        confirmLabel="지우기"
        message={`「${deck.title}」을(를) 보관함에서 지워요. 이 곡을 넣어 둔 주일의 예배 화면에서도 빠지고, 되돌릴 수 없어요.`}
        onConfirm={async () => {
          await deleteDeck(db, deck.id);
          show('곡을 지웠어요');
          await onGone();
        }}
      />
    </div>
  );
}
