import { Fragment, type ReactNode } from 'react';
import { lineStarts, servantWidths } from './layout';
import s from './PrintBulletin.module.css';

export const printedDate = (date: string) => date.replaceAll('-', '.');

export function Sheet({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      <h2 className={s.caption}>{title}</h2>
      <div className={s.frame}>
        <section className={s.sheet} data-paper aria-label={title}>{children}</section>
      </div>
    </>
  );
}

export function Panel({ title, className, dense, children }: {
  title: string; className: string; dense?: boolean; children: ReactNode;
}) {
  return (
    <section aria-label={title} className={[s.panel, className, dense && s.dense].filter(Boolean).join(' ')}>
      <div className={s.safeBox}>
        <div className={s.topRule} />
        {children}
      </div>
    </section>
  );
}

export function Heading({ title, sub }: { title: string; sub?: string }) {
  return (
    <div className={s.secHead}>
      <h2><span className={s.hl}>{title}</span></h2>
      {sub && <span className={s.sub}>{sub}</span>}
    </div>
  );
}

export function Names({ items, styles, separator }: {
  items: string[]; styles?: string[]; separator?: string;
}) {
  return (
    <span className={s.packed}>
      {items.map((name, i) => (
        <Fragment key={i}>
          {i > 0 && <span className={separator}>{'\u00a0·\u00a0'}</span>}
          <span className={styles?.[i]}>{name}</span>
        </Fragment>
      ))}
    </span>
  );
}

// transform으로 축소하기 전의 폭을 쓴다. 반·학생 식별자나 원본 명단을 속성에 복사하지 않는다.
const width = (el: Element) => parseFloat(getComputedStyle(el).width);

function packNames(box: HTMLElement) {
  for (const list of box.querySelectorAll<HTMLElement>('.' + s.packed)) {
    const spans = Array.from(list.children);
    if (spans.length < 3) continue;
    const names = spans.filter((_, i) => i % 2 === 0);
    const starts = lineStarts(names.map(width), width(spans[1]), width(list) - 0.2);
    // 줄 경계의 점만 숨기고 강제로 개행한다. 다음 측정 때도 점의 폭은 그대로다.
    for (let i = 1; i < names.length; i++) {
      spans[i * 2 - 1].classList.toggle(s.wrap, starts.has(i));
    }
  }
}

function alignServants(box: HTMLElement) {
  const grid = box.querySelector<HTMLElement>('.' + s.servantsGrid);
  if (!grid) return;
  grid.classList.add(s.measuring);
  const mmPerPx = 116.5 / width(grid);
  const longest = (selector: string) => {
    // 한 줄 전체를 쓰는 줄(찬양팀 등)은 세 칸의 폭을 정할 때 빼고 잰다.
    const cells = Array.from(grid.querySelectorAll('.' + s.srvCell + ' .' + selector));
    return Math.max(0, ...cells.map(width)) * mmPerPx;
  };
  const { role, block } = servantWidths(longest(s.pLbl), longest(s.pVal));
  grid.classList.remove(s.measuring);
  grid.style.setProperty('--print-role', role + 'mm');
  grid.style.setProperty('--print-block', block + 'mm');
}

export function fitPages(preview: HTMLElement) {
  const overflow: string[] = [];
  for (const box of preview.querySelectorAll<HTMLElement>('.' + s.safeBox)) {
    // 기본 → 구역 간격 축소 → 본문 0.25pt씩 축소. CSS에서 각 글꼴에 6.5pt 하한을 둔다.
    for (let step = -1; step <= 10; step++) {
      box.classList.toggle(s.tight, step >= 0);
      box.style.setProperty('--print-reduction', Math.max(0, step) * 0.25 + 'pt');
      alignServants(box);
      packNames(box);
      if (box.scrollHeight <= box.clientHeight && box.scrollWidth <= box.clientWidth) break;
      if (step === 10) overflow.push(box.parentElement!.getAttribute('aria-label')!);
    }
  }
  return overflow.map((label) => label + ' 면이 넘쳐요').join(' · ');
}
