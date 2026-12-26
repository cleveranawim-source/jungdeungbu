import type { BulletinContent, ChurchInfo, MemberInfo } from '../types';
import cover from '../assets/cover.webp';
import home from '../assets/home.webp';
import { ArchMark } from '../ui/ArchMark';
import { Lettering } from '../ui/Lettering';
import { CHURCH, SELF_CHECK, servantsTables, WORSHIP_TIME } from './layout';
import { Heading, Names, Panel, printedDate } from './Paper';
import s from './PrintBulletin.module.css';

function Guide({ church, members }: { church: ChurchInfo; members: MemberInfo | null }) {
  const { place, churchPhone, etiquette } = church;
  const contacts = [
    ...(churchPhone ? [{ label: '교회 대표', phone: churchPhone }] : []),
    ...(members?.contacts ?? []),
  ];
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
        <div className={s.wiCol}>
          <div className={s.colBlock}>
            <Heading title="예배 에티켓" />
            <ul className={s.cleanList}>{etiquette.map((line, i) => <li key={i}>{line}</li>)}</ul>
          </div>
          <div className={s.wiSpacer} />
          <div className={s.wiArtCol}><img src={home} alt="" /></div>
          <div className={s.wiSpacer} />
          {(place.name.trim() || place.address.trim()) && (
            <div className={s.oneBox + ' ' + s.placeBox}>
              <Heading title="예배장소" />
              <div className={s.placeBody}>
                {place.name && <div className={s.placeName}>{place.name}</div>}
                {place.address && <div className={s.placeAddr}>{place.address}</div>}
              </div>
            </div>
          )}
        </div>
        <div className={s.wiCol}>
          <div className={s.colBlock}>
            <Heading title="예배 전 자기 점검" />
            <ul className={s.cleanList + ' ' + s.checkList}>
              {SELF_CHECK.map((line) => (
                <li key={line}><div className={s.chkRow}><span className={s.chkBox} /><span>{line}</span></div></li>
              ))}
            </ul>
          </div>
          <div className={s.wiSpacer} />
          {!!contacts.length && (
            <div className={s.colBlock + ' ' + s.contactCol}>
              <Heading title="연락처" />
              <ul className={s.contactList}>
                {contacts.map(({ label, phone }, i) => (
                  <li key={i}><span>{label}</span><span className={s.cTel}>{phone}</span></li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
      <div className={s.panelFooter}>
        <span>{CHURCH}</span><span className={s.pfSub}>함께 지어져 가는 2027</span>
      </div>
    </Panel>
  );
}

function People({ servants }: Pick<MemberInfo, 'servants'>) {
  const { rows, columns } = servantsTables(servants);
  if (!rows.length && !columns.length) return null;
  return (
    <div className={s.coverPeopleWrap}>
      {!!rows.length && (
        <div className={s.peopleSec}>
          <Heading title="섬기는 분들" />
          <div className={s.servantsGrid}>
            {rows.map(({ wide, cells }, i) => wide ? (
              <div className={s.srvWide} key={i}>
                <span className={s.wideLbl}>{cells[0].role}</span>
                <span className={s.wideVal}><Names items={cells[0].names} /></span>
              </div>
            ) : (
              <div className={s.srvRow} key={i}>
                {cells.map(({ role, names }, j) => (
                  <div key={j} className={s.srvCell}>
                    <span className={s.pLbl}>{role}</span><span className={s.pVal}>{names[0]}</span>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}
      {!!columns.length && (
        <div className={s.peopleSec}>
          <Heading title="학생임원 및 팀장" />
          <div className={s.teamsGrid}>
            {columns.map(({ role, names }, i) => (
              <div className={s.pRow} key={i}>
                <span className={s.pLbl}>{role}</span>
                <span className={s.pVal}><Names items={names} /></span>
              </div>
            ))}
          </div>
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
