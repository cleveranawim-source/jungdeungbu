import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { BULLETIN_BRAND } from '../app/brand';
import type { Announcement, ChurchInfo, MemberInfo, Sermon, WithId } from '../types';
import { BulletinView } from '../ui/BulletinView';
import { hasInfoContent } from '../lib/bulletin';
import { InfoCard } from '../ui/InfoCard';
import { Disclosure } from '../ui/Disclosure';
import type { readForm } from './bulletinEditorForm';
import s from './BulletinEditor.module.css';
export function BulletinPreview({
  date,
  read,
  sermon,
  announcements,
  info,
}: {
  date: string;
  read: ReturnType<typeof readForm>;
  sermon: Sermon | null;
  announcements: WithId<Announcement>[];
  info?: { church: ChurchInfo; members: MemberInfo | null };
}) {
  const [open, setOpen] = useState(() => window.matchMedia('(min-width: 1100px)').matches);
  const [focusOnOpen, setFocusOnOpen] = useState(false);
  useEffect(() => {
    // 열기를 누른 그 렌더에만 초점을 요청한다. 이후 입력 오류가 풀릴 때 편집 초점을 빼앗지 않는다.
    if (focusOnOpen) setFocusOnOpen(false);
  }, [focusOnOpen]);
  const reader = useRef<HTMLDivElement>(null);
  // 머리와 범위 선택의 실제 높이, 고정되기 전후 위치를 반영한다. 세로 스크롤은 주보 본문에만 둔다.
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
  const [publicPreview, setPublicPreview] = useState(false);
  return (
    <div className={s.reviewPanel}>
      <Disclosure title="게시 전 미리보기" level={2} open={open} onOpenChange={expanded => {
        setFocusOnOpen(expanded);
        setOpen(expanded);
      }}>
        {open && (read.errors ? (
          <p>미리보기 전에 출석 인원과 생일을 확인해 주세요.</p>
        ) : (
          <>
            <fieldset className={s.previewChoice}>
              <legend>미리보기 범위</legend>
              <label>
                <input
                  type="radio"
                  name="preview"
                  checked={!publicPreview}
                  onChange={() => setPublicPreview(false)}
                />
                개인 링크 화면
              </label>
              <label>
                <input
                  type="radio"
                  name="preview"
                  checked={publicPreview}
                  onChange={() => setPublicPreview(true)}
                />
                공개 안내만
              </label>
            </fieldset>
            <div className={s.previewRead} ref={reader}>
              <BulletinView
                embedded focusOnOpen={focusOnOpen}
                information={info && hasInfoContent(info.church, publicPreview ? null : info.members)
                  ? <InfoCard info={info.church} members={publicPreview ? null : info.members} /> : undefined}
                bulletin={{ date, ...read.doc }}
                sermon={sermon}
                members={publicPreview ? null : read.members}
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
