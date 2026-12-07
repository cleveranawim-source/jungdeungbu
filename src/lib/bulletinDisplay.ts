/** 짧은 반 이름은 읽는 화면에서만 풀어 쓴다. */
export function classLabel(name?: string | null): string {
  return (name ?? '').replace(/^([1-3])\s*-\s*(\d+)$/, '$1학년 $2반');
}

// 자유 입력이라 조직명을 구분할 수 없는 묶음은 그대로 둔다. 흔한 외자 성과
// 한두 음절 이름으로 보이는 묶음만 자동 구분하고, 그 밖에는 작성한 구분자를 따른다.
const personalName = /^[김이박최정강조윤장임한오서신권황안송전홍유고문양손배백허남심노하곽성차주우구민진지엄채원천방공현함변염여추도소석선설마류나][가-힣]{1,2}$/;
const groupOrTitle = /(?:위원|대표|대표단|담당|담당자|교사|선생|학생|교회|교역자|목사|장로|집사|예배|인도|안내|봉사|찬양|임원|함께|님|팀|단|회|부|반|실|과|조)$/;

/** 명단 칸에서만 사용한다. 단체명이나 호칭이 있는 원문은 보존한다. */
export function peopleLabel(value?: string | null): string {
  const groups = (value ?? '').trim().split(/\s*[,·\n]\s*/);
  return groups.map((group) => {
    const words = group.split(/\s+/);
    if (words.every((word) => personalName.test(word) && !groupOrTitle.test(word))) {
      return words.join(' · ');
    }
    return group;
  }).join(' · ');
}
