import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { withTitle } from '../lib/korean';
import { AdminTab } from '../admin/AdminTab';
import { findAdminSection } from '../admin/sections';
import { forgetAdminPlace, markAdmin, rememberAdminPlace, studentHref, unmarkAdmin } from '../admin/studentView';
import { EmuLogin } from '../app/EmuLogin';
import { LeaveGuardProvider, rememberScrollOnLink, useGuardedLinkClick, useTabNavigate } from '../app/leaveGuard';
import { openHref, teacherHref } from '../app/router';
import { TabBar, type TabItem } from '../app/TabBar';
import { describeError, useToast } from '../app/Toast';
import { useAuthRole, type AuthUser } from '../app/useAuthRole';
import { useChurchDay } from '../app/useTodaySunday';
import { inAppBrowser, isAndroidKakao, kakaoOpenExternalHref } from '../lib/inAppBrowser';
import type { Teacher } from '../types';
import { Button, LinkButton } from '../ui/Button';
import { ConfirmAction } from '../ui/ConfirmAction';
import { EmptyState } from '../ui/EmptyState';
import { Field } from '../ui/Field';
import { Icon } from '../ui/icons';
import { Loading } from '../ui/Loading';
import { formatMonthDay, isDateId } from '../lib/dates';
import { Mast } from '../ui/Mast';
import { BULLETIN_BRAND } from '../app/brand';
import { Shell } from '../ui/Shell';
import { DeskScreen } from '../show/DeskScreen';
import { ShowScreen } from '../show/ShowScreen';
import { BulletinTab } from './BulletinTab';
import { ClassTab } from './ClassTab';
import type { TeacherTabProps } from './types';
import s from './TeacherApp.module.css';

export interface TeacherAppProps {
  /** 주소의 탭(검사 안 된 문자열). 모르는 값·권한 없는 탭이면 주보 */
  tab: string;
  /** 탭 안의 화면: 관리 `#/t/admin/{화면}`, 출석 `#/t/class/{학생 문서 ID}`, 주보 `#/t/bulletin/{날짜}` */
  sub?: string;
}

export type TeacherTab = 'bulletin' | 'class' | 'admin';

// 로그인하는 사람은 관리자뿐이다. 첫 화면은 주보, 출석은 모든 반을 한 곳에서 찍는다.
const BULLETIN: TabItem<TeacherTab> = { key: 'bulletin', label: '주보', icon: 'bulletin' };
const TABS: readonly TabItem<TeacherTab>[] = [
  BULLETIN,
  { key: 'class', label: '출석', icon: 'attendance' },
  { key: 'admin', label: '관리', icon: 'admin' },
];
/** 예전 주소(홈·출석·기도)도 지금의 탭으로 이어 준다. 기도 제목은 관리 → 기도 제목에 있다. */
const OLD_TABS: Record<string, TeacherTab> = { home: 'bulletin', attendance: 'class', prayer: 'admin' };

export function TeacherApp({ tab, sub }: TeacherAppProps) {
  const role = useAuthRole();
  // 이 기기에서 관리자로 들어왔다고 적어 둔다: 누구나 보는 화면이 이 계정에게만 「관리로 돌아가기」를 보인다.
  // 로그인은 했지만 관리자가 아닌(또는 더는 아닌) 계정이거나 로그인한 사람이 없으면 지운다
  // (로그아웃 단추를 거치지 않고 로그인이 풀린 경우에도 기기에 남지 않게). 확인하는 중이거나 확인하지 못했을 때는 그대로 둔다.
  const adminUid = role.status === 'ready' && role.teacher?.role === 'admin' ? role.user?.uid : undefined;
  const notAdmin = role.status === 'notInvited' || (role.status === 'ready' && role.teacher?.role !== 'admin')
    || (role.status === 'signedOut' && !role.user);
  useEffect(() => {
    if (adminUid) markAdmin(adminUid);
    else if (notAdmin) unmarkAdmin();
  }, [adminUid, notAdmin]);

  if (role.status === 'loading') {
    return (
      <Gate title="관리자" passing>
        <Loading>로그인을 확인하는 중이에요</Loading>
      </Gate>
    );
  }
  if (role.error) return <AuthError message={role.error} onSignOut={role.signOut} />;
  if (role.status === 'signedOut') return <SignIn onGoogle={role.signIn} onEmu={role.signInEmu} />;
  if (role.status === 'notInvited' || !role.teacher || !role.user) {
    return <NotInvited email={role.user?.email ?? ''} onSignOut={role.signOut} />;
  }
  // 예전에 초대받은 반 선생님 계정: 이제 로그인하지 않아도 주보를 본다
  if (role.teacher.role !== 'admin') return <ViewOnly onSignOut={role.signOut} />;
  return (
    <LeaveGuardProvider>
      <Ready
        user={role.user}
        teacher={role.teacher}
        tab={tab}
        sub={sub}
        onSignOut={role.signOut}
        onProfileChanged={role.refreshTeacher}
      />
    </LeaveGuardProvider>
  );
}

type SignOut = (force?: boolean) => Promise<'unsynced' | void>;

/**
 * 로그인 전후의 안내 화면. 탭 없이 종이 한 장이고, 맨 위에 주보로 돌아가는 길을 둔다.
 * 본문에 이미 「주보 보기」 단추가 있는 화면(plain)은 머리에 부서 이름만 둔다(같은 길을 두 번 두지 않는다).
 */
function Gate({ title, plain, passing, children }: { title: string; plain?: boolean; passing?: boolean; children: ReactNode }) {
  // passing: 로그인을 확인하는 동안 잠깐 지나가는 화면. 뒤로 돌아왔을 때 초점을 이 화면의 링크에 돌려주지 않는다
  // (곧 사라진다 — 같은 주소로 가는 「학생 화면에서 보기」가 그려질 때까지 기다린다).
  const back = plain
    ? <span>{BULLETIN_BRAND.label}</span>
    : <a href={openHref()} data-passing={passing ? '' : undefined}><Icon name="back" size={20} />주보 보기</a>;
  return (
    <Shell view={`gate:${title}`} mast={<Mast art="walk" lead={back} title={title} />} compact={<>{back}<span>{title}</span></>}>
      <div className={s.gate}>{children}</div>
    </Shell>
  );
}

const UNSYNCED = '아직 저장되지 않은 출석이 있어요. 연결된 뒤 다시 로그아웃해 주세요';

/**
 * 로그아웃 버튼. 서버에 닿지 않은 출석이 있으면 로그아웃하지 않고 onUnsynced(없으면 오류 토스트).
 * 로그아웃되면 화면을 새로 불러오므로 busy 는 그대로 둔다.
 */
function SignOutButton({
  onSignOut,
  onUnsynced,
  variant = 'secondary',
}: {
  onSignOut: SignOut;
  onUnsynced?(): void;
  variant?: 'secondary' | 'ghost';
}) {
  const { show } = useToast();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      variant={variant}
      size="sm"
      busy={busy}
      icon={<Icon name="logout" size={18} />}
      onClick={async () => {
        setBusy(true);
        try {
          if ((await onSignOut()) === 'unsynced') {
            setBusy(false);
            if (onUnsynced) onUnsynced();
            else show(UNSYNCED, 'error');
          }
        } catch (e) {
          show(describeError(e), 'error');
          setBusy(false);
        }
      }}
    >
      로그아웃
    </Button>
  );
}

/** 로그아웃하려는데 서버에 닿지 않은 출석이 남았을 때: 다시 시도 / 저장 안 하고 로그아웃(확인 뒤). */
function UnsyncedNotice({ onSignOut }: { onSignOut: SignOut }) {
  const notice = useRef<HTMLDivElement>(null);
  useEffect(() => { notice.current?.focus(); }, []);
  const { show } = useToast();
  const [busy, setBusy] = useState(false);
  async function retry() {
    setBusy(true);
    try {
      if ((await onSignOut()) === 'unsynced') {
        setBusy(false);
        show('아직 저장되지 않았어요. 연결을 확인한 뒤 다시 해 주세요', 'error');
      }
    } catch (e) {
      show(describeError(e), 'error');
      setBusy(false);
    }
  }
  return (
    <div className={s.unsynced} role="alert" ref={notice} tabIndex={-1}>
      <p className={s.unsyncedText}>
        <Icon name="offline" size={20} />
        <span>{UNSYNCED}</span>
      </p>
      <div className={s.row}>
        <Button
          variant="secondary"
          size="sm"
          busy={busy}
          icon={<Icon name="refresh" size={18} />}
          onClick={retry}
        >
          다시 시도
        </Button>
        <ConfirmAction
          label="저장 안 하고 로그아웃"
          icon="logout"
          confirmLabel="지우고 로그아웃하기"
          disabled={busy}
          message="저장되지 않은 출석은 이 기기에서 지워지고 되돌릴 수 없어요."
          onConfirm={async () => {
            await onSignOut(true);
          }}
        />
      </div>
    </div>
  );
}

function SignIn({
  onGoogle,
  onEmu,
}: {
  onGoogle(): Promise<void>;
  onEmu(email: string, name: string): Promise<void>;
}) {
  const { show } = useToast();
  const [busy, setBusy] = useState(false);
  async function google() {
    setBusy(true);
    try {
      await onGoogle();
    } catch (e) {
      const code =
        typeof e === 'object' && e && 'code' in e ? String((e as { code: unknown }).code) : '';
      // 사용자가 로그인 창을 닫은 것은 오류가 아니다
      if (!code.endsWith('popup-closed-by-user') && !code.endsWith('cancelled-popup-request'))
        show(describeError(e), 'error');
    } finally {
      setBusy(false);
    }
  }
  // 카카오톡 등 앱 안 브라우저에서는 Google 이 로그인을 막는다 → 버튼 대신 바깥 브라우저로 여는 법
  const [inApp] = useState(() => inAppBrowser(navigator.userAgent));
  return (
    <Gate title="관리자 로그인">
      <div className={s.loginLayout}>
        <section className={s.loginPage}>
          <h2>함께 돌보는 중등부</h2>
          <p>초대받은 Google 계정으로 들어와요. 아이들의 예배와 한 주를 함께 준비해요.</p>
        </section>
        <div className={s.loginActions}>
          {inApp ? (
            <InAppNotice kakao={inApp === 'kakao'} />
          ) : (
            <div className={s.signIn}>
              <Button size="lg" block busy={busy} icon={<Icon name="login" />} onClick={google}>
                Google로 로그인
              </Button>
              <p className={s.note}>
                주보를 쓰고 출석을 찍는 분만 로그인해요. 주보는 <a href={openHref()}>로그인 없이</a> 누구나 볼 수 있어요.
              </p>
            </div>
          )}
          <EmuLogin onSignIn={onEmu} />
        </div>
      </div>
    </Gate>
  );
}

/** 앱 안 브라우저: 오른쪽 위 메뉴로 바깥 브라우저에서 열기 안내 + 주소 복사(+ 안드로이드 카카오톡은 Chrome으로 열기). */
function InAppNotice({ kakao }: { kakao: boolean }) {
  const { show } = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const url = location.href;
  const external = isAndroidKakao(navigator.userAgent) ? kakaoOpenExternalHref(url) : null;

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      show('주소를 복사했어요. Safari나 Chrome 주소창에 붙여 넣어 주세요');
    } catch {
      inputRef.current?.focus();
      inputRef.current?.select();
      show('복사하지 못했어요. 주소 칸을 길게 눌러 복사해 주세요', 'error');
    }
  }

  return (
    <div className={s.signIn}>
      <p className={s.inApp} role="note">
        <Icon name="info" size={20} />
        <span>
          {kakao ? '카카오톡' : '이 앱'} 안 브라우저에서는 Google 로그인이 안 돼요. 오른쪽 위
          메뉴에서 'Safari/Chrome으로 열기'를 눌러 주세요
        </span>
      </p>
      {external && (
        <LinkButton href={external} size="lg" block icon={<Icon name="link" />}>
          Chrome으로 열기
        </LinkButton>
      )}
      <Field
        ref={inputRef}
        label="이 화면 주소"
        readOnly
        value={url}
        onFocus={(e) => e.currentTarget.select()}
        hint="길게 눌러 직접 복사할 수도 있어요"
      />
      <Button
        variant={external ? 'secondary' : 'primary'}
        size="lg"
        block
        icon={<Icon name="copy" size={20} />}
        onClick={copy}
      >
        주소 복사
      </Button>
    </div>
  );
}

function NotInvited({ email, onSignOut }: { email: string; onSignOut: SignOut }) {
  return (
    <Gate title="관리자 로그인" plain>
      <EmptyState
        icon="mail"
        title="관리자로 초대되지 않은 계정이에요"
        action={
          <div className={s.row}>
            <LinkButton href={openHref()} size="sm" icon={<Icon name="bulletin" size={18} />}>
              주보 보기
            </LinkButton>
            <SignOutButton onSignOut={onSignOut} variant="ghost" />
          </div>
        }
      >
        주보는 로그인하지 않아도 볼 수 있어요. 주보를 쓰거나 출석을 찍어야 한다면 관리자에게 이메일을 알려 주세요.
        {email && <span className={s.email}>{email}</span>}
      </EmptyState>
    </Gate>
  );
}

/** 예전에 초대받은 반 선생님 계정. 권한은 없고, 주보는 로그인 없이 본다. */
function ViewOnly({ onSignOut }: { onSignOut: SignOut }) {
  return (
    <Gate title="로그인 안내" plain>
      <div className={s.loginLayout}>
        <section className={s.loginPage}>
          <h2>이제 로그인하지 않아도 돼요</h2>
          <p>주보와 중등부 소식은 누구나 바로 볼 수 있게 바뀌었어요. 출석과 주보 작성은 관리자 몇 분이 맡아요.</p>
        </section>
        <div className={s.loginActions}>
          <LinkButton href={openHref()} size="lg" block icon={<Icon name="bulletin" />}>
            주보 보기
          </LinkButton>
          <div className={s.row}>
            <SignOutButton onSignOut={onSignOut} variant="ghost" />
          </div>
        </div>
      </div>
    </Gate>
  );
}

function AuthError({ message, onSignOut }: { message: string; onSignOut: SignOut }) {
  return (
    <Gate title="관리자 로그인">
      <EmptyState
        icon="alert"
        title="로그인을 확인하지 못했어요"
        action={
          <div className={s.row}>
            <Button
              variant="secondary"
              size="sm"
              icon={<Icon name="refresh" size={18} />}
              onClick={() => location.reload()}
            >
              다시 시도
            </Button>
            <SignOutButton onSignOut={onSignOut} variant="ghost" />
          </div>
        }
      >
        {message}
      </EmptyState>
    </Gate>
  );
}

function Ready({
  user,
  teacher,
  tab,
  sub,
  onSignOut,
  onProfileChanged,
}: {
  user: AuthUser;
  teacher: Teacher;
  tab: string;
  sub?: string;
  onSignOut: SignOut;
  onProfileChanged(): Promise<void>;
}) {
  const [unsynced, setUnsynced] = useState(false);
  const key = OLD_TABS[tab] ?? tab;
  const current = TABS.find((t) => t.key === key) ?? BULLETIN;
  const isBulletin = current.key === 'bulletin';
  const teacherName = withTitle(teacher.name, teacher.title);
  // 예전 기도 탭 주소(#/t/prayer)는 관리 → 기도 제목으로
  const adminSub = tab === 'prayer' ? 'prayers' : sub;
  const section = current.key === 'admin' ? findAdminSection(adminSub) : undefined;
  // "이번 주" = 가장 가까운 주일. 날이 바뀌거나 화면이 다시 보일 때만 다시 계산
  const { sunday: thisSunday, sundayLabel } = useChurchDay();
  const props: TeacherTabProps = { uid: user.uid, teacher, thisSunday, sub };
  const navigate = useTabNavigate();
  const guarded = useGuardedLinkClick();

  // 「관리로 돌아가기」가 돌아올 곳: 지금 있는 관리 화면. 관리 화면이 아니면(주보 · 출석 · 관리 메뉴 · 예배 화면) 잊는다.
  // 훅이라 아래의 예배 화면 갈림보다 앞에 둔다.
  const place = section?.key;
  useEffect(() => {
    if (place) rememberAdminPlace(place);
    else forgetAdminPlace();
  }, [place]);

  // 예배 화면: 탭과 머리 없이 화면 전체를 쓴다(예배실에 띄운다)
  if (tab === 'show') return <ShowScreen date={sub} thisSunday={thisSunday} onSignOut={onSignOut} />;
  // 발표자 화면: 예배 화면에서 「발표자 화면 열기」를 누르면 노트북에 뜨는 창(docs/intent/presenter-screen.md)
  if (tab === 'presenter') return <DeskScreen date={sub} thisSunday={thisSunday} />;

  let body;
  if (current.key === 'admin')
    body = (
      <AdminTab
        sub={adminSub}
        myUid={user.uid}
        myName={teacherName}
        thisSunday={thisSunday}
        onProfileChanged={onProfileChanged}
      />
    );
  else if (current.key === 'class') body = <ClassTab key={user.uid} {...props} />;
  else body = <BulletinTab {...props} />;

  // 머리: 편집 화면에서는 「관리 메뉴」로, 지난 주보에서는 이번 주 주보로 돌아가는 길. 그 밖에는 인사.
  const pastDate = isBulletin && sub && isDateId(sub) && sub !== thisSunday ? sub : undefined;
  const lead = section
    ? <a href={teacherHref('admin')} onClick={guarded}><Icon name="back" size={20} />관리 메뉴</a>
    : pastDate
      ? <a href={teacherHref()}><Icon name="back" size={20} />이번 주 주보</a>
      : <span>{teacherName}, 반가워요</span>;
  const title = section?.label ?? (pastDate ? formatMonthDay(pastDate) : current.label);
  // 학생 화면에 짝이 있는 관리 화면: 그 내용이 실리는 탭으로 건너가는 길(docs/intent/view-as-student.md).
  // 머리에는 이름을 다 적고, 읽어 내려가 접힌 머리줄에는 짧게 둔다. 저장 안 한 내용이 있으면 편집 화면이 먼저 묻는다.
  const seeHref = section ? studentHref(section.key) : null;
  function see(e: MouseEvent<HTMLAnchorElement>) {
    if (!seeHref) return;
    // 새 창으로 열 때는 브라우저에 맡긴다
    if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    navigate(seeHref);
  }
  // 아주 좁은 화면(350px 미만)에서는 머리의 알약이 「학생 화면」으로, 접힌 머리줄은 눈 그림만 남는다(읽어 주는 이름은 그대로)
  const seeLink = (short: boolean) => seeHref && (
    <a className={short ? s.seeShort : undefined} href={seeHref} onClick={see} aria-label="학생 화면에서 보기">
      <Icon name="eye" size={18} /><span className={short ? s.seeWord : undefined}>학생 화면{!short && <span className={s.seeWord}>에서 보기</span>}</span>
    </a>
  );
  const view = `${current.key}/${current.key === 'admin' ? section?.key ?? '' : isBulletin ? pastDate ?? '' : ''}`;

  return (
    <Shell
      view={view}
      onClickCapture={rememberScrollOnLink}
      // 작성 화면(주보·안내)은 목차·본문·미리보기를 나란히 두게 넓게, 그 밖의 일하는 화면은 조금만 넓게
      wide={section ? (section.key === 'bulletin' || section.key === 'info' ? true : 'article') : false}
      mast={
        <Mast variant={section ? 'plain' : 'short'} art={current.key === 'class' ? 'print' : current.key === 'admin' ? 'walk' : 'hang'}
          lead={lead} title={title} date={isBulletin ? (pastDate ? '지난 주보' : sundayLabel) : undefined}
          action={seeLink(false) || undefined} />
      }
      compact={section || pastDate ? <>{lead}<span>{title}</span>{seeLink(true)}</> : <><strong>{title}</strong><span>관리자</span></>}
      tabBar={
        <TabBar
          items={TABS}
          current={current.key}
          label="관리자 메뉴"
          // 지난 주보·학생 상세에서만 탭을 다시 눌러 처음으로 돌아간다. 관리에서는 쓰던 내용을 잃지 않게 그대로 둔다.
          reselect={sub !== undefined && current.key !== 'admin'}
          onChange={(k) => navigate(teacherHref(k === 'bulletin' ? undefined : k))}
        />
      }
    >
      {unsynced && <UnsyncedNotice onSignOut={onSignOut} />}
      <div className={section ? s.workPage : current.key === 'class' ? s.classPage : s.fullPage}>{body}</div>
      {current.key === 'admin' && !section && (
        <footer className={s.footer}>
          <SignOutButton variant="ghost" onSignOut={onSignOut} onUnsynced={() => setUnsynced(true)} />
        </footer>
      )}
    </Shell>
  );
}
