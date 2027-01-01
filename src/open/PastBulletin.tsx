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

interface Props { date: string; sundayId: string; church?: ChurchInfo }

/**
 * 지난 주보 한 부. 미리 게시해 둔 다음 주 주보는 그 주 금요일(「이번 주」가 넘어가는 날)부터 보인다:
 * 주소를 직접 쳐도 그 전에는 읽어 오지 않는다(화면의 약속 — 게시된 문서 자체는 규칙상 누구나 읽는다).
 */
export function PastBulletin(props: Props) {
  if (props.date > props.sundayId) {
    return (
      <div className={s.page}>
        <EmptyState icon="bulletin" title={`${formatMonthDay(props.date)} 주보는 아직이에요`}
          action={<LinkButton href={openHref()} variant="secondary" size="sm">이번 주 보기</LinkButton>}>
          새 주보는 그 주 금요일부터 볼 수 있어요.
        </EmptyState>
      </div>
    );
  }
  return <Past {...props} />;
}

/** 모든 구역을 한 줄로 이어 보인다. 맨 위 띠가 지난 것임을 알리고 이번 주로 돌아가는 길을 준다. */
function Past({ date, sundayId, church }: Props) {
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
