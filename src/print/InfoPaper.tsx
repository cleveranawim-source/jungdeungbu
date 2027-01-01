import { useLayoutEffect, useRef, useState } from 'react';
import type { PaperView } from '../admin/infoAdminForm';
import type { ChurchInfo, MemberInfo } from '../types';
import { Outer } from './Outer';
import { fitPages } from './Paper';
import { usePrintScale } from './PrintLayer';
import s from './PrintBulletin.module.css';
import p from './InfoPaper.module.css';

export default function InfoPaper({ date, church, members, view }: {
  date: string; church: ChurchInfo; members: MemberInfo; view: PaperView;
}) {
  const scroll = useRef<HTMLDivElement>(null);
  const preview = useRef<HTMLDivElement>(null);
  const [warning, setWarning] = useState('');
  usePrintScale(preview, s.panel);

  useLayoutEffect(() => {
    const el = scroll.current!;
    el.scrollTop = view.edge === 'bottom' ? el.scrollHeight : 0;
  }, [view]);

  useLayoutEffect(() => {
    const root = preview.current!;
    const reflow = () => setWarning(fitPages(root));
    reflow();
    document.fonts.addEventListener('loadingdone', reflow);
    return () => document.fonts.removeEventListener('loadingdone', reflow);
  }, [date, church, members]);

  return (
    <>
      {warning && <p role="alert" className={s.warning}>{warning}</p>}
      <div ref={scroll} className={p.scroll} role="region" aria-label="종이 주보 바깥 장" tabIndex={0}>
        <div ref={preview} className={p.face}>
          <div className={`${s.sheet} ${p[view.face]}`} data-paper>
            <Outer bulletin={{ date, issue: '' }} info={{ church, members }} />
          </div>
        </div>
      </div>
    </>
  );
}
