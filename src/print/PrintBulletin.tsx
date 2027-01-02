import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { PrintLayer, usePrintScale } from './PrintLayer';
import type { Firestore } from 'firebase/firestore';
import type { Announcement, BulletinContent, ChurchInfo, MemberInfo } from '../types';
import { useLoader, type Loaded } from '../app/useLoader';
import { listAttendanceByDate } from '../data/attendance';
import { offeringSundayFor, offeringsForBulletin } from '../data/offerings';
import { listClasses } from '../data/classes';
import { listStaffBirthdaysIfAllowed } from '../data/staffBirthdays';
import { listStudents } from '../data/students';
import { listInvites, listTeachers } from '../data/teachers';
import { OFFERING_KINDS } from '../lib/bulletin';
import { formatMonthDay, shiftDateId } from '../lib/dates';
import { Button } from '../ui/Button';
import { LoadError } from '../ui/LoadError';
import { Loading } from '../ui/Loading';
import { community } from './layout';
import { CommunityPanel, Worship } from './Inner';
import { Outer } from './Outer';
import { fitPages, Sheet } from './Paper';
import s from './PrintBulletin.module.css';

interface Props {
  db: Firestore;
  bulletin: BulletinContent;
  newFriends: string[];
  news: Loaded<Announcement[]>;
  info: Loaded<{ church: ChurchInfo; members: MemberInfo | null }>;
  onClose(): void;
}

export default function PrintBulletin({ db, bulletin, newFriends, news, info, onClose }: Props) {
  const { date, attendance } = bulletin;
  const sunday = attendance?.sunday ?? shiftDateId(date, -7);
  const people = useLoader(useCallback(async () => {
    const [classes, students, teachers, invites, present, staffBirthdays] = await Promise.all([
      listClasses(db), listStudents(db), listTeachers(db), listInvites(db), listAttendanceByDate(db, sunday),
      listStaffBirthdaysIfAllowed(db),
    ]);
    return community(date, classes, students, teachers, invites, present, staffBirthdays);
  }, [db, date, sunday]));

  // 「드린 예물」에 적어 둔 지난 주일 명단을 그대로 싣는다(게시되는 주보와 같은 것). 이름은 관리 → 드린 예물에서만
  // 적는다: 여기에는 적는 칸을 두지 않는다. 금액은 인쇄물에도 없다(저장할 때 숫자가 든 이름을 뺀다).
  const offeringDate = offeringSundayFor(date);
  const gifts = useLoader(useCallback(() => offeringsForBulletin(db, date), [db, date]));
  const giftsFailed = !!gifts.error && !gifts.loading;
  const giftsLoading = gifts.data === undefined && !giftsFailed;
  const offerings = OFFERING_KINDS.map(({ key }) => gifts.data?.[key] ?? []);
  const giftCount = offerings.reduce((sum, names) => sum + names.length, 0);
  const [warning, setWarning] = useState('');
  const [ready, setReady] = useState(false);
  const preview = useRef<HTMLDivElement>(null);
  // 날짜를 바꿀 때 useLoader가 유지하는 이전 주 소식은 인쇄하지 않는다.
  const announcements = news.loading || news.error ? undefined : news.data;
  const loaded = !!(people.data && info.data && announcements);
  const failed = [people, info, news].find((result) => result.error && !result.loading);

  usePrintScale(preview, s.sheet, loaded);

  useLayoutEffect(() => {
    if (!preview.current) return;
    const root = preview.current;
    const reflow = () => setWarning(fitPages(root));
    // 붙여 넣은 이름 때문에 한글 글꼴의 다른 부분이 나중에 내려올 수도 있다.
    document.fonts.addEventListener('loadingdone', reflow);
    return () => {
      document.fonts.removeEventListener('loadingdone', reflow);
    };
  }, [loaded]);

  useEffect(() => {
    if (!preview.current) return;
    let cancelled = false;
    const images = Array.from(preview.current.querySelectorAll('img'));
    void Promise.allSettled([document.fonts.ready, ...images.map((img) => img.decode())]).then(() => {
      if (!cancelled) setReady(true);
    });
    return () => { cancelled = true; };
  }, [loaded]);

  useLayoutEffect(() => {
    if (preview.current) setWarning(fitPages(preview.current));
  }, [loaded, ready, gifts.data]);

  return (
    <PrintLayer onClose={onClose}>
      <div className={s.controls}>
        {giftsLoading ? (
          <p className={s.hint} role="status">「드린 예물」에 적어 둔 이름을 불러오고 있어요…</p>
        ) : giftsFailed ? (
          <p role="alert" className={s.warning}>
            「드린 예물」에 적어 둔 이름을 불러오지 못했어요.{' '}
            <button type="button" className={s.retry} onClick={gifts.reload}>다시 불러오기</button>를 눌러 주세요.
            이대로 인쇄하면 예물 칸은 빠져요.
          </p>
        ) : (
          <p className={s.hint} data-gifts>
            {giftCount > 0
              ? `「드린 예물」에 적어 둔 ${formatMonthDay(offeringDate)} 주일 이름 ${giftCount}명이 함께 실려요.`
              : `${formatMonthDay(offeringDate)} 주일 「드린 예물」에 적어 둔 이름이 없어서 예물 칸은 빠져요.`}
            {' '}이름은 관리 → 드린 예물에서 적어요.
          </p>
        )}
        {warning && <p role="alert" className={s.warning}>{warning}</p>}
        <p className={s.hint}>용지 A4 가로 · 양면(짧은 쪽으로 넘김) · 여백 없음 · 배율 100%</p>
        <Button block disabled={!ready || giftsLoading} onClick={() => window.print()}>인쇄하기</Button>
        <p className={s.hint}>인쇄 창에서 ‘PDF로 저장’을 선택할 수 있어요. 가운데 점선은 인쇄되지 않아요.</p>
      </div>
      {people.data && info.data && announcements ? (
        <div className={s.preview} ref={preview}>
          <Sheet title="바깥 장 · 예배안내와 앞표지">
            <Outer bulletin={bulletin} info={info.data} />
          </Sheet>
          <Sheet title="안쪽 장 · 주일예배와 반별명단">
            <Worship bulletin={bulletin} news={announcements} />
            <CommunityPanel data={people.data} newFriends={newFriends} offerings={offerings} date={offeringDate} />
          </Sheet>
        </div>
      ) : failed ? <LoadError error={failed.error} onRetry={failed.reload} /> : <Loading />}
    </PrintLayer>
  );
}
