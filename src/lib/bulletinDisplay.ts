/** 짧은 반 이름은 읽는 화면에서만 풀어 쓴다. */
export function classLabel(name?: string | null): string {
  return (name ?? '').replace(/^([1-3])\s*-\s*(\d+)$/, '$1학년 $2반');
}

/** 명단 칸에서만 사용한다. 단체명이나 호칭이 있는 원문은 보존한다. */
export function peopleLabel(value?: string | null): string {
  const groups = (value ?? '').trim().split(/\s*[,·\n]\s*/);
  return groups.map((group) => {
    const words = group.split(/\s+/);
    if (words.every((word) => /^[가-힣]{3,4}$/.test(word) && !/(님|학생|선생|교사|팀|찬양|임원|함께)$/.test(word))) {
      return words.join(' · ');
    }
    return group;
  }).join(' · ');
}
