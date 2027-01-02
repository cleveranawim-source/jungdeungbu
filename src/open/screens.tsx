// 아래 탭 가운데 주보에서 나온 네 화면(이번 주·소식·우리 반·안내)과 지난 주보 목록. 리조이스는 RejoiceScreen.tsx. 자료는 OpenApp 이 한 번 불러와 함께 쓴다(탭을 오가도 다시 기다리지 않는다).
import { useCallback, useRef, type ReactNode } from 'react';
import { BULLETIN_BRAND } from '../app/brand';
import { openHref, teacherHref } from '../app/router';
import { useLoader } from '../app/useLoader';
import { listBulletins } from '../data/content';
import { formatMonthDay } from '../lib/dates';
import { db } from '../lib/firebase';
import { emptySheet, sheetModel, type SheetModel } from '../sheet/model';
import {
  Action, Articles, Attendance, Birthdays, ClassCounts, Contacts, Etiquette, Gifts, LinkRows, Motto, NewFriends,
  NewsPreview, NextServers, Order, Part, Place, Roster, SelfCheck, Servants, Teams, TodayWord, WhenWhere,
} from '../sheet/parts';
import { EmptyState } from '../ui/EmptyState';
import { Icon } from '../ui/icons';
import { LoadError } from '../ui/LoadError';
import { Loading } from '../ui/Loading';
import { useReveal } from '../ui/motion';
import type { Week } from './useWeek';
import s from '../sheet/Sheet.module.css';

/** 자료가 오면 구역들을 그린다. 오는 중이면 한 줄, 실패하면 다시 불러오기. */
function Page({ week, children }: { week: Week; children(m: SheetModel, has: boolean): ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const { loaded, members, church } = week;
  useReveal(root, [loaded, members.bulletin, members.info, church]);
  if (!loaded) {
    return (
      <div className={s.page}>
        {week.error ? <LoadError error={week.error} onRetry={week.reload} audience="visitor" /> : <Loading />}
      </div>
    );
  }
  const m = loaded.bulletin
    ? sheetModel({
      bulletin: loaded.bulletin, sermon: loaded.sermon, announcements: loaded.announcements,
      members: members.bulletin, church, memberInfo: members.info,
      sermonHref: loaded.sermon ? openHref('sermon', loaded.shown) : undefined,
    })
    : emptySheet(loaded.date, church, members.info, loaded.announcements);
  return <div className={s.page} ref={root}>{children(m, loaded.bulletin !== null)}</div>;
}

/** 이번 주: 언제·어디서 → 오늘 말씀 → 예배 순서 → 소식 → 다음 주 예배위원. */
export function WeekScreen({ week, sundayId }: { week: Week; sundayId: string }) {
  return (
    <Page week={week}>
      {(m, has) => (
        <>
          <WhenWhere m={m} />
          {week.loaded?.earlier && (
            <p className={s.note} role="note">
              <Icon name="info" size={20} />
              <span>이번 주 주보는 아직 준비 중이에요. <b>{formatMonthDay(m.date)} 주보</b>를 먼저 보여 드려요.</span>
            </p>
          )}
          {has ? (
            <>
              <TodayWord m={m} label={m.date === sundayId ? '오늘 말씀' : '말씀'} />
              <Order m={m} />
            </>
          ) : (
            <EmptyState icon="week" title="이번 주 주보가 아직 없어요">
              주보가 올라오면 여기서 바로 볼 수 있어요.
            </EmptyState>
          )}
          <NewsPreview m={m} href={openHref('news')} />
          <NextServers m={m} />
          <section>
            <Action href={openHref('guide', 'archive')} icon="archive" quiet>지난 주보 보기</Action>
          </section>
        </>
      )}
    </Page>
  );
}

/** 소식: 알려드려요 → 이번 달 생일 → 새 친구. */
export function NewsScreen({ week }: { week: Week }) {
  return (
    <Page week={week}>
      {(m) => (m.announcements.length + m.birthdays.length + m.newFriends.length === 0 ? (
        <EmptyState icon="megaphone" title="이번 주 소식이 아직 없어요">
          새 소식이 올라오면 여기서 볼 수 있어요.
        </EmptyState>
      ) : (
        <>
          <Articles m={m} aside="이번 주 소식" />
          <Birthdays m={m} />
          <NewFriends m={m} />
        </>
      ))}
    </Page>
  );
}

/** 우리 반: 지난주 함께한 인원 → 반별 명단 → 드린 예물 → 섬기는 분들. */
export function ClassScreen({ week }: { week: Week }) {
  return (
    <Page week={week}>
      {(m) => {
        const people = m.attendance || m.roster.length > 0 || m.classCounts.length > 0 || m.offerings;
        return (
          <>
            {!people && (
              <EmptyState icon="people" title="이번 주 명단이 아직 없어요">
                주보가 올라오면 반별 명단을 여기서 볼 수 있어요.
              </EmptyState>
            )}
            <Attendance m={m} />
            <Roster m={m} />
            <ClassCounts m={m} />
            <Gifts m={m} />
            <Servants m={m} />
            <Teams m={m} />
          </>
        );
      }}
    </Page>
  );
}

/** 지난 주보 목록에서 빼는 것: 미리 올린 다음 주 것, 지금 첫 화면에 보이는 것. */
function usePast(sundayId: string, shown: string) {
  const past = useLoader(useCallback(() => listBulletins(db), []));
  const list = (past.data ?? []).filter((b) => b.date <= sundayId && b.date !== shown && b.date !== sundayId);
  return { past, list };
}
const pastRows = (list: { date: string; sermonTitle: string }[]) => list.map((b) => ({
  href: openHref('bulletin', b.date), icon: 'bulletin' as const, title: `${formatMonthDay(b.date)} 주보`, meta: b.sermonTitle || undefined,
}));

/** 안내: 표어와 말씀 → 예배 시간과 장소 → 예배 에티켓 → 연락처 → 지난 주보 → 관리자 로그인. */
export function GuideScreen({ week, sundayId }: { week: Week; sundayId: string }) {
  const { past, list } = usePast(sundayId, week.shown);
  const root = useRef<HTMLDivElement>(null);
  useReveal(root, [week.loaded, week.members.info, week.church]);
  // 안내는 주보가 아니라 중등부 안내 문서에서 온다: 주보 묶음이 늦거나 읽지 못해도 장소·연락처·지난 말씀·로그인은 보여야 한다.
  if (!week.loaded && !week.churchReady) return <div className={s.page}><Loading /></div>;
  const m = emptySheet(week.shown, week.church, week.members.info);
  return (
    <div className={s.page} ref={root}>
      {(
        <>
          {!week.loaded && week.error && <LoadError error={week.error} onRetry={week.reload} audience="visitor" />}
          <Motto m={m} />
          <Place m={m} />
          <Etiquette m={m} />
          <SelfCheck />
          <Contacts m={m} />
          <Part name="archive" title="지난 주보와 말씀">
            {past.data === undefined && past.error
              ? <LoadError error={past.error} onRetry={past.reload} audience="visitor" />
              : list.length > 0 && <LinkRows rows={pastRows(list.slice(0, 3))} label="지난 주보" />}
            {list.length > 3 && <Action href={openHref('guide', 'archive')} icon="archive" quiet>지난 주보 모두 보기</Action>}
            <Action href={openHref('sermon')} icon="sermon" quiet>지난 말씀 다시 읽기</Action>
          </Part>
          <footer className={s.foot}>
            <p className="sr-only">{BULLETIN_BRAND.label} {BULLETIN_BRAND.description}</p>
            <a href={teacherHref()}>관리자 로그인</a>
          </footer>
        </>
      )}
    </div>
  );
}

/** 지난 주보 목록. */
export function ArchiveScreen({ sundayId, shown }: { sundayId: string; shown: string }) {
  const { past, list } = usePast(sundayId, shown);
  const root = useRef<HTMLDivElement>(null);
  useReveal(root, [past.data]);
  return (
    <div className={s.page} ref={root}>
      {past.data === undefined ? (
        past.error ? <LoadError error={past.error} onRetry={past.reload} audience="visitor" /> : <Loading />
      ) : list.length === 0 ? (
        <EmptyState icon="archive" title="지난 주보가 아직 없어요">주보가 쌓이면 여기서 다시 볼 수 있어요.</EmptyState>
      ) : (
        <section><LinkRows rows={pastRows(list)} label="지난 주보" /></section>
      )}
    </div>
  );
}
