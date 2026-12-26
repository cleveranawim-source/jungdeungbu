import { useId, type ReactNode } from 'react';
import type { Announcement, BulletinContent, BulletinMembers, ChurchInfo, Sermon, WithId } from '../types';
import { classLabel, peopleLabel } from '../lib/bulletinDisplay';
import { displayOrder } from '../lib/bulletin';
import { formatBirthday, formatMonthDay } from '../lib/dates';
import { InkArt } from './InkArt';
import { Disclosure } from './Disclosure';
import { Lettering } from './Lettering';
import { AnnouncementList } from './AnnouncementList';
import s from './BulletinView.module.css';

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
  /** members가 null이면 새 친구·생일 구역을 그리지 않아요. */
  members: BulletinMembers | null;
  /** 설교 문서와 주소가 모두 있을 때만 제목을 연결해요. 학생은 말씀 상세, 교사는 생략해요. */
  sermonHref?: string;
  coverLabel?: string;
  coverDescription?: string;
  /** 올해 표어. 있으면 주보 머리에 작게 실어요. */
  motto?: ChurchInfo['motto'];
  information?: ReactNode;
  /** 관리 화면의 미리보기: 제목 단계를 한 칸 내려요. */
  embedded?: boolean;
}

/** 주보 한 장. 종이 주보 순서대로 위에서 아래로 이어져요(넘기지 않아요). */
export function BulletinView({
  bulletin,
  sermon,
  announcements,
  members,
  sermonHref,
  information,
  coverLabel,
  coverDescription,
  motto,
  embedded,
}: BulletinViewProps) {
  const Heading = embedded ? 'h2' : 'h1';
  const Subheading = embedded ? 'h3' : 'h2';
  const Minor = embedded ? 'h4' : 'h3';
  const prefix = useId();
  const id = (name: string) => `${prefix}-${name}`;
  const sermonTitle = bulletin.sermonTitle || sermon?.title || '';
  const scripture = bulletin.scripture || sermon?.scripture || '';
  const { rows } = displayOrder(bulletin.order ?? [], bulletin.scripture ?? '', sermonTitle);
  const hymns = (bulletin.hymns ?? []).filter(Boolean);
  const hasStanding = rows.some((r) => r.standing);
  const opening = bulletin.opening;
  const hasOpening = Boolean(opening?.text || opening?.ref);
  const servers = (bulletin.nextServers ?? []).filter((x) => x.role || x.name);
  const att = bulletin.attendance;
  const hasAttendance = Boolean(att && att.students.total > 0);
  const newFriends = (members?.newFriends ?? []).filter(Boolean);
  const birthdays = (members?.birthdays ?? []).filter(
    (b) => b && b.name && typeof b.date === 'string' && b.date,
  );
  const mottoTitle = motto?.title?.trim();
  const mottoVerse = motto?.verse?.trim();
  const mottoRef = motto?.ref?.trim();
  const lettered = mottoTitle?.replace(/\s/g, '') === '함께지어져가는우리';
  const hasWord = Boolean(sermon?.summary || (sermon && sermonHref));
  const hasOrder = rows.length > 0 || Boolean(bulletin.leader) || hymns.length > 0;
  const hasSide = hasWord || announcements.length > 0;
  const sermonText = (title: string) =>
    sermon && sermonHref ? (
      <a className={s.sermonLink} href={sermonHref}>
        {title}
      </a>
    ) : (
      title
    );

  return (
    <article className={s.sheet} data-bulletin={bulletin.date} data-embedded={embedded || undefined}
      aria-labelledby={id('title')}>
      <header className={s.mast} data-part="cover">
        <div className={s.nameplate}>
          {mottoTitle && (
            <p className={s.motto}>
              <span className={lettered ? 'sr-only' : s.mottoText}>{mottoTitle}</span>
              {lettered && <Lettering />}
              {mottoRef && <small>{mottoRef}</small>}
            </p>
          )}
          <Heading id={id('title')} className={s.issue}>
            <span>{formatMonthDay(bulletin.date)} 주일예배</span>
            {bulletin.issue && <small>{bulletin.issue}</small>}
          </Heading>
        </div>
        {(sermonTitle || scripture) && (
          <div className={s.arrival}>
            {sermonTitle && <strong>{sermonTitle}</strong>}
            {scripture && <p>{scriptureText(scripture)}</p>}
          </div>
        )}
        <div className={s.art}><InkArt scene="cover" priority /></div>
        {hasOpening && (
          <section aria-labelledby={id('opening')} className={s.opening}>
            <Subheading id={id('opening')}>여는 말씀</Subheading>
            <blockquote>
              {opening.text && <p>{opening.text}</p>}
              {opening.ref && <cite>{opening.ref}</cite>}
            </blockquote>
          </section>
        )}
      </header>

      {(hasOrder || hasSide || servers.length > 0 || hasAttendance) && (
      <div className={s.spread} data-side={hasSide || undefined}>
        {hasOrder && (
          <section className={s.part} data-part="order" aria-labelledby={id('order')}>
            <Subheading id={id('order')} className={s.title}>예배 순서</Subheading>
            {(bulletin.leader || hasStanding) && (
              <div className={s.legend}>
                {bulletin.leader && <p>인도: {bulletin.leader}</p>}
                {hasStanding && (
                  <p>
                    <span aria-hidden="true">* 일어서서</span>
                    <span className="sr-only">* 표가 있는 순서에는 함께 일어서요.</span>
                  </p>
                )}
              </div>
            )}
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
                      <td role="cell">
                        {r.type === '봉헌' ? peopleLabel(r.detail) : r.detail}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {hymns.length > 0 && (
              <section className={s.extra} aria-labelledby={id('hymns')}>
                <Minor id={id('hymns')} className={s.minor}>찬양</Minor>
                <ul className={s.hymns}>
                  {hymns.map((h, i) => (
                    <li key={i}>{h}</li>
                  ))}
                </ul>
              </section>
            )}
          </section>
        )}

        {hasSide && (
        <div className={s.side}>
          {hasWord && (
            <section className={s.part} data-part="word" aria-labelledby={id('word')}>
              <Subheading id={id('word')} className={s.title}>오늘 말씀</Subheading>
              <div className={s.wordReading}>
                {sermon?.summary && <p>{sermon.summary}</p>}
                {sermon && sermonHref && <a className={s.sermonLink} href={sermonHref}>말씀 자세히 보기</a>}
              </div>
              <div className={s.band}><InkArt scene="word" /></div>
            </section>
          )}
          {announcements.length > 0 && (
            <section className={s.part} data-part="news" aria-labelledby={id('news')}>
              <Subheading id={id('news')} className={s.title}>이번 주 소식</Subheading>
              <div className={s.notice}>
                <AnnouncementList items={announcements} level={embedded ? 4 : 3} />
              </div>
            </section>
          )}
        </div>
        )}
          {servers.length > 0 && (
            <section className={s.part} data-part="servers" aria-labelledby={id('servers')}>
              <Subheading id={id('servers')} className={s.title}>다음 주 예배위원</Subheading>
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
            <section className={s.part} data-part="attendance" aria-labelledby={id('attendance')}>
              <div>
                <Subheading id={id('attendance')} className={s.title}>지난 주 함께한 인원</Subheading>
                <p className={s.note}>{formatMonthDay(att.sunday)} 주일</p>
                <div className={s.counts}>
                  <p>
                    학생 <strong>{att.students.present}</strong> / {att.students.total}명
                  </p>
                  {att.teachers && (
                    <p>
                      교사 <strong>{att.teachers.present}</strong> / {att.teachers.total}명
                    </p>
                  )}
                </div>
              </div>
              {(att.classes ?? []).length > 0 && (
                <table className={s.classCounts} aria-label="반별 출석">
                  <thead>
                    <tr>
                      <th scope="col">반</th>
                      <th scope="col">함께한 인원</th>
                      <th scope="col">전체 인원</th>
                    </tr>
                  </thead>
                  <tbody>
                    {att.classes.map((c, i) => (
                      <tr key={i}>
                        <th scope="row">{classLabel(c.name)}</th>
                        <td>{c.present}명</td>
                        <td>{c.total}명</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          )}
      </div>
      )}

      {members && (newFriends.length > 0 || birthdays.length > 0) && (
        <section className={s.community} data-part="people" aria-labelledby={id('people')}>
          <div className={s.band}><InkArt scene="welcome" /></div>
          <Subheading id={id('people')} className={s.title}>함께 나누는 소식</Subheading>
          <div className={s.communityParts}>
            {newFriends.length > 0 && (
              <section aria-labelledby={id('friends')}>
                <Minor id={id('friends')} className={s.minor}>새 친구</Minor>
                <p>우리 중등부에 온 걸 환영해요!</p>
                <ul className={s.names}>
                  {newFriends.map((n, i) => (
                    <li key={i}>{n}</li>
                  ))}
                </ul>
              </section>
            )}
            {birthdays.length > 0 && (
              <section aria-labelledby={id('birthdays')}>
                <Minor id={id('birthdays')} className={s.minor}>이번 달 생일</Minor>
                <ul className={s.birthdays}>
                  {birthdays.map((b, i) => (
                    <li key={i}>
                      <span>{b.name}</span>
                      <span>{formatBirthday(b.date)}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        </section>
      )}

      {(information || mottoVerse) && (
        <div className={s.info} data-part="info">
          {mottoVerse && (
            <Disclosure title="올해 표어 말씀" level={embedded ? 3 : 2}>
              <p className={s.verse}>
                {mottoVerse}
                {mottoRef && <cite> {mottoRef}</cite>}
              </p>
            </Disclosure>
          )}
          {information}
        </div>
      )}
      {(coverLabel || coverDescription) && (
        <p className={s.coverMeta}>{coverLabel} {coverDescription}</p>
      )}
    </article>
  );
}
