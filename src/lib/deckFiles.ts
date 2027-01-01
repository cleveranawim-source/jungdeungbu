// 올린 파일의 종류와 곡 제목(파일 이름에서). 화면을 모르는 순수 함수.

export type UploadKind = 'pdf' | 'image' | 'powerpoint' | 'unknown';

export const TITLE_MAX = 60;

export function uploadKind(name: string, type = ''): UploadKind {
  const ext = name.normalize('NFC').toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] ?? '';
  if (ext === 'pdf' || type === 'application/pdf') return 'pdf';
  if (['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp'].includes(ext) || type.startsWith('image/')) return 'image';
  if (['ppt', 'pptx', 'pps', 'ppsx', 'key', 'show', 'odp'].includes(ext)) return 'powerpoint';
  return 'unknown';
}

/**
 * 파일 이름 → 곡 제목. 확장자를 떼고 밑줄을 띄어쓰기로 바꾼다.
 * Mac 에서 온 파일 이름은 한글이 풀어진 채(NFD)라서 모아 쓴 글자로 바꾼다 — 안 그러면 찾기에 걸리지 않는다.
 */
export function titleFromFileName(name: string): string {
  const base = name.normalize('NFC').trim().replace(/\.[A-Za-z0-9]{1,5}$/, '');
  return base.replace(/[_\s]+/g, ' ').trim().slice(0, TITLE_MAX);
}

/** 찾기: 띄어쓰기와 대소문자를 가리지 않는다("주를 위한" 으로 "주를위한이곳에" 를 찾는다) */
export function matchesTitle(title: string, query: string): boolean {
  const flat = (s: string) => s.normalize('NFC').toLowerCase().replace(/\s+/g, '');
  const q = flat(query);
  return q === '' || flat(title).includes(q);
}

/** 이름 순서(가나다, 숫자는 크기대로) */
export function byTitle<T extends { title: string }>(a: T, b: T): number {
  return a.title.localeCompare(b.title, 'ko', { numeric: true });
}

/** 그림 바이트의 앞머리로 종류를 알아낸다(저장할 때 종류를 따로 적어 두지 않는다). */
export function sniffImageType(bytes: Uint8Array): string {
  if (bytes[0] === 0x89 && bytes[1] === 0x50) return 'image/png';
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return 'image/jpeg';
  if (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[8] === 0x57 && bytes[9] === 0x45) return 'image/webp';
  return 'application/octet-stream';
}
