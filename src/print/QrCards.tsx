import { useRef, useState } from 'react';
import type { ClassDoc, Student, WithId } from '../types';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Select } from '../ui/Field';
import { QrCode } from '../ui/QrCode';
import { PrintLayer, usePrintScale } from './PrintLayer';
import { cardPages } from './qrCardsLayout';
import s from './PrintBulletin.module.css';
import c from './QrCards.module.css';

export default function QrCards({ classes, students, onClose }: {
  classes: WithId<ClassDoc>[]; students: WithId<Student>[]; onClose(): void;
}) {
  const [selected, setSelected] = useState(0);
  const [separate, setSeparate] = useState(true);
  const preview = useRef<HTMLDivElement>(null);
  const pages = cardPages(classes, students, separate, classes[selected - 1]?.id);
  usePrintScale(preview, c.page, pages.length > 0);
  const count = pages.reduce((sum, page) => sum + page.length, 0);

  return (
    <PrintLayer onClose={onClose}>
      <div className={s.controls}>
        <Card title="QR 카드 인쇄" tone="work">
          <Select label="인쇄할 반" value={selected} onChange={(e) => setSelected(Number(e.target.value))}>
            <option value={0}>전체</option>
            {classes.map((group, i) => <option key={group.id} value={i + 1}>{group.name}</option>)}
          </Select>
          <label className={c.check}>
            <input type="checkbox" checked={separate} onChange={(e) => setSeparate(e.target.checked)} />
            반마다 새 쪽에서 시작
          </label>
          <p className={s.hint}>카드는 그 학생만 쓰는 열쇠예요. 잃어버리면 학생 명단에서 '링크 재발급'을 누르고 새 카드를 뽑아 주세요.</p>
        </Card>
        <p role="status">{count ? `학생 ${count}명 · ${pages.length}쪽` : '인쇄할 학생이 없어요.'}</p>
        <p className={s.hint}>용지 A4 세로 · 여백 없음 · 배율 100%</p>
        <Button block disabled={!count} onClick={() => window.print()}>인쇄하기</Button>
      </div>
      <div className={s.preview} ref={preview}>
        {pages.map((cards, i) => (
          <div key={i} className={c.frame}>
            <h2 className={s.caption}>{i + 1}쪽 · {[...new Set(cards.map((card) => card.className))].join(', ')}</h2>
            <div className={c.paper}>
              <section className={c.page} aria-label={`QR 카드 ${i + 1}쪽`}>
                {cards.map(({ id, name, className }) => (
                  <article className={c.card} key={id}>
                    <QrCode id={id} name={name} />
                    <div className={c.info}>
                      <p>명지대학교교회 1416 중등부</p>
                      <strong className={name.length > 6 ? c.long : undefined}><span>{name}</span></strong>
                      <b className={className.length > 10 ? c.longClass : undefined}>{className}</b>
                      <p>휴대폰 카메라로 찍으면 내 화면이 열려요.</p>
                      <p>나만 쓰는 링크예요. 다른 사람에게 보여 주지 마세요.</p>
                    </div>
                  </article>
                ))}
              </section>
            </div>
          </div>
        ))}
      </div>
    </PrintLayer>
  );
}
