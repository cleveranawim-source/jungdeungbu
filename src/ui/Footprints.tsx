const sole = 'M-14 14C-14 6-13 4-15-2C-22-22-14-41 1-43C16-45 20-32 19-18C18-5 11 1 12 11L15 27C15 43-6 49-12 35C-16 28-14 21-14 14Z';

function Cross() {
  return <path d="M-1-19L1 20M-13-7L13-8M1-19L3 20M-13-5L13-6" strokeWidth="1.55" />;
}

export function Tread({ last = false }: { last?: boolean }) {
  return (
    <g fill="none" stroke="var(--pen)" strokeLinecap="square" strokeLinejoin="bevel">
      <path d={sole} strokeWidth="2.2" />
      <path d={sole} transform="scale(.83 .94)" strokeWidth="1.25" />
      <path d="M-10 5L8 3M-9 9L7 7M-8 11L8 10M-10 15L9 13M-9 20L9 17M-9 24L10 21M-8 28L10 25M-7 32L9 30M-5 36L6 34" strokeWidth="1.45" />
      {last ? <g transform="translate(1 -16) scale(.74)"><Cross /></g> : (
        <path d="M-10-26L2-36L12-30M-12-19L1-30L13-24M-12-13L1-23L13-17M-11-7L1-16L10-11M-9-1L1-9L9-5" strokeWidth="1.65" />
      )}
      <path d="M-15-31L-19-26M-16-27L-21-21M-18-22L-22-16M-18-16L-21-11M-15 25L-18 30M-14 29L-16 34M-12 34L-13 39M-9 38L-9 41" strokeWidth="1.2" />
    </g>
  );
}

export function Footprints({ small = false }: { small?: boolean }) {
  if (small) return (
    <svg viewBox="0 0 44 43" width="27" height="27" aria-hidden="true">
      {['translate(11 28) rotate(-17) scale(-.29 .29)', 'translate(31 16) rotate(20) scale(.32)'].map(t => (
        <g transform={t} key={t}>
          <path d={sole} fill="currentColor" />
          <path d="M-10-14L0-23L11-15M-9-3L0-12L9-6M-10 14L10 13" fill="none" stroke="var(--marker)" strokeWidth="5" />
        </g>
      ))}
    </svg>
  );
  return (
    <svg viewBox="0 0 100 100" fill="none" stroke="var(--pen)" width="90" aria-hidden="true">
      <g transform="translate(22 70) rotate(-14) scale(-.58 .58)"><Tread /></g>
      <g transform="translate(53 50) rotate(15) scale(.52)"><Tread /></g>
      <g transform="translate(81 20) rotate(-5) scale(.8)"><Cross /></g>
    </svg>
  );
}
