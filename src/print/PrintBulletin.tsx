import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Firestore } from 'firebase/firestore';
import type { Announcement, BulletinContent, ChurchInfo, MemberInfo } from '../types';
import { useLoader, type Loaded } from '../app/useLoader';
import { listAttendanceByDate } from '../data/attendance';
import { listClasses } from '../data/classes';
import { listStudents } from '../data/students';
import { listInvites, listTeachers } from '../data/teachers';
import { shiftDateId } from '../lib/dates';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Field, TextArea } from '../ui/Field';
import { LoadError } from '../ui/LoadError';
import { Loading } from '../ui/Loading';
import { Screen } from '../ui/Screen';
import { community, offeringNames, OFFERINGS } from './layout';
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
    const [classes, students, teachers, invites, present] = await Promise.all([
      listClasses(db), listStudents(db), listTeachers(db), listInvites(db), listAttendanceByDate(db, sunday),
    ]);
    return community(date, classes, students, teachers, invites, present);
  }, [db, date, sunday]));

  // 편집기 폼이나 초안으로 넘기지 않는다. 인쇄 준비를 닫으면 이 상태도 함께 사라진다.
  const [offeringDate, setOfferingDate] = useState(sunday);
  const [inputs, setInputs] = useState(() => OFFERINGS.map(() => ''));
  const [warning, setWarning] = useState('');
  const [ready, setReady] = useState(false);
  const layer = useRef<HTMLDivElement>(null);
  const preview = useRef<HTMLDivElement>(null);
  // 날짜를 바꿀 때 useLoader가 유지하는 이전 주 소식은 인쇄하지 않는다.
  const announcements = news.loading || news.error ? undefined : news.data;
  const loaded = !!(people.data && info.data && announcements);
  const failed = [people, info, news].find((result) => result.error && !result.loading);

  useLayoutEffect(() => {
    const app = document.getElementById('root')!;
    const previous = document.activeElement;
    app.inert = true;
    layer.current?.focus();
    return () => {
      app.inert = false;
      if (previous instanceof HTMLElement) previous.focus({ preventScroll: true });
    };
  }, []);

  useLayoutEffect(() => {
    if (!preview.current) return;
    const root = preview.current;
    const resize = () => {
      const sheet = root.querySelector<HTMLElement>('.' + s.sheet)!;
      root.style.setProperty('--print-scale', String(root.clientWidth / parseFloat(getComputedStyle(sheet).width)));
    };
    const reflow = () => setWarning(fitPages(root));
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(root);
    // 붙여 넣은 이름 때문에 한글 글꼴의 다른 부분이 나중에 내려올 수도 있다.
    document.fonts.addEventListener('loadingdone', reflow);
    return () => {
      observer.disconnect();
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
  }, [loaded, ready, inputs, offeringDate]);

  return createPortal(
    <div ref={layer} className={s.layer} role="dialog" aria-label="인쇄 준비" aria-modal="true" tabIndex={-1}
      onKeyDown={(e) => { if (e.key === 'Escape' && !e.nativeEvent.isComposing) onClose(); }}>
      <Screen title="인쇄 준비" actions={<Button variant="secondary" size="sm" onClick={onClose}>닫기</Button>}>
        <div className={s.work}>
          <div className={s.controls}>
            <Card title="하나님께 드린 예물" tone="work">
              <p className={s.hint}>여기에 적은 이름은 인쇄물에만 들어가고 저장되지 않아요.</p>
              <Field label="예물 날짜" type="date" value={offeringDate} onChange={(e) => setOfferingDate(e.target.value)} />
              <p className={s.hint}>쉼표나 줄바꿈으로 이름을 구분해 붙여 넣으세요.</p>
              {OFFERINGS.map((label, i) => (
                <TextArea key={label} label={label} rows={2} value={inputs[i]} autoComplete="off" spellCheck={false}
                  autoCorrect="off" onChange={(e) => setInputs(inputs.map((text, j) => j === i ? e.target.value : text))} />
              ))}
            </Card>
            {warning && <p role="alert" className={s.warning}>{warning}</p>}
            <p className={s.hint}>용지 A4 가로 · 양면(짧은 쪽으로 넘김) · 여백 없음 · 배율 100%</p>
            <Button block disabled={!ready} onClick={() => window.print()}>인쇄하기</Button>
            <p className={s.hint}>인쇄 창에서 ‘PDF로 저장’을 선택할 수 있어요. 가운데 점선은 인쇄되지 않아요.</p>
          </div>
          {people.data && info.data && announcements ? (
            <div className={s.preview} ref={preview}>
              <Sheet title="바깥 장 · 예배안내와 앞표지">
                <Outer bulletin={bulletin} info={info.data} />
              </Sheet>
              <Sheet title="안쪽 장 · 주일예배와 반별명단">
                <Worship bulletin={bulletin} news={announcements} />
                <CommunityPanel data={people.data} newFriends={newFriends} offerings={inputs.map(offeringNames)} date={offeringDate} />
              </Sheet>
            </div>
          ) : failed ? <LoadError error={failed.error} onRetry={failed.reload} /> : <Loading />}
        </div>
      </Screen>
    </div>,
    document.body,
  );
}
