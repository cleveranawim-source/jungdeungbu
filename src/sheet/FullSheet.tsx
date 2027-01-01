import {
  Articles, Attendance, Birthdays, ClassCounts, Contacts, Etiquette, Gifts, NewFriends, NextServers, Order, Place,
  Roster, SelfCheck, Servants, SheetLevel, Teams, TodayWord,
} from './parts';
import type { SheetModel } from './model';
import s from './Sheet.module.css';

/**
 * 주보 한 부 전체를 한 줄로 이어 보인다: 지난 주보, 관리자의 주보 확인, 편집기 미리보기.
 * 순서는 종이 주보를 따른다(예배 → 소식 → 사람들 → 안내). 반별 명단은 모든 반을 다 편다.
 */
export function FullSheet({ m, level = 2, wordLabel = '말씀' }: { m: SheetModel; level?: 2 | 3; wordLabel?: string }) {
  return (
    <SheetLevel value={level}>
      <div className={s.page} data-bulletin={m.date}>
        {m.issue && <p className={s.issueLine} data-part="issue">{m.issue}</p>}
        <TodayWord m={m} label={wordLabel} />
        <Order m={m} />
        <Articles m={m} />
        <NextServers m={m} />
        <Attendance m={m} />
        <Birthdays m={m} />
        <NewFriends m={m} />
        <Roster m={m} all />
        <ClassCounts m={m} />
        <Gifts m={m} />
        <Etiquette m={m} />
        <Place m={m} />
        <SelfCheck />
        <Contacts m={m} />
        <Servants m={m} />
        <Teams m={m} />
      </div>
    </SheetLevel>
  );
}
