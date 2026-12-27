import type { ClassDoc } from '../types';

export function teacherNames(text = ''): string[] {
  return text.split(/[·,/\r\n]/).map((name) => name.trim()).filter(Boolean);
}

export function classStaff(cls: Pick<ClassDoc, 'homeroom' | 'assistant'>) {
  return { homeroom: teacherNames(cls.homeroom), assistant: teacherNames(cls.assistant) };
}
