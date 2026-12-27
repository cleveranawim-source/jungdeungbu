import { useId, type CSSProperties, type ReactNode } from 'react';
import type {
  Announcement, BulletinContent, BulletinMembers, ChurchInfo, MemberInfo, Sermon, WithId,
} from '../types';
import { classLabel, peopleLabel } from '../lib/bulletinDisplay';
import { displayOrder, hasOfferingNames, OFFERING_KINDS, safeHttpUrl } from '../lib/bulletin';
import { formatBirthday, formatMonthDay, shiftDateId } from '../lib/dates';
import { groupServants, wideRows } from '../lib/servants';
import { SELF_CHECK, WORSHIP_TIME } from '../lib/worshipGuide';
import { AnnouncementList } from './AnnouncementList';
import { InkArt } from './InkArt';
import { Icon } from './icons';
import { Lettering } from './Lettering';
import { LinkButton } from './Button';
import { PhoneLink } from './PlaceInfo';
import { useFacePager } from './useFacePager';
import s from './BulletinView.module.css';

/** 종이 주보의 네 면. 이름과 순서는 인쇄용 주보(src/print)의 면 이름과 같다. */
export const BULLETIN_FACES = [
  { key: 'cover', label: '앞표지' },
  { key: 'worship', label: '주일예배' },
  { key: 'people', label: '생일·반별명단' },
  { key: 'guide', label: '예배안내' },
] as const;

// 장·절은 한 덩어리로 줄을 바꾸고 긴 자유 입력은 그대로 흐르게 둔다.
function scriptureText(value?: string | null) {
  if (!value) return null;
  return value
    .split(/((?:\d+(?:[장편]\s*|:))?\d+절?\s*[-~–—]\s*(?:\d+(?:[장편]\s*|:))?\d+절?|\d+(?:[장편]\s*|:)\d+절?)/g)
    .map((part, index) =>
      index % 2 ? (
        <span className={s.range} data-wide={part.length > 15 || undefined} key={index}>
          {part}
        </span>
      ) : (
        part
      ),
    );
}

export interface BulletinViewProps {
  bulletin: BulletinContent;
  sermon: Sermon | null;
  announcements: WithId<Announcement>[];
  /** 새 친구·생일·반별 명단·드린 예물. null 이면(아직 못 읽었거나 없는 주보) 3면에 출석 숫자만 남는다. */
  members: BulletinMembers | null;
  /** 설교 문서와 주소가 모두 있을 때만 제목을 연결해요. */
  sermonHref?: string;
  /** 표어·예배 에티켓·예배장소·교회 번호(누구나 읽는 안내) */
  church?: ChurchInfo;
  /** 섬기는 분들·연락처 */
  memberInfo?: MemberInfo | null;
  coverLabel?: string;
  coverDescription?: string;
  /** 관리 화면의 미리보기: 넘기지 않고 네 면을 아래로 이어 보이고, 제목 단계를 한 칸 내려요. */
  embedded?: boolean;
  /** 처음 펼칠 면(0~3). 다른 화면에 다녀왔을 때 읽던 면으로 돌아오게 부르는 쪽이 기억해 둔다. */
  face?: number;
  onFaceChange?(index: number): void;
}

/**
 * 주보 한 부. 종이 주보와 같은 네 면(앞표지 → 주일예배 → 생일·반별명단 → 예배안내)을 옆으로 넘겨 본다.
 * 글자는 휴대폰 크기 그대로다(종이를 줄인 그림이 아니다).
 */
export function BulletinView({
  bulletin,
  sermon,
  announcements,
  members,
  sermonHref,
  church,
  memberInfo,
  coverLabel,
  coverDescription,
  embedded,
  face = 0,
  onFaceChange,
}: BulletinViewProps) {
  const Heading = embedded ? 'h2' : 'h1';
  const FaceTitle = embedded ? 'h3' : 'h2';
  const Sub = embedded ? 'h4' : 'h3';
  const prefix = useId();
  const id = (name: string) => `${prefix}-${name}`;
  const paged = !embedded;
  const { pager, index, height, go } = useFacePager({
    count: BULLETIN_FACES.length, enabled: paged, initial: face, onChange: onFaceChange,
  });

  // ---------- 1면 앞표지 ----------
  const motto = church?.motto;
  const mottoTitle = motto?.title?.trim();
  const mottoVerse = motto?.verse?.trim();
  const mottoRef = motto?.ref?.trim();
  const lettered = mottoTitle?.replace(/\s/g, '') === '함께지어져가는우리';

  // ---------- 2면 주일예배 ----------
  // 주보에 적지 않았으면 그 주 설교 문서의 제목·본문을 쓴다
  const sermonTitle = bulletin.sermonTitle || sermon?.title || '';
  const scripture = bulletin.scripture || sermon?.scripture || '';
  const { rows, showsScripture, showsSermon } = displayOrder(bulletin.order ?? [], scripture, sermonTitle);
  // 순서표에 설교·성경봉독 줄이 아예 없어 실리지 못한 제목·본문은 「오늘 말씀」에 적는다(주보 어디에도 없는 일이 없게).
  // 그 줄에 제목을 직접 적어 둔 주보는 순서표에 이미 있으므로 되풀이하지 않는다.
  const titled = (name: string) => rows.some((r) => r.type.replace(/\s/g, '') === name && r.title.trim());
  const wordTitle = showsSermon || titled('설교') ? '' : sermonTitle.trim();
  const wordRef = showsScripture || titled('성경봉독') ? '' : scripture.trim();
  const hymns = (bulletin.hymns ?? []).filter(Boolean);
  const hasStanding = rows.some((r) => r.standing);
  const opening = bulletin.opening;
  const hasOpening = Boolean(opening?.text || opening?.ref);
  const servers = (bulletin.nextServers ?? []).filter((x) => x.role || x.name);
  const att = bulletin.attendance;
  const hasAttendance = Boolean(att && att.students.total > 0);
  const hasWord = Boolean(sermon?.summary || (sermon && sermonHref) || wordTitle || wordRef);
  const hasOrder = rows.length > 0 || Boolean(bulletin.leader) || hymns.length > 0;
  const sermonText = (title: string) =>
    sermon && sermonHref ? <a className={s.sermonLink} href={sermonHref}>{title}</a> : title;

  // ---------- 3면 생일·반별명단 ----------
  const newFriends = (members?.newFriends ?? []).filter(Boolean);
  const birthdays = (members?.birthdays ?? []).filter(
    (b) => b && b.name && typeof b.date === 'string' && b.date,
  );
  const roster = (members?.roster?.classes ?? []).filter((c) => c && c.name);
  const rosterSunday = members?.roster?.sunday;
  const offerings = hasOfferingNames(members?.offerings) ? members!.offerings! : null;
  const classCounts = roster.length === 0 && att && hasAttendance ? (att.classes ?? []) : [];
  const hasRoster = roster.length > 0 || newFriends.length > 0;
  const hasPeople = birthdays.length > 0 || roster.length > 0 || classCounts.length > 0
    || newFriends.length > 0 || offerings !== null;

  // ---------- 4면 예배안내 ----------
  const etiquette = (church?.etiquette ?? []).filter(Boolean);
  const contacts = [
    ...(church?.churchPhone ? [{ label: '교회 대표', phone: church.churchPhone }] : []),
    ...(memberInfo?.contacts ?? []).filter((c) => c && (c.label || c.phone)),
  ];
  const { people: servants, teams } = groupServants(memberInfo?.servants ?? []);
  // 이름이 여럿이거나 긴 줄(교사, 팀장 둘 등)은 두 칸을 모두 쓰고, 한 사람인 줄은 둘씩 나란히 접는다
  const many = (names: string) => /[,·/]/.test(names);
  const servantWide = wideRows(servants.map((x) => x.names.length > 9 || many(x.names) || x.role.length > 3 || x.role === '교사'));
  const teamLong = teams.map((x) => x.names.length > 6 || many(x.names) || x.role.length > 4);
  const teamWide = wideRows(teamLong);
  const [worshipOrg, worshipTime] = WORSHIP_TIME.split(' · ');
  const mapUrl = church ? safeHttpUrl(church.place.mapUrl) : null;
  const hasPlace = Boolean(church && (church.place.name || church.place.address || mapUrl));

  const faces: ReactNode[] = [
    // 1면
    <>
      <div className={s.coverMetaRow}>
        <span>{coverLabel}</span>
        {bulletin.issue && <span>{bulletin.issue}</span>}
      </div>
      <div className={s.coverFlow}>
        <p id={id('cover')} className={s.coverDate} data-face-title tabIndex={-1}>{formatMonthDay(bulletin.date)} 주일예배</p>
        {mottoTitle ? (
          <p className={s.motto}>
            <span className={lettered ? 'sr-only' : s.mottoText}>{mottoTitle}</span>
            {lettered && <Lettering />}
          </p>
        ) : (
          <p className={s.motto}><span className={s.mottoText}>{coverLabel}</span></p>
        )}
        <div className={s.art}>
          <InkArt scene="cover" priority />
          {/* 첫 화면에서 「넘기는 종이」라는 것을 알린다(옆으로 밀어도, 눌러도 넘어간다) */}
          {paged && (
            <button type="button" className={s.peek} onClick={() => go(1, true)}>
              넘겨 보기 <Icon name="chevronRight" size={18} />
            </button>
          )}
        </div>
        {(mottoVerse || mottoRef) && (
          <blockquote className={s.coverVerse}>
            {mottoVerse && <p>{mottoVerse}</p>}
            {mottoRef && <cite>{mottoRef}</cite>}
          </blockquote>
        )}
      </div>
    </>,

    // 2면
    <>
      <header className={s.faceHead}>
        <FaceTitle id={id('worship')} className={s.title} data-face-title tabIndex={-1}>주일예배</FaceTitle>
        {(bulletin.leader || hasStanding) && (
          <div className={s.legend}>
            {hasStanding && (
              <p>
                <span aria-hidden="true">* 표는 일어서서</span>
                <span className="sr-only">* 표가 있는 순서에는 함께 일어서요.</span>
              </p>
            )}
            {bulletin.leader && <p>인도: {bulletin.leader}</p>}
          </div>
        )}
      </header>
      {hasOpening && (
        <section aria-labelledby={id('opening')} className={s.opening} data-part="opening">
          <Sub id={id('opening')}>여는 말씀</Sub>
          <blockquote>
            {opening.text && <p>{opening.text}</p>}
            {opening.ref && <cite>{opening.ref}</cite>}
          </blockquote>
        </section>
      )}
      {hasOrder && (
        <section className={s.part} data-part="order" aria-labelledby={id('order')}>
          <Sub id={id('order')} className="sr-only">예배 순서</Sub>
          {rows.length > 0 && (
            <table role="table" className={s.order} aria-label="예배 순서">
              <colgroup><col /><col className={s.middle} /><col /></colgroup>
              <thead role="rowgroup" className="sr-only">
                <tr role="row">
                  <th role="columnheader" scope="col">순서</th>
                  <th role="columnheader" scope="col">내용</th>
                  <th role="columnheader" scope="col">맡은 사람</th>
                </tr>
              </thead>
              <tbody role="rowgroup">
                {rows.map((r, i) => (
                  <tr key={i} role="row" data-source={r.from}>
                    <th scope="row" role="rowheader">
                      {r.standing && <span className="sr-only">일어서서 </span>}
                      {r.type}
                      {r.standing && <span className={s.star} data-standing-mark aria-hidden="true"> *</span>}
                    </th>
                    <td role="cell">
                      {r.from === 'sermon'
                        ? sermonText(r.title)
                        : r.from === 'scripture' || r.type === '성경봉독'
                          ? scriptureText(r.title)
                          : r.title}
                    </td>
                    <td role="cell">{r.type === '봉헌' ? peopleLabel(r.detail) : r.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {hymns.length > 0 && (
            <div className={s.extra}>
              <p className={s.minor}>찬양</p>
              <ul className={s.hymns} aria-label="찬양">
                {hymns.map((h, i) => <li key={i}>{h}</li>)}
              </ul>
            </div>
          )}
        </section>
      )}
      {hasWord && (
        <section className={`${s.part} ${s.wordCard}`} data-part="word" aria-labelledby={id('word')}>
          <div className={s.wordArt}><InkArt scene="word" /></div>
          <Sub id={id('word')} className={s.subtitle}>오늘 말씀</Sub>
          <div className={s.wordReading}>
            {(wordTitle || wordRef) && (
              <p className={s.wordHead}>
                {wordTitle && <strong>{wordTitle}</strong>}
                {wordRef && <span>{scriptureText(wordRef)}</span>}
              </p>
            )}
            {sermon?.summary && <p>{sermon.summary}</p>}
            {sermon && sermonHref && <a className={s.sermonLink} href={sermonHref}>말씀 자세히 보기</a>}
          </div>
        </section>
      )}
      {announcements.length > 0 && (
        <section className={s.part} data-part="news" aria-labelledby={id('news')}>
          <Sub id={id('news')} className={s.subtitle}>알려드려요 <small>이번 주 소식</small></Sub>
          <div className={s.notice}>
            <AnnouncementList items={announcements} level={embedded ? 5 : 4} />
          </div>
        </section>
      )}
      {(servers.length > 0 || hasAttendance) && (
        <div className={s.summary}>
          {servers.length > 0 && (
            <section data-part="servers" aria-labelledby={id('servers')}>
              <Sub id={id('servers')} className={s.minor}>다음 주 예배위원</Sub>
              <dl className={s.pairs}>
                {servers.map((x, i) => (
                  <div key={i}>
                    <dt>{x.role}</dt>
                    <dd>{peopleLabel(x.name)}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}
          {att && hasAttendance && (
            <section data-part="attendance" aria-labelledby={id('attendance')}>
              <Sub id={id('attendance')} className={s.minor}>
                지난 주 출석 <small>{formatMonthDay(att.sunday)}</small>
              </Sub>
              <dl className={s.pairs}>
                <div>
                  <dt>학생</dt>
                  <dd className={s.tally}><strong>{att.students.present}</strong> / {att.students.total}명</dd>
                </div>
                {att.teachers && (
                  <div>
                    <dt>교사</dt>
                    <dd className={s.tally}><strong>{att.teachers.present}</strong> / {att.teachers.total}명</dd>
                  </div>
                )}
              </dl>
            </section>
          )}
        </div>
      )}
    </>,

    // 3면
    <>
      <header className={s.faceHead}>
        <FaceTitle id={id('people')} className={s.title} data-face-title tabIndex={-1}>생일·반별명단</FaceTitle>
      </header>
      {!hasPeople && <p className={s.blank}>이 주보에는 생일과 명단이 실리지 않았어요.</p>}
      {birthdays.length > 0 && (
        <section className={s.part} data-part="birthdays" aria-labelledby={id('birthdays')}>
          <Sub id={id('birthdays')} className={s.subtitle}>
            생일을 축하해요! <small>{Number(bulletin.date.slice(5, 7))}월</small>
          </Sub>
          <ul className={s.birthdays}>
            {birthdays.map((b, i) => (
              <li key={i}>
                <span className={s.bDay}>{formatBirthday(b.date)}</span>
                <span>{b.name}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {hasRoster && (
        <section className={s.part} data-part="roster" aria-labelledby={id('roster')}>
          <Sub id={id('roster')} className={s.subtitle}>
            반별명단{roster.length > 0 && (
              <small>진한 글씨: {rosterSunday === shiftDateId(bulletin.date, -7) || !rosterSunday
                ? '지난주' : formatMonthDay(rosterSunday)} 출석자</small>
            )}
          </Sub>
          {roster.length > 0 && rosterSunday && (
            <p className="sr-only">{formatMonthDay(rosterSunday)} 주일에 출석한 학생은 이름 뒤에 「출석」이라고 읽어요.</p>
          )}
          <ul className={s.roster}>
            {roster.map((c, i) => (
              <li key={i} className={s.klass}>
                <div className={s.klassHead}>
                  <strong>{classLabel(c.name)}</strong>
                  {c.teachers.length > 0 && <span>{c.teachers.join(' · ')}</span>}
                </div>
                {c.students.length > 0 ? (
                  <ul className={s.students} aria-label={`${classLabel(c.name)} 학생`}>
                    {c.students.map((p, j) => (
                      <li key={j} data-present={p.present || undefined}>
                        {p.name}{p.present && <span className="sr-only"> 출석</span>}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className={s.none}>—</p>
                )}
              </li>
            ))}
            {newFriends.length > 0 && (
              <li className={`${s.klass} ${s.newFriends}`}>
                <div className={s.klassHead}><strong>푸른열매</strong><span>(새친구)</span></div>
                <ul className={s.students} aria-label="새 친구">
                  {newFriends.map((n, i) => <li key={i} data-present>{n}</li>)}
                </ul>
              </li>
            )}
          </ul>
        </section>
      )}
      {/* 빈 의자 그림(새 친구에게 내주는 자리)은 명단 바로 아래에 둔다 */}
      {hasRoster && <div className={s.band}><InkArt scene="welcome" /></div>}
      {classCounts.length > 0 && att && (
        <section className={s.part} data-part="counts" aria-labelledby={id('counts')}>
          <Sub id={id('counts')} className={s.subtitle}>
            반별 출석 <small>{formatMonthDay(att.sunday)}</small>
          </Sub>
          <table className={s.classCounts} aria-label="반별 출석">
            <thead>
              <tr>
                <th scope="col">반</th>
                <th scope="col">함께한 인원</th>
                <th scope="col">전체 인원</th>
              </tr>
            </thead>
            <tbody>
              {classCounts.map((c, i) => (
                <tr key={i}>
                  <th scope="row">{classLabel(c.name)}</th>
                  <td>{c.present}명</td>
                  <td>{c.total}명</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
      {offerings && (
        <section className={s.part} data-part="offerings" aria-labelledby={id('offerings')}>
          <Sub id={id('offerings')} className={s.subtitle}>
            하나님께 드린 예물 <small>{formatMonthDay(offerings.sunday)}</small>
          </Sub>
          <dl className={s.offerings}>
            {OFFERING_KINDS.map(({ key, label }) => (
              <div key={key}>
                <dt>{label}</dt>
                <dd>{offerings[key].length > 0 ? offerings[key].join(', ') : '—'}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
      {hasPeople && !hasRoster && <div className={s.band}><InkArt scene="welcome" /></div>}
    </>,

    // 4면
    <>
      <header className={s.guideHead}>
        <div className={s.guideText}>
          <FaceTitle id={id('guide')} className={s.title} data-face-title tabIndex={-1}>예배안내</FaceTitle>
          <p className={s.when}>
            <span>{worshipOrg}</span>
            <strong>{worshipTime}</strong>
          </p>
        </div>
        <div className={s.guideArt}><InkArt scene="home" /></div>
      </header>
      {etiquette.length > 0 && (
        <section className={s.part} data-part="etiquette" aria-labelledby={id('etiquette')}>
          <Sub id={id('etiquette')} className={s.subtitle}>예배 에티켓</Sub>
          <ul className={s.bullets}>
            {etiquette.map((line, i) => <li key={i}>{line}</li>)}
          </ul>
        </section>
      )}
      {church && hasPlace && (
        <section className={`${s.part} ${s.place}`} data-part="place" aria-labelledby={id('place')}>
          <Sub id={id('place')} className={s.subtitle}>예배장소</Sub>
          {church.place.name && <p className={s.placeName}>{church.place.name}</p>}
          {church.place.address && <p className={s.placeAddress}>{church.place.address}</p>}
          {mapUrl && (
            <p className={s.placeMap}>
              <LinkButton href={mapUrl} variant="secondary" size="sm" target="_blank" rel="noopener noreferrer">
                지도 보기
              </LinkButton>
            </p>
          )}
        </section>
      )}
      <section className={`${s.part} ${s.selfcheck}`} data-part="selfcheck" aria-labelledby={id('selfcheck')}>
        <Sub id={id('selfcheck')} className={s.subtitle}>예배 전 자기 점검</Sub>
        <ul className={s.checks}>
          {SELF_CHECK.map((line) => (
            <li key={line}><span className={s.box} aria-hidden="true" />{line}</li>
          ))}
        </ul>
      </section>
      {contacts.length > 0 && (
        <section className={s.part} data-part="contacts" aria-labelledby={id('contacts')}>
          <Sub id={id('contacts')} className={s.subtitle}>연락처</Sub>
          <dl className={`${s.pairs} ${s.contacts}`}>
            {contacts.map((c, i) => (
              <div key={i}>
                <dt>{c.label}</dt>
                <dd>{c.phone && <PhoneLink phone={c.phone} />}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
      {servants.length > 0 && (
        <section className={s.part} data-part="servants" aria-labelledby={id('servants')}>
          <Sub id={id('servants')} className={s.subtitle}>섬기는 분들</Sub>
          <dl className={`${s.pairs} ${s.twoUp} ${s.roles}`}>
            {servants.map((x, i) => {
              const names = x.role === '교사' ? peopleLabel(x.names) : x.names;
              // 여러 이름은 이름 단위로만 줄을 바꾼다(가운뎃점이 줄 끝이나 줄 머리에 혼자 남지 않게)
              const run = names.split(' · ');
              return (
                <div key={i} data-wide={servantWide[i] || undefined}>
                  <dt>{x.role}</dt>
                  <dd className={run.length > 2 ? s.nameRun : undefined}>
                    {run.length > 2 ? run.map((name, j) => <span key={j}>{name}{j < run.length - 1 && ', '}</span>) : names}
                  </dd>
                </div>
              );
            })}
          </dl>
        </section>
      )}
      {teams.length > 0 && (
        <section className={s.part} data-part="teams" aria-labelledby={id('teams')}>
          <Sub id={id('teams')} className={s.subtitle}>학생임원 및 팀장</Sub>
          <dl className={`${s.pairs} ${s.twoUp} ${s.roles} ${s.teams}`}>
            {teams.map((x, i) => (
              // long = 이름이 여럿인 줄(직책 칸을 넓힌다), odd = 짝이 없어 한 줄을 다 쓰는 줄(위 줄들과 이름 자리를 맞춘다)
              <div key={i} data-wide={teamWide[i] ? (teamLong[i] ? 'long' : 'odd') : undefined}>
                <dt>{x.role}</dt>
                <dd>{x.names}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
      {(coverLabel || coverDescription) && (
        <p className={s.coverMeta}>{coverLabel} {coverDescription}</p>
      )}
    </>,
  ];

  const labelled = [id('cover'), id('worship'), id('people'), id('guide')];

  return (
    <article className={s.sheet} data-bulletin={bulletin.date} data-embedded={embedded || undefined}
      data-paged={paged || undefined} aria-labelledby={id('title')}>
      {/* 화면 제목은 어느 면을 펼쳐도 읽히게 넘기는 종이 밖에 둔다(다른 면은 inert 라 읽히지 않는다) */}
      <Heading id={id('title')} className="sr-only">{formatMonthDay(bulletin.date)} 주일예배 주보</Heading>
      {paged && (
        <nav className={s.faces} aria-label="주보 면">
          <ol>
            {BULLETIN_FACES.map((f, i) => (
              <li key={f.key}>
                <button type="button" aria-current={i === index ? 'true' : undefined} onClick={() => go(i)}>
                  <span className={s.faceNo}>{i + 1}<span className="sr-only">면 </span></span>
                  <span className={s.faceName}>{f.label}</span>
                </button>
              </li>
            ))}
          </ol>
        </nav>
      )}
      <div className={s.pager} ref={pager}
        style={height ? ({ height, '--face-h': `${height}px` } as CSSProperties) : undefined}>
        {BULLETIN_FACES.map((f, i) => (
          <section key={f.key} className={s.face} data-face={f.key} aria-labelledby={labelled[i]}
            inert={paged && i !== index}>
            {faces[i]}
            {paged && (
              <div className={s.turn}>
                {i > 0 ? (
                  <button type="button" onClick={() => go(i - 1, true)}>
                    <Icon name="chevronLeft" size={20} />
                    <span><small>앞 면</small>{BULLETIN_FACES[i - 1].label}</span>
                  </button>
                ) : <span />}
                {i < BULLETIN_FACES.length - 1 && (
                  <button type="button" data-next onClick={() => go(i + 1, true)}>
                    <span><small>다음 면</small>{BULLETIN_FACES[i + 1].label}</span>
                    <Icon name="chevronRight" size={20} />
                  </button>
                )}
              </div>
            )}
          </section>
        ))}
      </div>
    </article>
  );
}
