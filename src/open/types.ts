/** OpenApp 이 화면마다 넘기는 값. 화면은 자기 자료를 useLoader 로 스스로 불러온다. */
export interface OpenTabProps {
  /** 이번 주일(yyyy-mm-dd) */
  sundayId: string;
  /** 화면 안의 날짜(지난 주보·말씀) */
  sub?: string;
}
