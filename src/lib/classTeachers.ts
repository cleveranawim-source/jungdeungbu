import type { ClassDoc, WithId } from '../types';

export type ClassOption = WithId<Pick<ClassDoc, 'name' | 'order' | 'homeroom' | 'assistant'>>;
type Match = { id: string; name: string; part: '담임' | '부담임' };

export function teacherNames(text = ''): string[] {
  return text.split(/[·,/\r\n]/).map((name) => name.trim()).filter(Boolean);
}

/** 대조할 때만 공백과 맨 끝 호칭 하나를 뺀다. 표시와 인쇄에는 적어 둔 이름을 쓴다. */
export function nameKey(name: string): string {
  return name.replace(/\s/g, '').replace(/(?:선생님|쌤|전도사님|목사님|부장님|집사님|권사님|장로님|간사님)$/, '');
}

export function classStaff(cls: Pick<ClassDoc, 'homeroom' | 'assistant'>) {
  return { homeroom: teacherNames(cls.homeroom), assistant: teacherNames(cls.assistant) };
}

export function classesForName(name: string, classes: readonly ClassOption[]): Match[] {
  const key = nameKey(name);
  if (!key) return [];
  const matches = (person: string) => nameKey(person) === key;
  const result: Match[] = [];
  for (const cls of [...classes].sort((a, b) => a.order - b.order)) {
    const { homeroom, assistant } = classStaff(cls);
    // 두 칸에 모두 있더라도 같은 반은 한 번만 연결한다.
    if (homeroom.some(matches)) result.push({ id: cls.id, name: cls.name, part: '담임' });
    else if (assistant.some(matches)) result.push({ id: cls.id, name: cls.name, part: '부담임' });
  }
  return result;
}
