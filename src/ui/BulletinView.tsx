import { useId, type ReactNode } from 'react';
import type { bulletinStoryRoute } from '../app/storyOrigin';
import type { Announcement, BulletinContent, BulletinMembers, Sermon, WithId } from '../types';
import { classLabel, peopleLabel } from '../lib/bulletinDisplay';
import { displayOrder } from '../lib/bulletin';
import { formatBirthday, formatMonthDay } from '../lib/dates';
import { Atlas, Chapel, Pine } from './Atlas';
import { StoryReader, type StoryPage } from './StoryReader';
import { AnnouncementList } from './AnnouncementList';
import s from './BulletinView.module.css';

// 장·절은 한 덩어리로 줄을 바꾸고 긴 자유 입력은 그대로 흐르게 둔다.
function scriptureText(value?: string | null) {
  if (!value) return null;
  return value
    .split(/((?:\d+(?:장\s*|:))?\d+절?\s*[-~–—]\s*(?:\d+(?:장\s*|:))?\d+절?|\d+(?:장\s*|:)\d+절?)/g)
    .map((part, index) =>
      index % 2 ? (
        <span className={s.range} key={index}>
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
      title: formatMonthDay(bulletin.date) + '\n주일예배',
      content: (
        <>
          <p className={s.coverMeta}>
            {coverLabel} {bulletin.issue}
          </p>
          {coverDescription && <p className={s.coverDescription}>{coverDescription}</p>}
          {hasOpening && (
            <section aria-labelledby={id('opening')} className={s.opening}>
              <Subheading id={id('opening')}>여는 말씀</Subheading>
              <blockquote>
                {opening.text && <p>{opening.text}</p>}
                {opening.ref && <cite>{opening.ref}</cite>}
              </blockquote>
            </section>
          )}
          <div className={s.coverArt}>
            <Atlas scene="cover" />
          </div>
          {(sermonTitle || bulletin.scripture) && (
            <div className={s.arrival}>
              {sermonTitle && <strong>{sermonTitle}</strong>}
              {bulletin.scripture && <p>{scriptureText(bulletin.scripture)}</p>}
            </div>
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
          {bulletin.leader && <p className={s.leaderName}>인도: {bulletin.leader}</p>}
          {rows.length > 0 && (
            <table role="table" className={s.order} aria-label="예배 순서">
              <thead role="rowgroup">
                <tr role="row">
                  <th role="columnheader" scope="col">순서</th>
                  <th role="columnheader" scope="col">내용</th>
                  <th role="columnheader" scope="col">맡은 사람</th>
                </tr>
              </thead>
              <tbody role="rowgroup">
                {rows.map((r, i) => (
                  <tr key={i} role="row">
                    <th scope="row" role="rowheader">
                      <span aria-hidden="true" className={s.stop}>{String(i + 1).padStart(2, '0')}</span>
                      {r.standing && (
                        <>
                          <span className={s.star} data-standing-mark aria-hidden="true">
                            *{' '}
                          </span>
                          <span className="sr-only">일어서서 </span>
                        </>
                      )}
                      {r.type}
                    </th>
                    <td role="cell">
                      {r.from === 'sermon'
                        ? sermonText(r.title)
                        : r.from === 'scripture' || r.type === '성경봉독'
                          ? scriptureText(r.title)
                          : r.title}
                    </td>
                    <td role="cell" className={s.who}>
                      {r.type === '봉헌' ? peopleLabel(r.detail) : r.detail}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {hasStanding && <p className={s.note}>* 표가 있는 순서에는 함께 일어서요.</p>}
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
        <div className={s.word}>
          <div className={s.wordTitle}>
            {(bulletin.scripture || sermon?.scripture) && <p>{scriptureText(bulletin.scripture || sermon?.scripture)}</p>}
            {sermonTitle && <Subheading>{sermonTitle}</Subheading>}
          </div>
          <div className={s.hills}><Atlas scene="sunset" /></div>
          <div className={s.wordReading}>
            {sermon?.summary && <p className={s.summary}>{sermon.summary}</p>}
            {sermon && sermonHref && <a className={s.sermonLink} href={sermonHref}>말씀 자세히 보기</a>}
          </div>
        </div>
      ),
    });
  if (announcements.length)
    pages.push({
      key: 'news',
      title: '이번 주 소식',
      content: (
        <>
          <div className={s.notice}>
            <AnnouncementList items={announcements} dates level={embedded ? 3 : 2} />
          </div>
          <svg className={s.meadow} aria-hidden="true" viewBox="0 0 320 84">
            <path d="M-4 69q67-32 136-13t192-11v45H-4" fill="var(--map-field)" />
            <Pine x={46} y={61} scale={0.75} />
            <Pine x={63} y={64} scale={0.5} />
            <Pine x={273} y={57} scale={1} />
          </svg>
        </>
      ),
    });
  if (servers.length)
    pages.push({
      key: 'servers',
      title: '다음 주 예배위원',
      content: (
        <div className={s.servers}>
          <div className={s.bridge}><Atlas scene="bridge" /></div>
            <dl className={s.pairs}>
              {servers.map((x, i) => (
                <div key={i}>
                  <dt>{x.role}</dt>
                  <dd>{peopleLabel(x.name)}</dd>
                </div>
              ))}
            </dl>
        </div>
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
          <div className={s.bank}><Atlas scene="bank" /></div>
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
          <div className={s.courtyard}><Atlas scene="courtyard" /></div>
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
          <svg className={s.destination} viewBox="-64 -92 132 123" aria-hidden="true">
            <Chapel x={0} y={0} />
          </svg>
          {information}
        </>
      ),
    });
  return (
    <StoryReader
      key={bulletin.date}
      pages={pages}
      label={formatMonthDay(bulletin.date) + ' 주일 주보'}
      embedded={embedded}
      focusOnOpen={focusOnOpen}
      showDraft={showDraft}
      route={route}
    />
  );
}
