import { useLayoutEffect, useRef, useState } from 'react';
import { BULLETIN_BRAND } from '../app/brand';
import type { Announcement, ChurchInfo, MemberInfo, PublicOfferings, Sermon, WithId } from '../types';
import { BulletinView } from '../ui/BulletinView';
import { Disclosure } from '../ui/Disclosure';
import type { readForm } from './bulletinEditorForm';
import s from './BulletinEditor.module.css';
export function BulletinPreview({
  date,
  read,
  offerings,
  sermon,
  announcements,
  info,
}: {
  date: string;
  read: ReturnType<typeof readForm>;
  /** 게시할 때 함께 실릴 「하나님께 드린 예물」(지난주일에 적어 둔 명단) */
  offerings: PublicOfferings | null;
  sermon: Sermon | null;
  announcements: WithId<Announcement>[];
  info?: { church: ChurchInfo; members: MemberInfo | null };
}) {
  const [open, setOpen] = useState(() => window.matchMedia('(min-width: 1100px)').matches);
  const reader = useRef<HTMLDivElement>(null);
  // 머리의 실제 높이, 고정되기 전후 위치를 반영한다. 세로 스크롤은 주보 본문에만 둔다.
  useLayoutEffect(() => {
    const el = reader.current;
    if (!el) return;
    const section = el.closest('section')!;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      // 본문 아래의 관리 줄과 안쪽 여백도 실제 크기로 뺀다.
      const below = section.getBoundingClientRect().bottom - rect.bottom;
      const used = Math.ceil(Math.max(rect.top, 0) + below);
      el.style.setProperty('--preview-surround', `${used}px`);
    };
    const resize = new ResizeObserver(measure);
    resize.observe(section);
    window.addEventListener('scroll', measure);
    window.addEventListener('resize', measure);
    measure();
    return () => {
      resize.disconnect();
      window.removeEventListener('scroll', measure);
      window.removeEventListener('resize', measure);
    };
  }, [open, read.errors]);
  return (
    <div className={s.reviewPanel}>
      <Disclosure title="좁은 미리보기" level={2} open={open} onOpenChange={setOpen}>
        {open && (read.errors ? (
          <p>미리보기 전에 출석 인원과 생일을 확인해 주세요.</p>
        ) : (
          <>
            <div className={s.previewRead} ref={reader}>
              <BulletinView
                embedded
                church={info?.church}
                memberInfo={info?.members}
                bulletin={{ date, ...read.doc }}
                sermon={sermon}
                members={{ ...read.members, offerings }}
                announcements={announcements}
                coverLabel={BULLETIN_BRAND.label}
                coverDescription={BULLETIN_BRAND.description}
              />
            </div>
          </>
        ))}
      </Disclosure>
    </div>
  );
}
