// 주보의 구역들. 종이 주보와 같은 내용을 내용 종류별로 나눈 것이고, 화면(이번 주·소식·우리 반·안내·지난 주보)이 골라 쓴다.
// 글자는 모두 HTML이다. 구역마다 data-part 이름을 달아 어디에 무엇이 실렸는지 시험이 확인한다.
import { createContext, Fragment, useContext, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { OFFERING_KINDS, telHref } from '../lib/bulletin';
import { classLabel, peopleLabel } from '../lib/bulletinDisplay';
import { formatBirthday, formatMonthDay, shiftDateId } from '../lib/dates';
import { splitTitle } from '../lib/korean';
import { SELF_CHECK } from '../lib/worshipGuide';
import { Icon, type IconName } from '../ui/icons';
import { settleItems } from '../ui/motion';
import { groupByGrade, type SheetModel } from './model';
import s from './Sheet.module.css';

/** 구역 제목의 단계. 화면에서는 h2, 다른 화면 안에 끼워 넣는 미리보기에서는 h3. */
const Level = createContext<2 | 3>(2);
export const SheetLevel = Level.Provider;
const TAGS = { 2: ['h2', 'h3'], 3: ['h3', 'h4'] } as const;
function useTags() {
  const [H, Sub] = TAGS[useContext(Level)];
  return { H, Sub };
}

interface PartProps {
  name: string;
  title: ReactNode;
  /** 제목 오른쪽의 짧은 덧말(날짜·범례) */
  aside?: ReactNode;
  className?: string;
  children: ReactNode;
}

/** 제목이 있는 구역 하나. 제목 앞에는 손으로 그은 듯한 짧은 빗금이 붙는다. */
export function Part({ name, title, aside, className, children }: PartProps) {
  const id = useId();
  const { H } = useTags();
  return (
    <section className={[s.part, className].filter(Boolean).join(' ')} data-part={name} aria-labelledby={id}>
      <div className={s.heading} data-row>
        <H id={id}>{title}</H>
        {aside && <span>{aside}</span>}
      </div>
      {children}
    </section>
  );
}

const two = (n: number) => String(n).padStart(2, '0');

/**
 * 쉼표나 가운뎃점으로 이은 사람들(「ㅇㅇㅇ 선생님, ㅇㅇㅇ 선생님」). 한 사람(이름과 호칭)은 한 덩어리로 두고,
 * 줄은 사람 사이에서만 바뀐다: 이름과 「선생님」이 서로 다른 줄로 갈리지 않는다.
 */
function Phrases({ text }: { text?: string | null }) {
  // [사람, 구분, 사람, 구분, …]
  const parts = (text ?? '').split(/\s*([,·])\s*/);
  const people: ReactNode[] = [];
  for (let i = 0; i < parts.length; i += 2) {
    const sep = parts[i + 1];
    if (!parts[i] && !sep) continue;
    people.push(
      <Fragment key={i}>
        <span>{parts[i]}{sep && <i>{sep === ',' ? ',' : ' ·'}</i>}</span>
        {sep && ' '}
      </Fragment>,
    );
  }
  return <span className={s.people}>{people}</span>;
}

/** 이름만 이어 적은 칸(교사·봉헌): 가운뎃점으로 잇는다. 좁은 순서표에서는 한 사람 한 줄. */
const People = ({ value }: { value?: string | null }) => <Phrases text={peopleLabel(value)} />;

/** 제목 옆의 작은 낙서. 처음 보일 때 불꽃이 한 번 튄다. */
function Doodle({ kind, id }: { kind: 'cake' | 'wave'; id: string }) {
  return (
    <svg className={s.doodle} data-draw={`doodle-${kind}:${id}`} width="56" height="38" viewBox="0 0 56 38" fill="none"
      stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d={kind === 'cake'
        ? 'M14 31H43M17 31V19Q17 15 21 15H36Q40 15 40 19V31M17 21q4 6 8 0 4 6 8 0 4 6 7 0M24 15v-5m9 5v-5M24 6l1-3m8 3-1-3'
        : 'M12 26l12-13 14 15-22 5zM18 20l8 11M24 14l1 16M32 12q1-9 9-7M38 18q7-6 11-3M22 8l-3-4'} />
      <path className="sparks" d="M6 12l4 3M14 9l-1-4M46 7l-3 4m3 13 5-2M3 22l4-1" />
    </svg>
  );
}

/** 글자 옆에 화살표가 붙는 큰 단추 모양의 링크. */
export function Action({ href, icon, children, quiet, external }: {
  href: string; icon?: IconName; children: ReactNode; quiet?: boolean; external?: boolean;
}) {
  return (
    <a className={quiet ? s.more : s.action} href={href} data-row
      {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
      {icon && <Icon name={icon} size={20} />}
      {children}
      <Icon name={external ? 'external' : 'arrow'} size={19} />
    </a>
  );
}

// ---------------------------------------------------------------- 이번 주

/** 언제·어디서. 첫 화면 바로 아래에 둔다(처음 온 친구가 가장 먼저 찾는 것). */
export function WhenWhere({ m }: { m: SheetModel }) {
  return (
    <dl className={s.when} data-part="when" data-row>
      <div>
        <Icon name="clock" size={20} />
        <dt>언제</dt>
        <dd>{m.worshipTime}</dd>
      </div>
      {(m.placeName || m.placeAddress) && (
        <div>
          <Icon name="place" size={20} />
          <dt>어디서</dt>
          <dd>{m.placeName || m.placeAddress}</dd>
        </div>
      )}
    </dl>
  );
}

/** 오늘 말씀: 제목과 본문, 그리고 이어 읽는 길. */
export function TodayWord({ m, label = '오늘 말씀' }: { m: SheetModel; label?: string }) {
  const id = useId();
  const { H } = useTags();
  if (!m.hasWord) return null;
  return (
    <section className={s.today} data-part="word" aria-labelledby={id} data-row>
      <H id={id} className={s.kicker}>{label}</H>
      {m.sermonTitle && <p className={s.wordTitle}>{m.sermonTitle}</p>}
      {m.scripture && <p className={s.wordRef}>{m.scripture}</p>}
      {m.summary && <p className={s.wordSummary}>{m.summary}</p>}
      {m.sermonHref && <Action href={m.sermonHref} icon="sermon">{label} 읽기</Action>}
    </section>
  );
}

/** 예배 순서. 일어서는 순서에는 ＊, 설교 줄에는 형광펜을 긋는다. */
export function Order({ m }: { m: SheetModel }) {
  if (!m.hasOrder && !m.opening) return null;
  return (
    <Part name="order" title="예배 순서" className={s.order}
      aside={m.hasStanding ? (
        <span className={s.legend}>
          <b aria-hidden="true">＊</b>
          <span aria-hidden="true">일어서서</span>
          <span className="sr-only">＊ 표가 있는 순서에는 함께 일어서요.</span>
        </span>
      ) : undefined}>
      {m.leader && <p className={s.leader} data-row>인도 <strong>{m.leader}</strong></p>}
      {m.opening && (
        <blockquote className={s.opening} data-part="opening" data-row>
          {m.opening.text && <p>{m.opening.text}</p>}
          {m.opening.ref && <cite>{m.opening.ref}</cite>}
        </blockquote>
      )}
      {m.rows.length > 0 && (
        <table className={s.table} aria-label="예배 순서">
          <thead>
            <tr>
              <th scope="col">순서</th>
              <th scope="col">제목</th>
              <th scope="col">담당</th>
            </tr>
          </thead>
          <tbody>
            {m.rows.map((r, i) => {
              const preach = r.from === 'sermon' || r.type.replace(/\s/g, '') === '설교';
              return (
                <tr key={i} className={preach ? s.preach : undefined} data-source={r.from}
                  {...(preach ? { 'data-draw': `preach:${m.date}` } : { 'data-row': '' })}>
                  <th scope="row">
                    {r.standing && <span className="sr-only">일어서서 </span>}
                    {r.type}
                    {r.standing && <b data-standing-mark aria-hidden="true"> ＊</b>}
                  </th>
                  <td>
                    {preach && m.sermonHref && r.title
                      ? <a href={m.sermonHref}>{r.title}</a>
                      : r.title}
                  </td>
                  <td>{r.type === '봉헌' ? <People value={r.detail} /> : <Phrases text={r.detail} />}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {m.hymns.length > 0 && (
        <div className={s.hymns} data-row>
          <p>찬양</p>
          <ul aria-label="찬양">
            {m.hymns.map((h, i) => <li key={i}>{h}</li>)}
          </ul>
        </div>
      )}
    </Part>
  );
}

/** 이번 주 소식의 제목만 먼저. 자세한 글은 「소식」에 있다. */
export function NewsPreview({ m, href }: { m: SheetModel; href: string }) {
  if (m.announcements.length === 0) return null;
  const shown = m.announcements.slice(0, 3);
  const rest = m.announcements.length - shown.length;
  return (
    <Part name="news-preview" title="이번 주 소식">
      <ol className={s.preview}>
        {shown.map((a, i) => (
          <li key={a.id} data-row><span aria-hidden="true">{two(i + 1)}</span>{a.title}</li>
        ))}
      </ol>
      <Action href={href} quiet>{rest > 0 ? `소식 ${rest}개 더 보기` : '소식 자세히 보기'}</Action>
    </Part>
  );
}

export function NextServers({ m }: { m: SheetModel }) {
  if (m.servers.length === 0) return null;
  return (
    <Part name="servers" title="다음 주 예배위원" aside={formatMonthDay(shiftDateId(m.date, 7))}>
      <dl className={s.pairs}>
        {m.servers.map((x, i) => (
          <div key={i} data-row>
            <dt>{x.role}</dt>
            <dd><People value={x.name} /></dd>
          </div>
        ))}
      </dl>
    </Part>
  );
}

// ---------------------------------------------------------------- 소식

export function Articles({ m, aside }: { m: SheetModel; aside?: string }) {
  const { Sub } = useTags();
  if (m.announcements.length === 0) return null;
  return (
    <Part name="news" title="알려드려요" aside={aside} className={s.articles}>
      {m.announcements.map((a, i) => (
        <article key={a.id} data-row>
          <b aria-hidden="true">{two(i + 1)}</b>
          <div>
            <Sub>{a.title}</Sub>
            {a.body && <p>{a.body}</p>}
          </div>
        </article>
      ))}
    </Part>
  );
}

/** 선생님은 이름 아래에 호칭을 작게 둔다("한가람 선생님"). 학생 이름은 그대로. */
function BirthdayName({ name }: { name: string }) {
  const [main, title] = splitTitle(name);
  return title ? <>{main} <small>{title}</small></> : <>{name}</>;
}

export function Birthdays({ m }: { m: SheetModel }) {
  if (m.birthdays.length === 0) return null;
  return (
    <Part name="birthdays" title={`${Number(m.date.slice(5, 7))}월 생일`}
      aside={<><span className="sr-only">생일을 축하해요!</span><Doodle kind="cake" id={m.date} /></>}>
      <ul className={s.birthday}>
        {m.birthdays.map((b, i) => (
          <li key={i} data-row><span>{formatBirthday(b.date)}</span><BirthdayName name={b.name} /></li>
        ))}
      </ul>
    </Part>
  );
}

/** 새 친구(종이 주보의 「푸른열매」). 제목 옆에서 작은 폭죽이 한 번 터진다. */
export function NewFriends({ m }: { m: SheetModel }) {
  if (m.newFriends.length === 0) return null;
  return (
    <Part name="newfriends" title="새 친구" aside={<>푸른열매<Doodle kind="wave" id={m.date} /></>}>
      <p className={s.welcome}>반가워요, 환영해요!</p>
      <ul className={s.friends} aria-label="새 친구">
        {m.newFriends.map((n, i) => <li key={i} data-row>{n}</li>)}
      </ul>
    </Part>
  );
}

// ---------------------------------------------------------------- 우리 반

/** 지난주 함께한 인원. 화면에 들어오면 숫자가 세어 올라간다(방문마다 한 번). */
export function Attendance({ m }: { m: SheetModel }) {
  const id = useId();
  const { H } = useTags();
  const att = m.attendance;
  if (!att) return null;
  return (
    <section className={s.totalBox} data-part="attendance" aria-labelledby={id} data-row>
      <div>
        <H id={id}>지난주 함께한 인원</H>
        <p>{formatMonthDay(att.sunday)} 주일 · 학생 {att.students.total}명 가운데</p>
        {att.teachers && <p>교사 {att.teachers.present} / {att.teachers.total}명</p>}
      </div>
      <strong>
        <span data-count={att.students.present} data-count-key={`att:${m.date}`}>{att.students.present}</span>명
      </strong>
    </section>
  );
}

const CLASS_KEY = 'jd-class';
function rememberedClass(): string | null {
  try { return localStorage.getItem(CLASS_KEY); } catch { return null; }
}

/**
 * 반별 명단. 학년을 고르고 반을 고르면 그 반 친구들이 보인다(고른 반은 이 기기가 기억한다 — 반 이름만).
 * all = 모든 반을 아래로 이어 보인다(지난 주보·미리보기처럼 전체를 확인하는 화면).
 */
export function Roster({ m, all }: { m: SheetModel; all?: boolean }) {
  const roster = m.roster;
  const grades = groupByGrade(roster);
  // 반 이름으로 기억한다: 명단이 화면보다 늦게 도착해도, 반 순서가 바뀌어도 고른 반이 열린다
  const [picked, setPicked] = useState(rememberedClass);
  const list = useRef<HTMLUListElement>(null);
  const moved = useRef(false);
  const current = Math.max(0, roster.findIndex((c) => c.name === picked));
  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    if (list.current) settleItems(Array.from(list.current.children));
  }, [current]);
  if (roster.length === 0) return null;

  const lastWeek = !m.rosterSunday || m.rosterSunday === shiftDateId(m.date, -7);
  const when = lastWeek ? '지난주' : formatMonthDay(m.rosterSunday!);
  const choose = (index: number) => {
    // 처음부터 열려 있던 반을 눌러도 「우리 반」으로 기억한다
    try { localStorage.setItem(CLASS_KEY, roster[index].name); } catch { /* 기억하지 못해도 고르는 데는 문제없다 */ }
    if (index === current) return;
    moved.current = true;
    setPicked(roster[index].name);
  };

  const klass = (index: number, withName: boolean) => {
    const c = roster[index];
    const present = c.students.filter((p) => p.present).length;
    return (
      <div key={index} className={s.klass} data-class>
        {withName && <p className={s.klassName}>{classLabel(c.name)}</p>}
        {c.teachers.length > 0 && (
          <p className={s.teachers}>선생님 <strong>{c.teachers.join(' · ')}</strong></p>
        )}
        {c.students.length > 0 ? (
          <ul className={s.students} ref={withName ? undefined : list} aria-label={`${classLabel(c.name)} 학생`}>
            {c.students.map((p, j) => (
              <li key={j} data-present={p.present || undefined}>
                {p.present ? <strong>{p.name}</strong> : p.name}
                {p.present && <span className="sr-only"> 출석</span>}
              </li>
            ))}
          </ul>
        ) : <p className={s.none}>아직 명단이 없어요</p>}
        {c.students.length > 0 && (
          <p className={s.total}>{when} <strong>{present}명</strong> / {c.students.length}명</p>
        )}
      </div>
    );
  };

  const grade = grades?.find((g) => g.classes.some((c) => c.index === current)) ?? grades?.[0];
  return (
    <Part name="roster" title="반별 명단"
      aside={<>진한 이름: {lastWeek ? '지난 주' : when} 출석</>}>
      {m.rosterSunday && (
        <p className="sr-only">{formatMonthDay(m.rosterSunday)} 주일에 출석한 학생은 이름 뒤에 「출석」이라고 읽어요.</p>
      )}
      {all ? roster.map((_, i) => klass(i, true)) : (
        <>
          {grades && grade ? (
            <>
              {grades.length > 1 && (
                <div className={s.grades} role="group" aria-label="학년">
                  {grades.map((g) => (
                    <button key={g.grade} type="button" aria-pressed={g === grade} onClick={() => choose(g.classes[0].index)}>
                      {g.grade}학년
                    </button>
                  ))}
                </div>
              )}
              <div className={s.rooms} role="group" aria-label="반">
                {grade.classes.map((c) => (
                  <button key={c.index} type="button" aria-pressed={c.index === current} onClick={() => choose(c.index)}>
                    {grades.length > 1 ? `${c.room}반` : classLabel(roster[c.index].name)}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <div className={`${s.rooms} ${s.wrap}`} role="group" aria-label="반">
              {roster.map((c, i) => (
                <button key={i} type="button" aria-pressed={i === current} onClick={() => choose(i)}>{classLabel(c.name)}</button>
              ))}
            </div>
          )}
          {klass(current, false)}
        </>
      )}
    </Part>
  );
}

/** 명단이 실리지 않은 예전 주보: 반별 인원만. */
export function ClassCounts({ m }: { m: SheetModel }) {
  if (m.classCounts.length === 0 || !m.attendance) return null;
  return (
    <Part name="counts" title="반별 출석" aside={formatMonthDay(m.attendance.sunday)}>
      <table className={`${s.table} ${s.counts}`} aria-label="반별 출석">
        <thead>
          <tr>
            <th scope="col">반</th>
            <th scope="col">함께한 인원</th>
            <th scope="col">전체 인원</th>
          </tr>
        </thead>
        <tbody>
          {m.classCounts.map((c, i) => (
            <tr key={i} data-row>
              <th scope="row">{classLabel(c.name)}</th>
              <td>{c.present}명</td>
              <td>{c.total}명</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Part>
  );
}

/** 하나님께 드린 예물: 이름만 싣는다. 금액은 어디에도 없다. */
export function Gifts({ m }: { m: SheetModel }) {
  const { Sub } = useTags();
  const offerings = m.offerings;
  if (!offerings) return null;
  return (
    <Part name="offerings" title="하나님께 드린 예물" aside={formatMonthDay(offerings.sunday)}>
      {OFFERING_KINDS.map(({ key, label }) => (
        <div key={key} className={s.gift} data-row>
          <Sub>{label}</Sub>
          {offerings[key].length > 0
            ? (
              <ul aria-label={label}>
                {offerings[key].map((n, i, all) => (
                  // 보이지 않는 쉼표: 글자로 옮겨 적거나 읽을 때 이름이 서로 붙지 않는다
                  <li key={i}>{n}{i < all.length - 1 && <span className="sr-only">, </span>}</li>
                ))}
              </ul>
            )
            : <p>—</p>}
        </div>
      ))}
    </Part>
  );
}

/** duo = 두 칸으로(직분은 작게, 이름은 굵게): 짧은 줄이 길게 이어질 때 쓴다 */
function Roles({ name, title, rows, duo }: { name: string; title: string; rows: { role: string; names: string }[]; duo?: boolean }) {
  if (rows.length === 0) return null;
  return (
    <Part name={name} title={title}>
      <dl className={duo ? s.duo : `${s.pairs} ${s.roles}`}>
        {rows.map((x, i) => (
          <div key={i} data-row>
            <dt>{x.role}</dt>
            <dd>{x.role === '교사' ? <People value={x.names} /> : <Phrases text={x.names} />}</dd>
          </div>
        ))}
      </dl>
    </Part>
  );
}
export const Servants = ({ m }: { m: SheetModel }) => <Roles name="servants" title="섬기는 분들" rows={m.servants} />;
export const Teams = ({ m }: { m: SheetModel }) => <Roles name="teams" title="학생임원 및 팀장" rows={m.teams} duo />;

// ---------------------------------------------------------------- 안내

/** 올해 표어와 말씀. */
export function Motto({ m }: { m: SheetModel }) {
  const id = useId();
  const { H } = useTags();
  const { title, subtitle, verse, ref } = m.motto;
  if (!title && !verse) return null;
  return (
    <section className={s.theme} data-part="motto" aria-labelledby={id} data-row>
      {subtitle && <p className={s.kicker}>{subtitle}</p>}
      <H id={id}>{title || '올해의 말씀'}</H>
      {(verse || ref) && (
        <blockquote>
          {verse && <p>{verse}</p>}
          {ref && <cite>{ref}</cite>}
        </blockquote>
      )}
    </section>
  );
}

export function Place({ m }: { m: SheetModel }) {
  return (
    <Part name="place" title="예배 시간과 장소">
      <dl className={`${s.when} ${s.inside}`} data-row>
        <div>
          <Icon name="clock" size={20} />
          <dt>언제</dt>
          <dd>{m.worshipTime}</dd>
        </div>
        {(m.placeName || m.placeAddress) && (
          <div>
            <Icon name="place" size={20} />
            <dt>어디서</dt>
            <dd>
              {m.placeName || m.placeAddress}
              {m.placeName && m.placeAddress && <small>{m.placeAddress}</small>}
            </dd>
          </div>
        )}
      </dl>
      {m.mapUrl && <Action href={m.mapUrl} icon="place" quiet external>지도 열기</Action>}
    </Part>
  );
}

export function Etiquette({ m }: { m: SheetModel }) {
  if (m.etiquette.length === 0) return null;
  return (
    <Part name="etiquette" title="예배 에티켓">
      <ol className={s.numbered}>
        {m.etiquette.map((line, i) => <li key={i} data-row><b aria-hidden="true">{two(i + 1)}</b>{line}</li>)}
      </ol>
    </Part>
  );
}

export function SelfCheck() {
  return (
    <Part name="selfcheck" title="예배 전 자기 점검">
      <ul className={s.checks}>
        {SELF_CHECK.map((line) => <li key={line} data-row><span aria-hidden="true" />{line}</li>)}
      </ul>
    </Part>
  );
}

export function Contacts({ m }: { m: SheetModel }) {
  if (m.contacts.length === 0) return null;
  return (
    <Part name="contacts" title="연락처">
      <ul className={s.tels}>
        {m.contacts.map((c, i) => {
          const href = c.phone ? telHref(c.phone) : null;
          return (
            <li key={i} data-row>
              <span>{c.label}</span>
              {c.phone && (href
                ? <a href={href}><Icon name="phone" size={17} />{c.phone}</a>
                : <strong>{c.phone}</strong>)}
            </li>
          );
        })}
      </ul>
    </Part>
  );
}

/** 목록에서 다른 화면으로 가는 줄(지난 주보·지난 말씀). */
export function LinkRows({ rows, label }: {
  /** note = 셋째 줄(말씀 한 줄 요약 등, 두 줄까지) */
  rows: { href: string; icon: IconName; title: ReactNode; meta?: ReactNode; note?: ReactNode }[]; label?: string;
}) {
  return (
    <ul className={s.olds} aria-label={label}>
      {rows.map((row) => (
        <li key={row.href} data-row>
          <a href={row.href}>
            <Icon name={row.icon} size={20} />
            <span className={s.oldText}>
              <strong>{row.title}</strong>
              {row.meta && <span>{row.meta}</span>}
              {row.note && <span className={s.oldNote}>{row.note}</span>}
            </span>
            <Icon name="chevronRight" size={19} />
          </a>
        </li>
      ))}
    </ul>
  );
}
