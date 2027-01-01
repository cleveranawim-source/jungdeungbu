/**
 * 서버가 말해 주는 지금 시각(응답의 Date). 모르면 null.
 * 기간이 지난 글을 지울 때 쓴다: 기기 시계가 몇 달 앞서 있어도 글을 일찍 지우지 않게,
 * 기기 시계는 믿지 않는다. 오래된 응답이 돌아와도 시각이 이를 뿐이라 덜 지우는 쪽으로만 틀린다.
 */
export async function serverNow(): Promise<Date | null> {
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}?now=${Date.now()}`, { method: 'HEAD', cache: 'no-store' });
    const header = res.headers.get('date');
    const at = header ? new Date(header) : null;
    return at && !Number.isNaN(at.getTime()) ? at : null;
  } catch {
    return null;
  }
}
