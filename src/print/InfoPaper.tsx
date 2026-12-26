import { useLayoutEffect, useRef, useState } from 'react';
import type { ChurchInfo, MemberInfo } from '../types';
import { Outer } from './Outer';
import { Sheet, fitPages } from './Paper';
import { usePrintScale } from './PrintLayer';
import s from './PrintBulletin.module.css';

export default function InfoPaper({ date, church, members }: {
  date: string; church: ChurchInfo; members: MemberInfo;
}) {
  const preview = useRef<HTMLDivElement>(null);
  const [warning, setWarning] = useState('');
  usePrintScale(preview, s.sheet);

  useLayoutEffect(() => {
    const root = preview.current!;
    const reflow = () => setWarning(fitPages(root));
    reflow();
    document.fonts.addEventListener('loadingdone', reflow);
    return () => document.fonts.removeEventListener('loadingdone', reflow);
  }, [date, church, members]);

  return (
    <div ref={preview} className={s.preview}>
      {warning && <p role="alert" className={s.warning}>{warning}</p>}
      <Sheet title="종이 주보 바깥 장">
        <Outer bulletin={{ date, issue: '' }} info={{ church, members }} />
      </Sheet>
    </div>
  );
}
