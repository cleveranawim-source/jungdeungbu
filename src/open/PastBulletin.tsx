import { useRef } from 'react';
import { openHref } from '../app/router';
import { formatMonthDay } from '../lib/dates';
import { FullSheet } from '../sheet/FullSheet';
import { sheetModel } from '../sheet/model';
import { EmptyState } from '../ui/EmptyState';
import { LinkButton } from '../ui/Button';
import { LoadError } from '../ui/LoadError';
import { Loading } from '../ui/Loading';
import { useReveal } from '../ui/motion';
import type { ChurchInfo } from '../types';
import { useWeek } from './useWeek';
import s from '../sheet/Sheet.module.css';

/** 지난 주보 한 부: 모든 구역을 한 줄로 이어 보인다. 맨 위 띠가 지난 것임을 알리고 이번 주로 돌아가는 길을 준다. */
export function PastBulletin({ date, sundayId, church }: { date: string; sundayId: string; church?: ChurchInfo }) {
  const one = useWeek(date, sundayId);
  const root = useRef<HTMLDivElement>(null);
  useReveal(root, [one.loaded, one.members.bulletin, one.members.info]);
  if (!one.loaded) {
    return (
      <div className={s.page}>
        {one.error ? <LoadError error={one.error} onRetry={one.reload} audience="visitor" /> : <Loading />}
      </div>
    );
  }
  const { bulletin, sermon, announcements } = one.loaded;
  if (!bulletin) {
    return (
      <div className={s.page}>
        <EmptyState icon="bulletin" title={`${formatMonthDay(date)} 주보가 없어요`}
          action={<LinkButton href={openHref('guide', 'archive')} variant="secondary" size="sm">지난 주보 목록</LinkButton>}>
          목록에서 다른 날짜를 골라 보세요.
        </EmptyState>
      </div>
    );
  }
  const m = sheetModel({
    bulletin, sermon, announcements, members: one.members.bulletin, church: church ?? one.church,
    memberInfo: one.members.info, sermonHref: sermon ? openHref('sermon', date) : undefined,
  });
  return (
    <div ref={root}>
      <p className={s.past} role="note">
        지난 주보예요.
        <a href={openHref()}>이번 주 보기</a>
      </p>
      <FullSheet m={m} />
    </div>
  );
}
