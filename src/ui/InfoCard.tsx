import type { ChurchInfo, MemberInfo } from '../types';
import { peopleLabel } from '../lib/bulletinDisplay';
import { hasInfoContent } from '../lib/bulletin';
import { groupServants } from '../lib/servants';
import { PlaceInfo, PhoneLink } from './PlaceInfo';
import { Disclosure } from './Disclosure';
import s from './InfoCard.module.css';

/**
 * 개인 안내는 준비된 members 에서만 그려요. 공개 안내만으로도 완결된 구성이에요.
 * 주보 머리에 표어를 이미 실었으면 showMotto 를 끄고, 남는 내용이 없으면 아무것도 그리지 않아요.
 */
export function InfoCard({ info, members, showMotto = true }: { info: ChurchInfo; members: MemberInfo | null; showMotto?: boolean }) {
  const { motto } = info;
  const hasMotto = showMotto && Boolean(motto.title || motto.subtitle || motto.verse);
  const { people, teams } = groupServants(members?.servants ?? []);
  const servants = [...people, ...teams];
  const contacts = (members?.contacts ?? []).filter((c) => c && (c.label || c.phone));
  const etiquette = (info.etiquette ?? []).filter(Boolean);
  if (!hasInfoContent(showMotto ? info : { ...info, motto: { title: '', subtitle: '', verse: '', ref: '' } }, members)) return null;
  return (
    <section className={s.card} id="church-info" tabIndex={-1} aria-labelledby="info-heading">
      <h2 className={s.heading} id="info-heading">
        중등부 안내
      </h2>
      {hasMotto && (
        <div className={s.mottoPanel}>
          <div className={s.mottoCopy}>
            {motto.title && <p className={s.motto}>{motto.title}</p>}
            {motto.subtitle && <p className={s.subtitle}>{motto.subtitle}</p>}
          </div>
          {motto.verse?.trim() && (
            <Disclosure title="올해 표어 말씀" tone="cover">
              <p className={s.verse}>
                {motto.verse}
                {motto.ref && <span className={s.ref}> ({motto.ref})</span>}
              </p>
            </Disclosure>
          )}
        </div>
      )}
      <div className={s.body}>
        <PlaceInfo info={info} />
        {etiquette.length > 0 && (
          <Disclosure title="예배 에티켓">
            <ul className={s.bullets}>
              {etiquette.map((e, i) => (
                <li key={i}>{e}</li>
              ))}
            </ul>
          </Disclosure>
        )}
        {servants.length > 0 && (
          <Disclosure title="섬기는 분들" defaultOpen>
            <dl className={s.pairs}>
              {servants.map((x, i) => (
                <div key={i}>
                  <dt>{x.role}</dt>
                  <dd>{x.role === '교사' ? peopleLabel(x.names) : x.names}</dd>
                </div>
              ))}
            </dl>
          </Disclosure>
        )}
        {contacts.length > 0 && (
          <Disclosure title="선생님 연락처" defaultOpen>
            <dl className={s.pairs}>
              {contacts.map((c, i) => (
                <div key={i}>
                  <dt>{c.label}</dt>
                  <dd>{c.phone && <PhoneLink phone={c.phone} />}</dd>
                </div>
              ))}
            </dl>
          </Disclosure>
        )}
      </div>
    </section>
  );
}
