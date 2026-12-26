import type { ClassDoc, Student, WithId } from '../types';

interface QrCard { id: string; name: string; className: string }

export function cardPages(
  classes: WithId<ClassDoc>[], students: WithId<Student>[], separate: boolean, classId?: string,
) {
  const byId = new Map(classes.map((c) => [c.id, c]));
  const order = (id: string) => byId.get(id)?.order ?? Infinity;
  const sorted = students.filter((st) => st.active && (!classId || st.classId === classId))
    .sort((a, b) => order(a.classId) - order(b.classId)
      || a.classId.localeCompare(b.classId) || a.name.localeCompare(b.name, 'ko'));

  const pages: QrCard[][] = [];
  let previous: string | undefined;
  for (const student of sorted) {
    if (!pages.length || pages.at(-1)!.length === 8 || (separate && previous !== student.classId)) {
      pages.push([]);
    }
    previous = student.classId;
    pages.at(-1)!.push({
      id: student.id, name: student.name, className: byId.get(student.classId)?.name ?? '지워진 반',
    });
  }
  return pages;
}
