import type { Announcement, WithId } from '../types';
import { formatMonthDay, isDateId } from '../lib/dates';
import s from './AnnouncementList.module.css';

/** 광고 줄 목록(카드 안). 제목 굵게, 내용은 줄바꿈 그대로. 학생 홈·주보 보기가 함께 쓴다. */
export function AnnouncementList({
  items,
  dates = false,
  level = 3,
}: {
  items: WithId<Announcement>[];
  dates?: boolean;
  level?: 2 | 3 | 4 | 5;
}) {
  const Heading = (['h2', 'h3', 'h4', 'h5'] as const)[level - 2];
  return (
    <ul className={s.list}>
      {items.map((a) => (
        <li key={a.id} className={s.item}>
          <div className={s.content}>
            <Heading className={s.title}>{a.title}</Heading>
            {a.body && <p className={s.body}>{a.body}</p>}
            {dates && isDateId(a.endDate) && (
              <time className={s.date} dateTime={a.endDate}>
                게시 종료　{formatMonthDay(a.endDate)}
              </time>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
