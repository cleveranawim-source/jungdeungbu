import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { describeError, useToast } from '../app/Toast';
import { useLoader } from '../app/useLoader';
import { deleteAnnouncement, listAnnouncements, reorderAnnouncements, saveAnnouncement } from '../data/content';
import { byBulletinOrder, moveOne } from '../lib/announcements';
import { formatMonthDay } from '../lib/dates';
import { db } from '../lib/firebase';
import type { Announcement, WithId } from '../types';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { ConfirmAction } from '../ui/ConfirmAction';
import { Field, TextArea } from '../ui/Field';
import { Icon } from '../ui/icons';
import { List, ListRow } from '../ui/List';
import { LoadError } from '../ui/LoadError';
import { Loading } from '../ui/Loading';
import { SundayStepper } from '../ui/SundayStepper';
import s from './AnnouncementsAdmin.module.css';

type Ad = WithId<Announcement>;
type AdInput = Omit<Announcement, 'createdAt' | 'order'>;
type Status = 'now' | 'soon' | 'past';

const STATUS_LABEL: Record<Status, string> = { now: '진행 중', soon: '예정', past: '끝남' };

/** 이번 주일 기준: 시작 전이면 예정, 끝났으면 끝남, 아니면 진행 중(학생 화면에 보이는 중) */
function statusOf(a: AdInput, thisSunday: string): Status {
  if (a.startDate > thisSunday) return 'soon';
  if (a.endDate < thisSunday) return 'past';
  return 'now';
}

/**
 * 진행 중·예정은 한데 모아 주보에 실리는 순서 그대로(어느 주일이든 위에 있는 것이 먼저 실린다),
 * 끝난 것은 그 아래에 최근에 끝난 것부터.
 */
function sortAds(ads: Ad[], thisSunday: string): Ad[] {
  const ended = (a: Ad) => statusOf(a, thisSunday) === 'past';
  return [...ads].sort((a, b) => {
    if (ended(a) !== ended(b)) return Number(ended(a)) - Number(ended(b));
    return ended(a) ? b.endDate.localeCompare(a.endDate) : byBulletinOrder(a, b);
  });
}

function period(a: AdInput): string {
  return a.startDate === a.endDate
    ? `${formatMonthDay(a.startDate)} 주일 하루`
    : `${formatMonthDay(a.startDate)} ~ ${formatMonthDay(a.endDate)}`;
}

/**
 * 관리 → 광고: 목록(기간·진행 상태) → 줄을 열어 고치기·삭제, 아래에서 새 광고 추가.
 * 진행 중·예정 광고는 주보에 실리는 순서대로 놓이고, 화살표로 자리를 바꾼다(예정 광고도 미리 정해 둘 수 있다).
 */
export function AnnouncementsAdmin({ thisSunday }: { thisSunday: string }) {
  const { show } = useToast();
  const { data, error, loading, reload } = useLoader(useCallback(() => listAnnouncements(db), []));
  const [open, setOpen] = useState<string | null>(null);
  // 화살표를 누른 바로 그 순서(저장이 끝나 다시 불러올 때까지 화면은 이 순서를 따른다)
  const [moved, setMoved] = useState<string[] | null>(null);
  const [said, setSaid] = useState('');
  const writes = useRef(0);
  const list = useRef<HTMLDivElement>(null);
  const focusNext = useRef<{ id: string; by: -1 | 1 } | null>(null);

  // 줄이 자리를 옮기면 초점이 풀린다: 누른 단추로(더 갈 곳이 없어 꺼졌으면 반대쪽 단추로) 돌려준다
  useEffect(() => {
    const want = focusNext.current;
    if (!want) return;
    focusNext.current = null;
    const row = list.current?.querySelector(`[data-ad="${want.id}"]`);
    const pick = (by: number) => row?.querySelector<HTMLButtonElement>(`button[data-move="${by}"]:not(:disabled)`);
    (pick(want.by) ?? pick(-want.by))?.focus();
  }, [moved]);

  if (!data) {
    if (error) return <LoadError error={error} onRetry={reload} />;
    return <Loading />;
  }
  const sorted = sortAds(data, thisSunday);
  const at = (a: Ad) => {
    const i = moved?.indexOf(a.id) ?? -1;
    return i < 0 ? -1 : i; // 그사이 새로 넣은 광고는 맨 위(주보에서도 그렇다)
  };
  const orderable = sorted.filter((a) => statusOf(a, thisSunday) !== 'past');
  if (moved) orderable.sort((a, b) => at(a) - at(b));
  const ads = [...orderable, ...sorted.filter((a) => statusOf(a, thisSunday) === 'past')];
  const live = orderable.filter((a) => statusOf(a, thisSunday) === 'now').length;
  const orderIds = orderable.map((a) => a.id);
  const canMove = orderIds.length > 1;

  async function move(a: Ad, by: -1 | 1) {
    const next = moveOne(orderIds, a.id, by);
    if (!next) return;
    focusNext.current = { id: a.id, by };
    setMoved(next);
    setSaid(`「${a.title}」 광고를 ${next.indexOf(a.id) + 1}번째로 옮겼어요`);
    writes.current++;
    try {
      await reorderAnnouncements(db, next);
    } catch (err) {
      show(describeError(err), 'error');
    } finally {
      // 잇달아 눌렀으면 마지막 저장이 끝난 뒤에 한 번만 다시 불러온다(실패했으면 저장된 순서로 돌아간다)
      if (--writes.current === 0) {
        await reload();
        if (writes.current === 0) setMoved(null);
      }
    }
  }

  return (
    <div className={s.stack} aria-busy={loading || undefined}>
      <Card title="광고" tone="work">
        {ads.length === 0 ? (
          <p className={s.muted}>아직 광고가 없어요. 아래에서 첫 광고를 추가해 주세요.</p>
        ) : (
          <>
            <p className={s.muted}>
              {live > 0
                ? `이번 주일 주보에 ${live}개가 보여요.`
                : '이번 주일에 보이는 광고는 없어요.'}
              {canMove && ' 위에 있는 광고부터 주보에 실려요. 화살표로 자리를 바꿀 수 있어요.'}
            </p>
            <p className="sr-only" role="status">{said}</p>
            <div ref={list}>
            <List label="광고 목록">
              {ads.map((a) => {
                const st = statusOf(a, thisSunday);
                const place = orderIds.indexOf(a.id);
                return (
                  <ListRow
                    key={a.id}
                    title={
                      <span className={s.title}>{a.title}</span>
                    }
                    meta={
                      <span className={s.metaLine}>
                        <span className={[s.status, s[st]].join(' ')}>{STATUS_LABEL[st]}</span>
                        {period(a)}
                      </span>
                    }
                    actions={place >= 0 && canMove ? (
                      <div className={s.moves} data-ad={a.id}>
                        <button
                          type="button" className={s.move} data-move="-1" disabled={place === 0}
                          aria-label={`위로 옮기기: ${a.title}`} onClick={() => void move(a, -1)}
                        >
                          <Icon name="arrowUp" size={20} />
                        </button>
                        <button
                          type="button" className={s.move} data-move="1" disabled={place === orderIds.length - 1}
                          aria-label={`아래로 옮기기: ${a.title}`} onClick={() => void move(a, 1)}
                        >
                          <Icon name="arrowDown" size={20} />
                        </button>
                      </div>
                    ) : undefined}
                    open={open === a.id}
                    onToggle={() => setOpen((o) => (o === a.id ? null : a.id))}
                  >
                    <AdForm
                      initial={a}
                      thisSunday={thisSunday}
                      label={`${a.title} 고치기`}
                      submitLabel="저장"
                      onSubmit={async (next) => {
                        await saveAnnouncement(db, a.id, next);
                        show('광고를 저장했어요');
                        setOpen(null);
                        await reload();
                      }}
                    />
                    <div className={s.danger}>
                      <ConfirmAction
                        label="삭제"
                        icon="trash"
                        confirmLabel="삭제하기"
                        message="주보에서 바로 사라지고 되돌릴 수 없어요."
                        onConfirm={async () => {
                          await deleteAnnouncement(db, a.id);
                          show('광고를 삭제했어요');
                          setOpen(null);
                          await reload();
                        }}
                      />
                    </div>
                  </ListRow>
                );
              })}
            </List>
            </div>
          </>
        )}
      </Card>

      <Card title="새 광고" tone="work">
        <AdForm
          thisSunday={thisSunday}
          label="새 광고"
          submitLabel="광고 추가"
          primary
          resetAfter
          onSubmit={async (next) => {
            await saveAnnouncement(db, null, next);
            show('광고를 추가했어요');
            await reload();
          }}
        />
      </Card>
    </div>
  );
}

function AdForm({
  initial,
  thisSunday,
  label,
  submitLabel,
  primary = false,
  resetAfter = false,
  onSubmit,
}: {
  initial?: AdInput;
  thisSunday: string;
  /** 폼 이름(화면 읽기) */
  label: string;
  submitLabel: string;
  primary?: boolean;
  /** 저장 뒤 빈 폼으로(새 광고) */
  resetAfter?: boolean;
  /** 실패하면 던진다 → 오류 토스트, 입력은 그대로 */
  onSubmit(a: AdInput): Promise<void>;
}) {
  const { show } = useToast();
  const blank: AdInput = {
    title: '',
    body: '',
    startDate: thisSunday,
    endDate: thisSunday,
    pinned: false,
  };
  const [v, setV] = useState<AdInput>(() =>
    initial
      ? {
          title: initial.title,
          body: initial.body,
          startDate: initial.startDate,
          endDate: initial.endDate,
          pinned: initial.pinned,
        }
      : blank,
  );
  const [titleError, setTitleError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const next = { ...v, title: v.title.trim(), body: v.body.trim() };
    if (!next.title) {
      setTitleError('제목을 적어 주세요');
      titleRef.current?.focus();
      return;
    }
    setBusy(true);
    try {
      await onSubmit(next);
      if (resetAfter) {
        setV(blank);
        titleRef.current?.focus();
      }
    } catch (err) {
      show(describeError(err), 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className={s.form} onSubmit={submit} noValidate aria-label={label}>
      <Field
        ref={titleRef}
        label="제목"
        autoComplete="off"
        maxLength={60}
        value={v.title}
        error={titleError}
        onChange={(e) => {
          setTitleError(null);
          setV({ ...v, title: e.target.value });
        }}
      />
      <TextArea
        label="내용"
        rows={3}
        maxLength={300}
        showCount
        value={v.body}
        hint="비워 둬도 돼요"
        onChange={(e) => setV({ ...v, body: e.target.value })}
      />
      <div className={s.dates}>
        <SundayStepper
          label="시작"
          showLabel
          compact
          value={v.startDate}
          thisSunday={thisSunday}
          onChange={(d) => setV({ ...v, startDate: d, endDate: d > v.endDate ? d : v.endDate })}
        />
        <SundayStepper
          label="끝"
          showLabel
          compact
          value={v.endDate}
          thisSunday={thisSunday}
          earliest={v.startDate}
          onChange={(d) => setV({ ...v, endDate: d })}
        />
        <p className={s.muted}>시작부터 끝 주일까지 학생 홈과 주보에 보여요.</p>
      </div>
      <Button
        type="submit"
        variant={primary ? 'primary' : 'secondary'}
        block
        busy={busy}
        icon={primary ? <Icon name="plus" size={20} /> : undefined}
      >
        {submitLabel}
      </Button>
    </form>
  );
}
