import { Fragment, type ReactNode } from 'react';
import { guideRowHeight, lineStarts, PEOPLE_WIDTH, servantRoleWidth, spreadColumns } from './layout';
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

/** 앞표지의 두 표(섬기는 분들 · 학생임원 및 팀장)를 함께 잰다: 직책 칸과 세 칸의 자리가 위아래로 같게. */
function alignServants(box: HTMLElement) {
  const wrap = box.querySelector<HTMLElement>('.' + s.coverPeopleWrap);
  const grid = wrap?.querySelector<HTMLElement>('.' + s.servantsGrid);
  if (!wrap || !grid) return;
  // 이름이 한 줄에 놓였을 때의 폭을 잰다(줄바꿈 표시는 packNames 가 뒤에 다시 붙인다)
  for (const mark of wrap.querySelectorAll('.' + s.wrap)) mark.classList.remove(s.wrap);
  wrap.classList.add(s.measuring);
  const mmPerPx = PEOPLE_WIDTH / width(grid);
  const widest = (selector: string) => Math.max(0, ...Array.from(wrap.querySelectorAll(selector)).map(width)) * mmPerPx;
  // 직책 칸은 한 줄을 다 쓰는 줄(리조이스 등)의 직책까지 함께 잰다: 모든 줄의 이름이 같은 자리에서 시작하게.
  const role = servantRoleWidth(widest('.' + s.srvCell + ' .' + s.pLbl + ', .' + s.wideLbl));
  const count = Math.max(0, ...Array.from(wrap.querySelectorAll('.' + s.srvRow)).map((row) => row.children.length));
  const names = Array.from({ length: count }, (_, j) => widest(`.${s.srvRow} > :nth-child(${j + 1}) > .${s.pVal}`));
  wrap.classList.remove(s.measuring);
  wrap.style.setProperty('--print-role', role + 'mm');
  const columns = spreadColumns(names, role);
  if (columns) wrap.style.setProperty('--print-cols', columns.map((mm) => mm.toFixed(2) + 'mm').join(' '));
  else wrap.style.removeProperty('--print-cols');
}

/** 예배안내 면: 두 목록의 줄 높이를 이 면에 남은 자리에 맞춰 함께 정한다(분량이 달라도 두 단의 선이 맞게). */
function alignGuide(box: HTMLElement) {
  const body = box.querySelector<HTMLElement>('.' + s.wiBody);
  const lists = body?.querySelectorAll<HTMLElement>('.' + s.guideList);
  if (!body || !lists?.length) return;
  // 줄을 내용 높이로 되돌려 남는 자리를 잰다(offset 값은 화면 축소와 상관없는 종이 위의 크기다)
  body.style.setProperty('--print-guide-row', '0px');
  const [left, right] = Array.from(lists);
  const area = left.parentElement!.parentElement!;
  const art = body.querySelector<HTMLElement>('.' + s.wiArtCol);
  const spacer = body.querySelector<HTMLElement>('.' + s.wiSpacer);
  const px = (value: string) => parseFloat(value) || 0;
  const over = Math.max(0, box.scrollHeight - box.clientHeight);
  const below = area.parentElement === body
    ? Array.from(body.children).slice(2).reduce((sum, el) => sum + (el as HTMLElement).offsetHeight, 0) : 0;
  const space = body.offsetHeight - over - px(getComputedStyle(body).paddingBottom) - below - (left.offsetTop - area.offsetTop);
  const row = guideRowHeight({
    space,
    left: left.children.length,
    right: right?.children.length ?? 0,
    art: art ? art.offsetHeight + px(getComputedStyle(left).marginBottom) : 0,
    gap: spacer ? px(getComputedStyle(spacer).minHeight) : 0,
    // 줄이 적어도 19mm 보다 성기게 벌리지 않는다
    max: (19 * body.offsetWidth) / PEOPLE_WIDTH,
  });
  // 반올림으로 넘치지 않게 내림한다
  body.style.setProperty('--print-guide-row', Math.floor(row * 10) / 10 + 'px');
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
      alignGuide(box);
      if (box.scrollHeight <= box.clientHeight && box.scrollWidth <= box.clientWidth) break;
      if (step === 10) overflow.push(box.parentElement!.getAttribute('aria-label')!);
    }
  }
  return overflow.map((label) => label + ' 면이 넘쳐요').join(' · ');
}
