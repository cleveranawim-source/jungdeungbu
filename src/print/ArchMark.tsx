export function ArchMark({ small = false }: { small?: boolean }) {
  if (small) return (
    <svg aria-hidden="true" width="27" height="27" viewBox="0 0 36 36" fill="currentColor">
      <path d="M2 31l1-12 8 1v11zm22-12 9-1 1 13-10 1zM3 17l3-8 7 5-2 4zm4-10 8-4 1 9-2 1zm11-4 8 2-5 8-3-1zm10 3 5 10-9 1-2-3zM11 32l2-4 9-1 1 5z" />
    </svg>
  );
  return (
    <svg aria-hidden="true" viewBox="0 0 100 100" stroke="var(--pen)" strokeLinejoin="round" strokeWidth="2.2" fill="var(--white)">
      <path d="M22 92V47a28 28 0 0 1 56 0v45Z" fill="var(--sky)" />
      <path d="M5 91V46a45 43 0 0 1 90 0v45l-20-1V48a25 25 0 0 0-50 0v42Z" />
      <path d="M4 67l21-3M6 43l20 4M14 20l17 12M37 5l6 19M60 4l-3 21M84 18L68 30M95 43l-20 3M96 68l-19 2M1 94l97-2" />
      <path d="M36 6l25-5-3 24-14 1Z" fill="var(--marker)" />
      <path d="M13 85l7-9M18 85l3-4M76 73l7-2M57 78c-1-9 6-26-9-38 0 0-8 13 7 22 0 0 0-15 12-14 0 0-2 12-11 14" fill="none" strokeWidth="1.3" />
      <path d="M33 87l5-10 18-3 9 4 4 9Z" fill="var(--mint)" />
    </svg>
  );
}
