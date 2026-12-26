type RosterEntry = { id: string };
type DatedPrayer = { createdAt: { toMillis(): number } };

export function attendanceSummary(students: RosterEntry[], marks: ReadonlyMap<string, boolean>) {
  return {
    present: students.filter(student => marks.get(student.id) === true).length,
    total: students.length,
    recorded: students.some(student => marks.has(student.id)),
  };
}

export function attendanceTotals(classes: ReturnType<typeof attendanceSummary>[]) {
  let present = 0;
  let total = 0;
  let activeClasses = 0;
  let recordedClasses = 0;
  for (const row of classes) {
    if (!row.total) continue;
    activeClasses++;
    present += row.present;
    total += row.total;
    if (row.recorded) recordedClasses++;
  }
  return { present, total, activeClasses, recordedClasses };
}

export function recentPrayerSummary(shared: DatedPrayer[][], privatePrayers: DatedPrayer[], now: number) {
  const since = now - 7 * 24 * 60 * 60 * 1000;
  const until = now + 5 * 60 * 1000; // 서버보다 느린 기기 시계의 오차를 허용한다.
  const recent = (prayer: DatedPrayer) => {
    const time = prayer.createdAt.toMillis();
    return time >= since && time <= until;
  };
  // listClassPrayers returns only the newest 50 per class. Older unseen entries
  // can also be recent if the last returned timestamp is still inside the window.
  const limited = shared.some(rows => rows.length === 50 && rows[49].createdAt.toMillis() >= since);
  const count = privatePrayers.filter(recent).length + shared.reduce((sum, rows) => sum + rows.filter(recent).length, 0);
  return { count, limited };
}
