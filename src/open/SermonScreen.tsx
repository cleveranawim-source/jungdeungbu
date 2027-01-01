import { useCallback, useRef } from 'react';
import { openHref } from '../app/router';
import { useLoader } from '../app/useLoader';
import { getSermon, listSermons } from '../data/content';
import { formatMonthDay } from '../lib/dates';
import { db } from '../lib/firebase';
import { Action, LinkRows } from '../sheet/parts';
import { EmptyState } from '../ui/EmptyState';
import { LoadError } from '../ui/LoadError';
import { Loading } from '../ui/Loading';
import { useReveal } from '../ui/motion';
import type { Sermon } from '../types';
import p from '../sheet/Sheet.module.css';
import s from './SermonScreen.module.css';

/**
 * 말씀: 날짜가 있으면 그 주의 말씀(제목·본문·요약·내용·나눔 질문), 없으면 지난 말씀 목록.
 * 탭은 없고 「오늘 말씀 읽기」와 안내의 「지난 말씀 다시 읽기」에서 들어온다.
 */
export function SermonScreen({ date, sundayId }: { date?: string; sundayId: string }) {
  return date ? <SermonDetail date={date} /> : <SermonList sundayId={sundayId} />;
}

function SermonList({ sundayId }: { sundayId: string }) {
  const { data, error, reload } = useLoader(useCallback(() => listSermons(db), []));
  const root = useRef<HTMLDivElement>(null);
  useReveal(root, [data]);
  // 미리 써 둔 다음 주 설교는 그 주가 되면 보인다
  const sermons = (data ?? []).filter((x) => x.date <= sundayId);
  return (
    <div className={p.page} ref={root}>
      {data === undefined ? (
        error ? <LoadError error={error} onRetry={reload} audience="visitor" /> : <Loading />
      ) : sermons.length === 0 ? (
        <EmptyState icon="sermon" title="아직 올라온 말씀이 없어요">
          설교 요약이 올라오면 여기서 다시 읽을 수 있어요.
        </EmptyState>
      ) : (
        <section>
          <LinkRows label="지난 말씀" rows={sermons.map((x) => ({
            href: openHref('sermon', x.date),
            icon: 'sermon' as const,
            title: x.title,
            meta: [`${formatMonthDay(x.date)}${x.date === sundayId ? ' · 이번 주' : ''}`, x.scripture].filter(Boolean).join(' · '),
            note: x.summary || undefined,
          }))} />
        </section>
      )}
    </div>
  );
}

/** 빈 줄로 문단을 나누고, 문단 안 줄바꿈은 그대로 둔다. */
const paragraphs = (text: string) => text.split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean);

function SermonDetail({ date }: { date: string }) {
  const { data, error, reload } = useLoader(useCallback(() => getSermon(db, date), [date]));
  const loaded = data === undefined || (data !== null && data.date !== date) ? undefined : data;
  const root = useRef<HTMLDivElement>(null);
  useReveal(root, [loaded]);
  if (loaded === undefined) {
    return <div className={p.page}>{error ? <LoadError error={error} onRetry={reload} audience="visitor" /> : <Loading />}</div>;
  }
  if (loaded === null) {
    return (
      <div className={p.page}>
        <EmptyState icon="sermon" title={`${formatMonthDay(date)} 말씀이 없어요`}>
          목록에서 다른 말씀을 골라 보세요.
        </EmptyState>
        <section><Action href={openHref('sermon')} icon="list" quiet>지난 말씀 목록</Action></section>
      </div>
    );
  }
  return <div className={p.page} ref={root}><SermonArticle sermon={loaded} /></div>;
}

function SermonArticle({ sermon }: { sermon: Sermon }) {
  const questions = sermon.questions.filter(Boolean);
  const id = `${sermon.date}-q`;
  return (
    <article className={s.article}>
      <header className={s.head} data-row>
        <h2>{sermon.title}</h2>
        {sermon.scripture && <p>{sermon.scripture}</p>}
      </header>
      {sermon.summary && (
        <section className={s.summary} aria-labelledby={`${sermon.date}-s`} data-row>
          <h3 id={`${sermon.date}-s`}>말씀 요약</h3>
          <p>{sermon.summary}</p>
        </section>
      )}
      {sermon.body && (
        <div className={s.reading}>
          {paragraphs(sermon.body).map((text, i) => <p key={i} data-row>{text}</p>)}
        </div>
      )}
      {questions.length > 0 && (
        <section className={s.questions} aria-labelledby={id}>
          <h3 id={id}>나눔 질문</h3>
          <ol>
            {questions.map((q, i) => <li key={i} data-row><b aria-hidden="true">{i + 1}</b>{q}</li>)}
          </ol>
        </section>
      )}
      <Action href={openHref('sermon')} icon="list" quiet>지난 말씀 목록</Action>
    </article>
  );
}
