import type { BulletinContent, ChurchInfo, MemberInfo } from '../types';
import cover from './cover.webp';
import home from './home.webp';
import { ArchMark } from './ArchMark';
import { Lettering } from './Lettering';
import { CHURCH, SELF_CHECK, servantsTables, splitMark, WORSHIP_TIME, type ServantRow } from './layout';
import { Heading, Names, Panel, printedDate } from './Paper';
import s from './PrintBulletin.module.css';

function Guide({ church, members }: { church: ChurchInfo; members: MemberInfo | null }) {
  const { place, churchPhone, etiquette } = church;
  const contacts = [
    ...(churchPhone ? [{ label: '교회 대표', phone: churchPhone }] : []),
    ...(members?.contacts ?? []),
  ];
  const hasPlace = !!(place.name.trim() || place.address.trim());
  const lines = etiquette.map(splitMark);
  const marked = lines.some(({ mark }) => mark);
  return (
    <Panel title="예배안내" className={s.outer}>
      <div className={s.wiHead}>
        <div>
          <div className={s.wiKicker}>{WORSHIP_TIME}</div>
          <h2>1416 중등부 예배안내</h2>
        </div>
        <div className={s.wiArch}><ArchMark /></div>
      </div>
      <div className={s.wiBody}>
        {/* 위: 두 목록. 줄 높이가 같아 가로선이 두 단에서 이어지고, 그림의 밑선은 자기 점검의 마지막 줄에 맞는다. */}
        <div className={s.wiLists}>
          <div className={s.wiCol}>
            <Heading title="예배 에티켓" />
            <ul className={s.guideList}>
              {lines.map(({ mark, text }, i) => (
                <li key={i}>
                  {/* 기호를 적은 줄이 하나라도 있으면 모든 줄에 기호 칸을 두어 글의 시작 자리를 맞춘다 */}
                  <div className={s.guideRow}>{marked && <span className={s.guideMark}>{mark}</span>}<span>{text}</span></div>
                </li>
              ))}
            </ul>
            <div className={s.wiArtCol}><img src={home} alt="" /></div>
          </div>
          <div className={s.wiCol}>
            <Heading title="예배 전 자기 점검" />
            <ul className={s.guideList}>
              {SELF_CHECK.map((line) => (
                <li key={line}><div className={s.guideRow}><span className={s.chkBox} /><span>{line}</span></div></li>
              ))}
            </ul>
          </div>
        </div>
        <div className={s.wiSpacer} />
        {/* 아래: 같은 높이의 두 상자. 제목과 첫 줄이 같은 선에 놓인다. */}
        {(hasPlace || !!contacts.length) && (
          <div className={s.wiInfo}>
            {hasPlace && (
              <div className={s.oneBox + ' ' + s.infoBox}>
                <Heading title="예배장소" />
                <div className={s.placeBody}>
                  {place.name && <div className={s.placeName}>{place.name}</div>}
                  {place.address && <div className={s.placeAddr}>{place.address}</div>}
                </div>
              </div>
            )}
            {!!contacts.length && (
              <div className={s.oneBox + ' ' + s.infoBox}>
                <Heading title="연락처" />
                <ul className={s.contactList}>
                  {contacts.map(({ label, phone }, i) => (
                    <li key={i}><span>{label}</span><span className={s.cTel}>{phone}</span></li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
      <div className={s.panelFooter}>
        <span>{CHURCH}</span><span className={s.pfSub}>함께 지어져 가는 2027</span>
      </div>
    </Panel>
  );
}

/** 직책과 이름의 표. 두 표(섬기는 분들 · 학생임원 및 팀장)가 같은 세 칸 틀을 쓴다. */
function PeopleTable({ rows, className }: { rows: ServantRow[]; className?: string }) {
  return (
    <div className={[s.servantsGrid, className].filter(Boolean).join(' ')}>
      {rows.map(({ wide, cells }, i) => wide ? (
        <div className={s.srvWide} key={i}>
          <span className={s.wideLbl}>{cells[0].role}</span>
          <span className={s.wideVal}><Names items={cells[0].names} /></span>
        </div>
      ) : (
        <div className={s.srvRow} key={i}>
          {cells.map(({ role, names }, j) => (
            <div key={j} className={s.srvCell}>
              <span className={s.pLbl}>{role}</span>
              <span className={s.pVal}>{names.length > 1 ? <Names items={names} /> : names[0]}</span>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

function People({ servants }: Pick<MemberInfo, 'servants'>) {
  const { rows, teams } = servantsTables(servants);
  if (!rows.length && !teams.length) return null;
  return (
    <div className={s.coverPeopleWrap}>
      {!!rows.length && (
        <div className={s.peopleSec}>
          <Heading title="섬기는 분들" />
          <PeopleTable rows={rows} />
        </div>
      )}
      {!!teams.length && (
        <div className={s.peopleSec}>
          <Heading title="학생임원 및 팀장" />
          <PeopleTable rows={teams} className={s.teams} />
        </div>
      )}
    </div>
  );
}

export function Outer({ bulletin, info }: {
  bulletin: Pick<BulletinContent, 'date' | 'issue'>;
  info: { church: ChurchInfo; members: MemberInfo | null };
}) {
  const { motto } = info.church;
  const title = motto.title.trim();
  return (
    <>
      <Guide {...info} />
      <Panel title="앞표지" className={s.outer}>
        <div className={s.coverMeta}>
          <span>{CHURCH}</span>
          <span>
            {bulletin.issue && <><span className={s.cvIssue}>{bulletin.issue}</span> · </>}
            {printedDate(bulletin.date)}
          </span>
        </div>
        <div className={s.coverFlow}>
          <div className={s.mottoBand}>
            {title.replace(/\s/g, '') === '함께지어져가는우리'
              ? <span className={s.coverLettering} aria-label={title} role="img"><Lettering /></span>
              : title || '명지대학교교회 중등부'}
          </div>
          <div className={s.coverArtBig}><img src={cover} alt="" /></div>
          {(motto.verse || motto.ref) && (
            <div className={s.coverVerse}>
              <p>{motto.verse}</p>
              {motto.ref && <span className={s.ref}>{motto.ref}</span>}
            </div>
          )}
          <People servants={info.members?.servants ?? []} />
        </div>
        <div className={s.panelFooter + ' ' + s.coverFooter}>{CHURCH}</div>
      </Panel>
    </>
  );
}
