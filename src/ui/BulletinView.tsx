import { useId, type ReactNode } from 'react';
import type { bulletinStoryRoute } from '../app/storyOrigin';
import type { Announcement, BulletinContent, BulletinMembers, Sermon, WithId } from '../types';
import { classLabel, peopleLabel } from '../lib/bulletinDisplay';
import { displayOrder } from '../lib/bulletin';
import { formatBirthday, formatMonthDay } from '../lib/dates';
import { InkArt } from './InkArt';
import { StoryReader, type StoryPage } from './StoryReader';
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
  information?: ReactNode;
  embedded?: boolean;
  focusOnOpen?: boolean;
  showDraft?: boolean;
  route?: ReturnType<typeof bulletinStoryRoute>;
}

export function BulletinView({
  bulletin,
  sermon,
  announcements,
  members,
  sermonHref,
  information,
  coverLabel,
  coverDescription,
  embedded,
  focusOnOpen,
  showDraft,
  route,
}: BulletinViewProps) {
  const Subheading = embedded ? 'h3' : 'h2';
  const prefix = useId();
  const id = (name: string) => `${prefix}-${name}`;
  const sermonTitle = bulletin.sermonTitle || sermon?.title || '';
  const { rows } = displayOrder(bulletin.order ?? [], bulletin.scripture ?? '', sermonTitle);
  const hymns = (bulletin.hymns ?? []).filter(Boolean);
  const hasStanding = rows.some((r) => r.standing);
  const opening = bulletin.opening;
  const hasOpening = Boolean(opening?.text || opening?.ref);
  const servers = (bulletin.nextServers ?? []).filter((x) => x.role || x.name);
  const att = bulletin.attendance;
  const newFriends = (members?.newFriends ?? []).filter(Boolean);
  const birthdays = (members?.birthdays ?? []).filter(
    (b) => b && b.name && typeof b.date === 'string' && b.date,
  );
  const sermonText = (title: string) =>
    sermon && sermonHref ? (
      <a className={s.sermonLink} href={sermonHref}>
        {title}
      </a>
    ) : (
      title
    );

  const pages: StoryPage[] = [
    {
      key: 'cover',
      title: [formatMonthDay(bulletin.date) + ' 주일예배', bulletin.issue].filter(Boolean).join('　·　'),
      content: (
        <>
          {(sermonTitle || bulletin.scripture) && (
            <div className={s.arrival}>
              {sermonTitle && <strong>{sermonTitle}</strong>}
              {bulletin.scripture && <p>{scriptureText(bulletin.scripture)}</p>}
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
          {(coverLabel || coverDescription) && (
            <p className={s.coverMeta}>{coverLabel} {coverDescription}</p>
          )}
        </>
      ),
    },
  ];
  if (rows.length || bulletin.leader || hymns.length)
    pages.push({
      key: 'order',
      title: '예배 순서',
      content: (
        <>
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
              <Subheading id={id('hymns')}>찬양</Subheading>
              <ul className={s.hymns}>
                {hymns.map((h, i) => (
                  <li key={i}>{h}</li>
                ))}
              </ul>
            </section>
          )}
        </>
      ),
    });
  if (
    sermonTitle ||
    bulletin.scripture ||
    sermon?.scripture ||
    sermon?.summary ||
    (sermon && sermonHref)
  )
    pages.push({
      key: 'word',
      title: '오늘 말씀',
      content: (
        <>
          <div className={s.arrival}>
            {sermonTitle && <Subheading>{sermonTitle}</Subheading>}
            {(bulletin.scripture || sermon?.scripture) && <p>{scriptureText(bulletin.scripture || sermon?.scripture)}</p>}
          </div>
          <div className={s.wordReading}>
            {sermon?.summary && <p>{sermon.summary}</p>}
            {sermon && sermonHref && <a className={s.sermonLink} href={sermonHref}>말씀 자세히 보기</a>}
          </div>
          <div className={s.art}><InkArt scene="word" /></div>
        </>
      ),
    });
  if (announcements.length)
    pages.push({
      key: 'news',
      title: '이번 주 소식',
      content: (
        <>
          <div className={s.notice}>
            <AnnouncementList items={announcements} level={embedded ? 3 : 2} />
          </div>
          <div className={s.art}><InkArt scene="news" /></div>
        </>
      ),
    });
  if (servers.length)
    pages.push({
      key: 'servers',
      title: '다음 주 예배위원',
      content: (
        <>
          <div className={s.art}><InkArt scene="teacher" /></div>
          <dl className={s.pairs}>
            {servers.map((x, i) => (
              <div key={i}>
                <dt>{x.role}</dt>
                <dd>{peopleLabel(x.name)}</dd>
              </div>
            ))}
          </dl>
        </>
      ),
    });
  if (att && att.students.total > 0)
    pages.push({
      key: 'attendance',
      title: '지난 주 함께한 인원',
      content: (
        <>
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
          <div className={s.art}><InkArt scene="home" /></div>
          {(att.classes ?? []).length > 0 && (
            <div className={s.classRoute}>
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
            </div>
          )}
        </>
      ),
    });
  if (members && (newFriends.length || birthdays.length))
    pages.push({
      key: 'people',
      title: '함께 나누는 소식',
      content: (
        <div className={s.community}>
          <div className={s.banner}><InkArt scene="news" /></div>
          {newFriends.length > 0 && (
            <section className={s.communityPart} aria-labelledby={id('new')}>
              <Subheading id={id('new')}>새 친구</Subheading>
              <p>우리 중등부에 온 걸 환영해요!</p>
              <ul className={s.names}>
                {newFriends.map((n, i) => (
                  <li key={i}>{n}</li>
                ))}
              </ul>
            </section>
          )}
          {birthdays.length > 0 && (
            <section className={s.communityPart} aria-labelledby={id('birthdays')}>
              <Subheading id={id('birthdays')}>이번 달 생일</Subheading>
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
      ),
    });
  if (information)
    pages.push({
      key: 'info',
      title: '안내',
      content: (
        <>
          <div className={s.banner}><InkArt scene="teacher" /></div>
          {information}
        </>
      ),
    });
  return (
    <StoryReader
      key={bulletin.date}
      date={bulletin.date}
      pages={pages}
      label={formatMonthDay(bulletin.date) + ' 주일 주보'}
      embedded={embedded}
      focusOnOpen={focusOnOpen}
      showDraft={showDraft}
      route={route}
    />
  );
}
