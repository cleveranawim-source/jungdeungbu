import { useCallback, useEffect, useState } from 'react';
import { openHref, teacherHref } from '../app/router';
import { useLoader } from '../app/useLoader';
import { getPrayerReader } from '../data/prayers';
import { db } from '../lib/firebase';
import { Icon } from '../ui/icons';
import { AnnouncementsAdmin } from './AnnouncementsAdmin';
import { BulletinEditor } from './BulletinEditor';
import { ClassesTeachersAdmin } from './ClassesTeachersAdmin';
import { InfoAdmin } from './InfoAdmin';
import { OfferingsAdmin } from './OfferingsAdmin';
import { PrayerInbox } from './PrayerInbox';
import { RejoiceAdmin } from './RejoiceAdmin';
import { RosterAdmin } from './RosterAdmin';
import { SermonEditor } from './SermonEditor';
import { SongsAdmin } from './SongsAdmin';
import { StaffBirthdaysAdmin } from './StaffBirthdaysAdmin';
import { StatsAdmin } from './StatsAdmin';
import { WorshipAdmin } from './WorshipAdmin';
import { ADMIN_SECTIONS, ADMIN_MENU_GROUPS, findAdminSection } from './sections';
import s from './AdminTab.module.css';

export interface AdminTabProps {
  /** `#/t/admin/{sub}` 의 sub. 모르는 값이면 메뉴 */
  sub?: string;
  /** 로그인한 관리자 uid(자기 자신은 내보내지 못하게) */
  myUid: string;
  /** 호칭까지 붙인 내 이름(기도 제목 읽는 사람으로 적어 둘 이름) */
  myName: string;
  /** 이번 주일(yyyy-mm-dd). 주보·설교·광고 편집의 기본 날짜 */
  thisSunday: string;
  /** 내 이름·호칭을 바꿨을 때(화면 위 이름 줄을 새로 그리게) */
  onProfileChanged(): Promise<void>;
}

/** 관리 탭: 메뉴 목록 → 각 화면. 제목(h1)과 「관리 메뉴」로 돌아가는 길은 TeacherApp 의 머리가 그린다. */
export function AdminTab({ sub, myUid, myName, thisSunday, onProfileChanged }: AdminTabProps) {
  const [bulletinDate, setBulletinDate] = useState(thisSunday);
  // 주보 작성의 「드린 예물 적기」로 넘어갈 때만 그 주보에 실릴 주일을 기억한다. 메뉴로 돌아가면 잊는다.
  const [giftDate, setGiftDate] = useState<string | null>(null);
  const section = findAdminSection(sub);
  useEffect(() => { if (!section) setGiftDate(null); }, [section]);
  if (!section) return <AdminMenu myUid={myUid} />;
  return (
    <div className={section.key === 'bulletin' || section.key === 'info' ? s.wide : s.standard}>
      {section.key === 'bulletin' && (
        <BulletinEditor
          myUid={myUid}
          thisSunday={thisSunday}
          initialDate={bulletinDate}
          onDateChange={setBulletinDate}
          onOpenGifts={setGiftDate}
        />
      )}
      {section.key === 'sermon' && <SermonEditor thisSunday={thisSunday} />}
      {section.key === 'announcements' && <AnnouncementsAdmin thisSunday={thisSunday} />}
      {section.key === 'info' && <InfoAdmin thisSunday={thisSunday} />}
      {section.key === 'roster' && <RosterAdmin thisSunday={thisSunday} />}
      {section.key === 'staff' && <StaffBirthdaysAdmin thisSunday={thisSunday} />}
      {section.key === 'attendance' && <StatsAdmin thisSunday={thisSunday} />}
      {section.key === 'offerings' && <OfferingsAdmin myUid={myUid} thisSunday={thisSunday} initialDate={giftDate} />}
      {section.key === 'worship' && <WorshipAdmin myUid={myUid} thisSunday={thisSunday} />}
      {section.key === 'songs' && <SongsAdmin myUid={myUid} />}
      {section.key === 'rejoice' && <RejoiceAdmin myUid={myUid} thisSunday={thisSunday} />}
      {section.key === 'prayers' && <PrayerInbox myUid={myUid} myName={myName} />}
      {section.key === 'classes' && (
        <ClassesTeachersAdmin myUid={myUid} onProfileChanged={onProfileChanged} />
      )}
    </div>
  );
}

function AdminMenu({ myUid }: { myUid: string }) {
  // 「기도 제목」은 읽는 사람에게만, 그리고 아직 아무도 정해지지 않았을 때만 메뉴에 보인다.
  const reader = useLoader(useCallback(() => getPrayerReader(db), []));
  const showPrayers = reader.data !== undefined && (reader.data === null || reader.data.uid === myUid);
  return (
    <nav aria-label="관리 메뉴" className={s.menu} aria-busy={reader.data === undefined && !reader.error}>
      {/* 올린 것이 학생들에게 어떻게 보이는지 보러 가는 길(docs/intent/view-as-student.md). 관리 화면이 아니라 밖으로 나가는 길이라
          묶음 위에 따로 둔다. 돌아올 때는 안내 맨 아래의 「관리자 로그인」: 로그인은 풀리지 않아 바로 들어온다. */}
      <a className={`${s.item} ${s.see}`} href={openHref()}>
        <Icon name="eye" />
        <span className={s.text}>
          <span className={s.label}>학생 화면 보기</span>
          <span className={s.desc}>돌아올 땐 안내 맨 아래 「관리자{'\u00A0'}로그인」을 눌러요</span>
        </span>
        {/* 관리 안의 다른 화면(>)이 아니라 밖으로 나가는 길이라 화살표를 달리 둔다(학생 화면의 길들과 같은 →) */}
        <Icon name="arrow" size={20} />
      </a>
      {ADMIN_MENU_GROUPS.map((group) => (
        <section key={group.title} className={s.group}>
          <header className={s.groupHead}>
            <h2>{group.title}</h2>
            <p>{group.description}</p>
          </header>
          <ul className={s.jobs}>
            {group.keys
              .filter((key) => key !== 'prayers' || showPrayers)
              .flatMap((key) => ADMIN_SECTIONS.filter((x) => x.key === key))
              .map((x) => (
                <li key={x.key}>
                  <a className={s.item} href={teacherHref('admin', x.key)}>
                    <Icon name={x.icon} />
                    <span className={s.text}>
                      <span className={s.label}>{x.label}</span>
                      <span className={s.desc}>{x.desc}</span>
                    </span>
                    <Icon name="chevronRight" size={20} />
                  </a>
                </li>
              ))}
          </ul>
        </section>
      ))}
    </nav>
  );
}
