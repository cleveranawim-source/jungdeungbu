import { useCallback, useState } from 'react';
import { useToast } from '../app/Toast';
import { useLoader } from '../app/useLoader';
import { listClasses } from '../data/classes';
import {
  claimPrayerReader,
  deleteClassPrayer,
  deleteInboxPrayer,
  deletePrivatePrayer,
  getPrayerReader,
  listClassPrayers,
  listInboxPrayers,
  listPrivatePrayers,
  purgeInboxPrayersBefore,
} from '../data/prayers';
import { formatMonthDay, toDateId } from '../lib/dates';
import { db } from '../lib/firebase';
import { PRAYER_KEEP_DAYS, prayerCutoff, prayerDaysLeft } from '../lib/prayerRetention';
import { serverNow } from '../lib/serverTime';
import { Card } from '../ui/Card';
import { ConfirmAction } from '../ui/ConfirmAction';
import { Disclosure } from '../ui/Disclosure';
import { EmptyState } from '../ui/EmptyState';
import { Icon } from '../ui/icons';
import { LoadError } from '../ui/LoadError';
import { Loading } from '../ui/Loading';
import s from './PrayerInbox.module.css';

/** 화면에 그리는 한 줄. 지우는 길은 줄마다 다르다(기도함 / 예전 반 기도 / 예전 선생님께만). */
interface Row {
  key: string;
  name: string;
  /** 이름을 적어 보냈는지(안 적었으면 「이름 없이」를 흐리게) */
  named: boolean;
  /** 보낸 Google 계정의 이메일(2027-01-01부터의 글에만) */
  email?: string;
  /** 예전 글에만: 어느 반의 어떤 글이었는지 */
  from?: string;
  text: string;
  at: Date;
  /** 기도함 글에만: 지워지기까지 남은 날 */
  daysLeft?: number;
  remove(): Promise<void>;
}

/** 지워질 날이 이만큼 남으면 줄에 알린다(더 품을 제목은 따로 적어 두시게) */
const SOON_DAYS = 14;

const newestFirst = (a: Row, b: Row) => b.at.getTime() - a.at.getTime();

/**
 * 기도함을 열 때마다, 보관 기간이 지난 글부터 지운다(서버가 따로 없어 읽는 사람이 열 때가 지우는 때다).
 * 서버 시각을 알 때만 지운다 — 기기 시계가 앞서 있어도 일찍 지우지 않게. 지우지 못했으면 이번에는 그냥 보여 준다.
 */
async function loadInbox(): Promise<{ rows: Row[]; purged: number }> {
  const now = await serverNow();
  const purged = now ? await purgeInboxPrayersBefore(db, prayerCutoff(now)).catch(() => 0) : 0;
  const list = await listInboxPrayers(db);
  const today = now ?? new Date();
  const rows = list.map((p): Row => ({
    key: p.id,
    name: p.name || '이름 없이',
    named: p.name !== '',
    email: p.email,
    text: p.text,
    at: p.createdAt.toDate(),
    daysLeft: prayerDaysLeft(p.createdAt.toDate(), today),
    remove: () => deleteInboxPrayer(db, p.id),
  }));
  return { rows, purged };
}

/** 개인 링크 시절의 글: 반마다 나눈 기도와 「선생님께만」. 지우지 않고 읽는 사람에게만 남겨 둔다. */
async function loadOld(): Promise<Row[]> {
  const classes = await listClasses(db);
  const className = (id: string | undefined) => classes.find((c) => c.id === id)?.name ?? '지워진 반';
  const [shared, privates] = await Promise.all([
    Promise.all(classes.map(async (c) => (await listClassPrayers(db, c.id)).map((p): Row => ({
      key: `c:${c.id}:${p.id}`,
      name: p.studentName,
      named: true,
      from: `${c.name} · 반에 나눈 글`,
      text: p.text,
      at: p.createdAt.toDate(),
      remove: () => deleteClassPrayer(db, c.id, p.id),
    })))),
    listPrivatePrayers(db),
  ]);
  return [
    ...shared.flat(),
    ...privates.map((p): Row => ({
      key: `p:${p.id}`,
      name: p.studentName,
      named: true,
      from: `${className(p.classId)} · 선생님께만 보낸 글`,
      text: p.text,
      at: p.createdAt.toDate(),
      remove: () => deletePrivatePrayer(db, p.id),
    })),
  ].sort(newestFirst);
}

/**
 * 관리 → 기도 제목. 읽는 사람은 한 명이다(규칙이 지킨다).
 * 아직 정해지지 않았으면 「내가 읽을게요」로 한 번 정하고, 다른 관리자에게는 누가 읽는지만 알려 준다.
 */
export function PrayerInbox({ myUid, myName }: { myUid: string; myName: string }) {
  const { show } = useToast();
  const reader = useLoader(useCallback(() => getPrayerReader(db), []));

  if (reader.data === undefined)
    return reader.error ? <LoadError error={reader.error} onRetry={reader.reload} /> : <Loading />;

  if (reader.data === null) {
    return (
      <Card title="기도 제목을 읽을 한 사람" tone="work">
        <p className={s.lead}>
          기도 제목은 Google 계정으로 로그인하면 누구나 보낼 수 있지만, <b>읽는 사람은 한 명</b>이에요. 다른 관리자에게도 보이지 않아요.
        </p>
        <p className={s.hint}>한 번 정하면 이 화면에서는 바꿀 수 없어요. 기도 제목을 읽을 분만 눌러 주세요.</p>
        <div className={s.claim}>
          <ConfirmAction
            label="내가 읽을게요"
            tone="action"
            confirmLabel={`${myName} 계정으로 정하기`}
            message="앞으로 기도 제목은 이 계정으로만 읽을 수 있어요. 한 번 정하면 이 화면에서는 바꿀 수 없어요."
            onConfirm={async () => {
              try {
                await claimPrayerReader(db, myUid, myName);
              } catch (e) {
                // 그 사이 다른 분이 먼저 정했으면 규칙이 거절한다: 다시 읽어 누가 읽는지 보여 준다
                const now = await getPrayerReader(db).catch(() => null);
                if (!now) throw e;
                show(now.uid === myUid ? '이제 기도 제목은 이 계정으로만 읽어요' : '다른 분이 먼저 정했어요');
                await reader.reload();
                return;
              }
              show('이제 기도 제목은 이 계정으로만 읽어요');
              await reader.reload();
            }}
          />
        </div>
      </Card>
    );
  }

  if (reader.data.uid !== myUid) {
    return (
      <EmptyState icon="prayer" title={`기도 제목은 ${reader.data.name || '정해진 한 분'}만 읽어요`}>
        보내온 기도 제목은 다른 관리자에게 보이지 않아요.
      </EmptyState>
    );
  }
  return <Inbox />;
}

function Inbox() {
  const inbox = useLoader(useCallback(loadInbox, []));
  const [oldOpen, setOldOpen] = useState(false);
  return (
    <div className={s.stack}>
      <p className={s.only} role="note">
        이 화면은 이 계정에서만 열려요. 다른 관리자에게는 보이지 않아요.
        {' '}보낸 지 {PRAYER_KEEP_DAYS}일이 지난 글은 이 화면을 열 때 이메일과 함께 지워져요.
      </p>
      {inbox.data && inbox.data.purged > 0 && (
        <p className={s.purged} role="status">{PRAYER_KEEP_DAYS}일이 지난 기도 제목 {inbox.data.purged}개를 지웠어요.</p>
      )}
      <Card title="보내온 기도 제목" tone="work">
        {inbox.data === undefined ? (
          inbox.error ? <LoadError error={inbox.error} onRetry={inbox.reload} /> : <Loading />
        ) : (
          <Rows rows={inbox.data.rows} empty="아직 보내온 기도 제목이 없어요" label="보내온 기도 제목" onChanged={inbox.reload} />
        )}
      </Card>
      <Disclosure title="예전 기도 제목" sub="개인 링크를 쓰던 때에 학생들이 올린 글이에요" level={2}
        open={oldOpen} onOpenChange={setOldOpen}>
        {oldOpen && <Card as="div" tone="quiet"><OldPrayers /></Card>}
      </Disclosure>
    </div>
  );
}

function OldPrayers() {
  const old = useLoader(useCallback(loadOld, []));
  if (old.data === undefined)
    return old.error ? <LoadError error={old.error} onRetry={old.reload} /> : <Loading />;
  return <Rows rows={old.data} empty="예전에 올라온 기도 제목이 없어요" label="예전 기도 제목" onChanged={old.reload} />;
}

function Rows({ rows, empty, label, onChanged }: { rows: Row[]; empty: string; label: string; onChanged(): Promise<unknown> }) {
  const { show } = useToast();
  if (rows.length === 0) {
    return (
      <p className={s.empty}>
        <Icon name="prayer" size={20} />
        {empty}
      </p>
    );
  }
  return (
    <ul className={s.list} aria-label={label}>
      {rows.map((p, index) => (
        <li key={p.key} className={s.item}>
          <div className={s.who}>
            <p className={s.by}>
              <span className={p.named ? s.name : s.nameless}>{p.name}</span>
              <span className={s.when}>{formatMonthDay(toDateId(p.at))}</span>
            </p>
            <div className={s.actions}>
            <ConfirmAction
              quiet
              label="삭제"
              triggerLabel={`${label} ${index + 1}번째 글 삭제`}
              message="이 기도 제목을 지울까요? 지운 글은 되돌릴 수 없어요."
              confirmLabel="삭제하기"
              onConfirm={async () => {
                await p.remove();
                show('삭제했어요');
                await onChanged();
              }}
            />
            </div>
          </div>
          {p.email && <p className={s.from} data-email>{p.email}</p>}
          {p.daysLeft !== undefined && p.daysLeft <= SOON_DAYS && (
            <p className={s.leaving}>{p.daysLeft > 1 ? `${p.daysLeft}일 뒤에 지워져요` : '곧 지워져요'}</p>
          )}
          {p.from && <p className={s.from}>{p.from}</p>}
          <p className={s.text}>{p.text}</p>
        </li>
      ))}
    </ul>
  );
}
