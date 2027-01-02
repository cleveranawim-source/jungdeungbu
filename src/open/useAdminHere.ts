// 누구나 보는 화면에서: 지금 로그인한 계정이 이 기기에서 관리자로 들어온 그 계정인가.
// 초대받지 않은 계정·예전 반 선생님 계정으로 로그인해 둔 사람과 구별한다(admin/studentView.ts 의 표시와 uid 가 같아야 한다).
// 서버에 묻지 않는다: 돌아가는 길을 보일지 말지만 정하고, 권한은 관리 화면이 들어갈 때 다시 확인한다.
import { onAuthStateChanged, type User } from 'firebase/auth';
import { useEffect, useState } from 'react';
import { isAdminDevice } from '../admin/studentView';
import { auth } from '../lib/firebase';

const here = (u: User | null): boolean => !!u && !u.isAnonymous && isAdminDevice(u.uid);

export function useAdminHere(): boolean {
  // 관리 화면에서 건너온 직후에는 로그인이 이미 확인돼 있어서 처음부터 보인다
  const [admin, setAdmin] = useState(() => here(auth.currentUser));
  useEffect(() => onAuthStateChanged(auth, (u) => setAdmin(here(u))), []);
  return admin;
}
