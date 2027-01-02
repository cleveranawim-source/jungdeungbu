import type { Announcement, BulletinContent } from '../types';
import { displayOrder } from '../lib/bulletin';
import { shiftDateId } from '../lib/dates';
import { OFFERINGS, type BirthdayEntry, type community } from './layout';
import { Heading, Names, Panel, printedDate } from './Paper';
import s from './PrintBulletin.module.css';

type Community = ReturnType<typeof community>;

function Summary({ bulletin }: { bulletin: BulletinContent }) {
  const { date, attendance, nextServers } = bulletin;
  return (
    <div className={s.oneBox + ' ' + s.mergedInfoBox}>
      <div className={s.mibCol}>
        <div className={s.mibTitle}>
          다음 주 예배위원<span className={s.mibDate}>({printedDate(shiftDateId(date, 7)).slice(5)})</span>
        </div>
        <div className={s.mibVal}>
          {nextServers.map(({ role, name }, i) => <div key={i}><span className={s.k}>{role}</span>{name}</div>)}
        </div>
      </div>
      <div className={s.mibCol}>
        <div className={s.mibTitle}>
          지난 주 출석{attendance && <span className={s.mibDate}>({printedDate(attendance.sunday).slice(5)})</span>}
        </div>
        {attendance && (
          <div className={s.mibVal}>
            <div><span className={s.k}>학생</span>{attendance.students.present}/{attendance.students.total}</div>
            {attendance.teachers && (
              <div><span className={s.k}>교사</span>{attendance.teachers.present}/{attendance.teachers.total}</div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export function Worship({ bulletin, news }: { bulletin: BulletinContent; news: Announcement[] }) {
  const { opening, order, scripture, sermonTitle, leader } = bulletin;
  const { rows } = displayOrder(order, scripture, sermonTitle);
  return (
    <Panel title="주일예배" className={s.pInnerL} dense={news.length >= 5}>
      <div className={s.wHead}>
        <h2><span className={s.hl}>주일예배</span></h2>
        <div className={s.wMeta}>*표는 일어서서{leader && ' · 인도: ' + leader}</div>
      </div>
      <div className={s.worshipBlock}>
        {(opening.text || opening.ref) && (
          <div className={s.openingVerse}>
            {opening.text}{opening.ref && <span className={s.ovRef}>({opening.ref})</span>}
          </div>
        )}
        <table className={s.orderTable + ' ' + s.aOrder} aria-label="예배 순서">
          <colgroup><col className={s.c1} /><col className={s.c2} /><col className={s.c3} /></colgroup>
          <thead><tr>
            <th className={s.colType}><span className={s.starSlot} />순서</th>
            <th>제목 · 본문</th><th>맡은 분</th>
          </tr></thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={i} className={row.type.replace(/\s/g, '') === '설교' ? s.isSermon : undefined}>
                <td className={s.colType}>
                  <span className={s.typeWrap}><span className={s.starSlot}>{row.standing && '*'}</span>{row.type}</span>
                </td>
                <td className={s.colTitle}>{row.title}</td>
                <td className={s.colDetail}>{row.detail}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className={s.vSpacer} />
      <div className={s.aNews}>
        <Heading title="알려드려요" sub="이번 주 소식" />
        <ul className={s.newsList}>
          {news.map(({ title, body }, i) => (
            <li className={s.newsItem} key={i}>
              <span className={s.newsNum}>{String(i + 1).padStart(2, '0')}</span>
              <div><span className={s.newsTitle}>{title}</span><div className={s.newsBody}>{body}</div></div>
            </li>
          ))}
        </ul>
      </div>
      <div className={s.vSpacer} />
      <Summary bulletin={bulletin} />
    </Panel>
  );
}

function BirthdayNames({ names }: { names: BirthdayEntry[] }) {
  if (names.length >= 4) {
    const pair = (i: number) => names.slice(i, i + 2).map((n) => n.name).join(', ');
    return (
      <div className={s.ncCompact}>
        <div>{pair(0)}{names.length === 4 && ','}</div>
        <div>{names.length === 4 ? pair(2) : '외 ' + (names.length - 2) + '명'}</div>
      </div>
    );
  }
  // 한 칸에 셋이면 반 표시는 빼지만, 선생님 호칭은 남긴다(학생 이름과 섞여 보이지 않게)
  return names.map(({ name, grade, staff }, i) => (
    <div key={i} className={s.ncName + (names.length === 3 ? ' ' + s.ncTrio : '')}>
      {name}{(names.length < 3 || staff) && grade && <span className={s.ncGrade}>({grade})</span>}
    </div>
  ));
}

function Calendar({ calendar }: Pick<Community, 'calendar'>) {
  const { year, month, cells } = calendar;
  return (
    <div className={s.bdaySec}>
      <Heading title="생일을 축하해요!" sub={year + '년 ' + month + '월'} />
      <div className={s.neatCal + ' ' + s.aCal} role="region" aria-label="생일 달력">
        <div className={s.ncHead}>
          {Array.from('일월화수목금토', (d, i) => (
            <div key={d} className={s.ncDow + (i === 0 ? ' ' + s.ncSun : '')}>{d}</div>
          ))}
        </div>
        <div className={s.ncGrid}>
          {cells.map((cell, i) => (
            <div key={i} className={[
              s.ncCell, cell?.names.length && s.ncBday, i % 7 === 0 && s.ncSun,
              i % 7 === 6 && s.noR, i >= cells.length - 7 && s.noB,
            ].filter(Boolean).join(' ')}>
              {cell && <>
                <div className={s.ncDay}>{cell.day}</div>
                <div className={s.ncNames}><BirthdayNames names={cell.names} /></div>
              </>}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function Roster({ roster, newFriends }: Pick<Community, 'roster'> & { newFriends: string[] }) {
  return (
    <div className={s.rosterSec}>
      <Heading title="반별명단" sub="진한 글씨: 지난주 출석자" />
      <table className={s.rosterTable + ' ' + s.aRoster} aria-label="반별명단">
        <colgroup><col className={s.rc1} /><col className={s.rc2} /><col className={s.rc3} /></colgroup>
        <thead><tr><th>반</th><th>담임 · 부담임</th><th>학생 이름</th></tr></thead>
        <tbody>
          {roster.map(({ name, teachers, students }, i) => (
            <tr key={i}>
              <td className={s.rClass + (/^\d-\d$/.test(name) ? ' ' + s.classNumber : name.length <= 3 ? ' ' + s.classShort : '')}><span>{name}</span></td>
              <td className={s.rTeacher}>
                <Names items={teachers} styles={teachers.map((_, j) => j ? s.tSub : s.tMain)} separator={s.tSep} />
              </td>
              <td className={s.rNames}>
                <Names items={students.map((p) => p.name)} styles={students.map((p) => p.present ? s.stuP : s.stuA)} separator={s.stuSep} />
              </td>
            </tr>
          ))}
          <tr className={s.trNewfriend}>
            <td colSpan={2} className={s.nfCellLabel}>푸른열매(새친구)</td>
            <td className={s.nfCellNames}><Names items={newFriends} /></td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

export function CommunityPanel({ data, newFriends, offerings, date }: {
  data: Community;
  newFriends: string[];
  offerings: string[][];
  date: string;
}) {
  const dense = data.roster.length >= 8 || data.count >= 66 || offerings.some((row) => row.length >= 50);
  return (
    <Panel title="생일·반별명단" className={s.pInnerR} dense={dense}>
      <Calendar calendar={data.calendar} />
      <div className={s.vSpacer} />
      <Roster roster={data.roster} newFriends={newFriends} />
      {offerings.some((row) => row.length > 0) && (
        <>
          <div className={s.vSpacer} />
          <div className={s.oneBox + ' ' + s.offeringBox}>
            <Heading title="하나님께 드린 예물" sub={printedDate(date)} />
            {OFFERINGS.map((label, i) => (
              <div className={s.offRow} key={label}>
                <span className={s.offLabel}>{label}</span>
                <span className={s.offNames}>{offerings[i].join(', ') || '—'}</span>
              </div>
            ))}
          </div>
        </>
      )}
    </Panel>
  );
}
