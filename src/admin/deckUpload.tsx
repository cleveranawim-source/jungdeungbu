import { useCallback, useRef, useState } from 'react';
import { describeError, useToast } from '../app/Toast';
import { ConvertError, convertFile } from '../convert/convert';
import { createDeck } from '../data/decks';
import { titleFromFileName } from '../lib/deckFiles';
import { db } from '../lib/firebase';
import type { DeckKind, DeckMade, SlideMode } from '../types';
import { Button } from '../ui/Button';
import { Icon } from '../ui/icons';
import s from './worship.module.css';

export interface UploadJob {
  key: string;
  title: string;
  /** wait = 차례를 기다림 / make = 화면을 만드는 중 / send = 올리는 중 */
  phase: 'wait' | 'make' | 'send' | 'done' | 'error';
  done: number;
  total: number;
  message?: string;
  result?: { deckId: string; pages: number; made: DeckMade; look: SlideMode | 'mixed'; soft: boolean; skipped: number };
}

/** 올린 뒤의 일(순서에 넣기 등)이 안 됐을 때, 올린 사람에게 그대로 보여 줄 말 */
export class UploadError extends Error {}

/** 곡이 어떤 모습으로 만들어졌는지 한마디로 */
export function lookLabel(made: DeckMade, look: SlideMode | 'mixed'): string {
  if (made === 'sheet') return '악보에서 새로 만든 화면';
  return look === 'ink' ? '우리 배경으로 바꾼 화면' : look === 'mixed' ? '일부만 우리 배경으로 바꾼 화면' : '올린 모습 그대로';
}

let jobSeq = 0;

/**
 * 파일을 하나씩 화면으로 바꿔 올린다(한꺼번에 하면 느린 컴퓨터가 멈춘다).
 * 하나가 실패해도 나머지는 계속한다. 올린 것마다 onUploaded 를 부른다 — 거기서 던지면 그 파일은 못 올린 것으로 보인다.
 */
export function useDeckUpload({ kind, myUid, date = null, onUploaded }: {
  kind: DeckKind;
  myUid: string;
  /** 설교 자료의 주일 */
  date?: string | null;
  onUploaded?(deckId: string, title: string): void | Promise<void>;
}) {
  const { show } = useToast();
  const [jobs, setJobs] = useState<UploadJob[]>([]);
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const after = useRef(onUploaded);
  after.current = onUploaded;

  const start = useCallback(async (files: File[]) => {
    if (running.current || files.length === 0) return;
    running.current = true;
    setBusy(true);
    const queue = files.map((file) => ({
      file,
      job: { key: `u${++jobSeq}`, title: titleFromFileName(file.name) || (kind === 'sermon' ? '설교 자료' : '제목 없는 곡'), phase: 'wait', done: 0, total: 0 } as UploadJob,
    }));
    setJobs(queue.map((q) => q.job));
    const patch = (key: string, change: Partial<UploadJob>) => setJobs((all) => all.map((j) => (j.key === key ? { ...j, ...change } : j)));
    let ok = 0;
    for (const { file, job } of queue) {
      try {
        patch(job.key, { phase: 'make' });
        const made = await convertFile(file, kind, (done, total) => patch(job.key, { done, total }));
        patch(job.key, { phase: 'send', done: 0, total: made.slides.length });
        const deckId = await createDeck(db, myUid, { kind, title: job.title, date, made: made.made, box: made.box }, made.slides,
          (done, total) => patch(job.key, { done, total }));
        await after.current?.(deckId, job.title);
        const inked = made.slides.filter((x) => x.mode === 'ink').length;
        patch(job.key, {
          phase: 'done',
          result: {
            deckId, pages: made.slides.length, made: made.made, look: inked === made.slides.length ? 'ink' : inked === 0 ? 'plain' : 'mixed',
            soft: made.soft === true, skipped: made.skipped ?? 0,
          },
        });
        ok++;
      } catch (e) {
        patch(job.key, { phase: 'error', message: e instanceof ConvertError || e instanceof UploadError ? e.message : describeError(e) });
      }
    }
    running.current = false;
    setBusy(false);
    if (ok > 0) show(ok === queue.length ? (ok === 1 ? '올렸어요' : `${ok}개를 모두 올렸어요`) : `${queue.length}개 가운데 ${ok}개를 올렸어요`);
    else show('올리지 못했어요. 아래 안내를 확인해 주세요', 'error');
  }, [kind, myUid, date, show]);

  return { jobs, busy, start, clear: useCallback(() => setJobs([]), []) };
}

const ACCEPT = '.pdf,.png,.jpg,.jpeg,.webp,.ppt,.pptx,application/pdf,image/png,image/jpeg,image/webp';

/** 파일 고르기 단추. 파워포인트 파일을 골라도 받아서, 어떻게 하면 되는지 알려 준다. */
export function FilePick({ label, multiple, busy, variant = 'primary', onFiles }: {
  label: string;
  multiple?: boolean;
  busy: boolean;
  variant?: 'primary' | 'secondary';
  onFiles(files: File[]): void;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <input ref={input} type="file" hidden accept={ACCEPT} multiple={multiple} tabIndex={-1} aria-hidden="true" data-file-pick
        onChange={(e) => { const files = [...(e.target.files ?? [])]; e.target.value = ''; onFiles(files); }} />
      <Button variant={variant} busy={busy} icon={<Icon name="upload" size={20} />} onClick={() => input.current?.click()}>{label}</Button>
    </>
  );
}

const SOFT_NOTE = '그림이 작아 글자가 흐릴 수 있어요. 더 큰 그림이 있으면 지우고 다시 올려 주세요';

/** 다 올린 뒤에도 올린 사람이 알아야 할 것 */
function notesOf(j: UploadJob): string[] {
  if (j.phase !== 'done' || !j.result) return [];
  return [
    ...(j.result.skipped > 0 ? [`악보가 아닌 ${j.result.skipped}쪽은 빠졌어요. 「보관한 곡」에서 화면을 확인해 주세요`] : []),
    ...(j.result.soft ? [SOFT_NOTE] : []),
  ];
}

/**
 * 올리는 파일마다 한 줄: 지금 무엇을 하는지, 끝나면 어떻게 만들어졌는지.
 * 모두 끝나면 잘 올라간 것은 한 줄로 줄이고(바로 아래 목록에 이미 보인다), 못 올린 것과 알릴 것만 남긴다.
 */
export function UploadJobs({ jobs, unit = '곡' }: { jobs: UploadJob[]; unit?: string }) {
  if (jobs.length === 0) return null;
  const running = jobs.some((j) => j.phase === 'wait' || j.phase === 'make' || j.phase === 'send');
  const ok = jobs.filter((j) => j.phase === 'done');
  const quietOk = !running && ok.length > 1;
  // 못 올린 것을 맨 위에
  const shown = running ? jobs : [...jobs.filter((j) => j.phase === 'error'), ...ok.filter((j) => !quietOk || notesOf(j).length > 0)];
  return (
    <ul className={s.jobs} aria-label="올리는 파일">
      {shown.map((j) => {
        const part = j.total > 0 ? ` ${j.done} / ${j.total}` : '';
        const notes = notesOf(j);
        const soft = notes.length > 0;
        return (
          <li key={j.key} data-phase={j.phase} data-soft={soft || undefined}>
            <span className={s.jobMark}>
              <Icon name={soft ? 'info' : j.phase === 'done' ? 'check' : j.phase === 'error' ? 'alert' : j.phase === 'wait' ? 'clock' : 'upload'} size={18} />
            </span>
            <span className={s.jobText}>
              <b>{j.title}</b>
              <span role={j.phase === 'error' ? 'alert' : 'status'}>
                {j.phase === 'wait' && '차례를 기다려요'}
                {j.phase === 'make' && `화면을 만드는 중이에요${part}`}
                {j.phase === 'send' && `올리는 중이에요${part}`}
                {j.phase === 'done' && j.result && `${j.result.pages}장 · ${lookLabel(j.result.made, j.result.look)}`}
                {j.phase === 'error' && j.message}
              </span>
              {notes.map((note) => <span key={note}>{note}</span>)}
            </span>
            {(j.phase === 'make' || j.phase === 'send') && j.total > 0 && (
              <progress className={s.jobBar} max={j.total} value={j.done} aria-hidden="true" />
            )}
          </li>
        );
      })}
      {quietOk && (
        <li data-phase="done">
          <span className={s.jobMark}><Icon name="check" size={18} /></span>
          <span className={s.jobText}><b role="status">{ok.length}{unit}을 올렸어요</b></span>
        </li>
      )}
    </ul>
  );
}
