import { useEffect, useRef, useState, type FormEvent, type RefObject } from 'react';
import { deleteUser, getAdditionalUserInfo, signOut, type Auth, type UserCredential } from 'firebase/auth';
import { describeError } from '../app/Toast';
import { PRAYER_NAME_MAX, PRAYER_TEXT_MAX, sendPrayer } from '../data/prayers';
import { signInAsEmulatorUser, signInWithGoogle } from '../data/teachers';
import { discardPostbox, postboxAuth, postboxDb, USING_EMULATOR } from '../lib/firebase';
import { inAppBrowser, isAndroidKakao, kakaoOpenExternalHref } from '../lib/inAppBrowser';
import { PRAYER_KEEP_DAYS } from '../lib/prayerRetention';
import { Button, LinkButton } from '../ui/Button';
import { Field, TextArea } from '../ui/Field';
import { Icon } from '../ui/icons';
import { stamp } from '../ui/motion';
import s from './PrayerSheet.module.css';

/** 이 시간 안에 닿지 않으면 보내기를 거두고 다시 누르게 한다 */
const SEND_TIMEOUT_MS = 15_000;
const NOT_SENT = '아직 보내지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요. 적은 글은 그대로 있어요.';
/** 에뮬레이터에서 계정 칸을 비워 두면 쓰는 가짜 계정 */
const EMU_EMAIL = 'visitor@example.com';
const EMU_NAME = '견본 방문자';

/**
 * 기도 통로(로그인·Firestore)는 하나라서 보내기는 한 번에 하나만 한다: 앞서 보내던 것이 끝나기 전에 새로 보내면
 * 서로의 로그인을 풀거나 통로를 끊는다. 글을 보내기 시작할 때 잠그고, 로그인을 거둔 뒤에 푼다.
 */
let sending = false;

/**
 * 기도 제목을 보내려고 한 로그인(uid)을 거둔다. 그 사이 다른 로그인으로 바뀌었으면 건드리지 않는다.
 * 이번 로그인으로 처음 생긴 계정 기록(fresh)은 지운다: 보낸 사람의 흔적이 기도 글 말고 다른 곳(Firebase 의
 * 사용자 목록)에 쌓이지 않게. 전부터 있던 계정(관리자 등)은 지우지 않는다 — 지우면 계정 ID 가 바뀌어 권한을 잃는다.
 */
async function leave(login: Auth, uid: string | undefined, fresh: boolean): Promise<void> {
  const mine = () => (login.currentUser && login.currentUser.uid === uid ? login.currentUser : null);
  const user = mine();
  if (!user) return;
  if (fresh) {
    try {
      await deleteUser(user); // 지우면서 로그아웃도 된다
      return;
    } catch { /* 지우지 못해도 로그아웃은 한다 */ }
  }
  if (mine()) await signOut(login).catch(() => undefined);
}

/** 로그인 창에서 돌아오지 못했을 때 창 안에 적을 말 */
function signInMessage(e: unknown): string {
  const code = typeof e === 'object' && e && 'code' in e ? String((e as { code: unknown }).code) : '';
  if (code.endsWith('popup-closed-by-user') || code.endsWith('cancelled-popup-request') || code.endsWith('user-cancelled')) {
    return '로그인 창이 닫혀서 아직 보내지 못했어요. 다시 누르면 로그인 창이 열려요. 적은 글은 그대로 있어요.';
  }
  if (code.endsWith('popup-blocked')) {
    return '브라우저가 로그인 창을 막았어요. 팝업을 허용하고 다시 눌러 주세요. 적은 글은 그대로 있어요.';
  }
  if (code.endsWith('network-request-failed')) return NOT_SENT;
  return '로그인하지 못해서 아직 보내지 못했어요. 잠시 뒤에 다시 눌러 주세요. 적은 글은 그대로 있어요.';
}

/** 안쪽 글이 지금 닫혀도 되는 상태인지(보내는 중·적는 중이면 아니다) */
interface Guard { busy: boolean; writing: boolean }

/**
 * 기도 제목 쓰기. 어느 화면에서든 아래에서 올라온다.
 * 읽는 사람은 목사님 한 분이다(규칙이 지킨다) — 쓰기 전에 먼저 그 말을 보인다.
 * 보낼 때 Google 계정으로 로그인한다(2027-01-01 P의 결정 — 누가 보냈는지 알 수 있게): 「보내기」를 누르면 로그인 창이
 * 열리고, 그 계정의 이메일이 글과 함께 간다. 이름 칸을 비우면 계정 이름으로 보낸다.
 * 이 로그인은 앱의 로그인과 따로이고 앱에 남기지 않는다(lib/firebase 의 postboxAuth): 보냈든 못 보냈든 바로 거두고,
 * 다시 누르면 로그인 창이 새로 열린다(앞사람의 계정으로 넘어가지 않게).
 * 카카오톡 같은 앱 안 브라우저에서는 Google 이 로그인을 막으므로, 적는 칸 대신 바깥 브라우저로 여는 법을 알려 준다.
 * 보낸 글은 이 화면에 다시 나오지 않는다.
 *
 * 적던 글과 이름은 창 안쪽(<Letter />)에만 있다. 어떤 길로 닫히든(닫기·바깥 누름·뒤로 가기) 안쪽이 사라지면서 함께 지워진다:
 * 같은 기기에서 다음에 여는 사람에게 앞사람의 글이 보이면 안 된다.
 */
export function PrayerSheet({ open, onClose }: { open: boolean; onClose(): void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const guard = useRef<Guard>({ busy: false, writing: false });

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open) {
      guard.current = { busy: false, writing: false };
      if (el.open) el.close();
    }
  }, [open]);

  // 적던 글이 있으면 「닫기」를 눌러야만 닫힌다(바깥을 잘못 눌러 글이 사라지지 않게)
  const mayClose = () => !guard.current.busy && !guard.current.writing;

  return (
    <dialog
      ref={dialog}
      className={s.sheet}
      aria-labelledby="prayer-title"
      onCancel={(e) => { e.preventDefault(); if (mayClose()) onClose(); }}
      // 브라우저가 스스로 닫은 경우(Esc 를 거듭 누를 때 등)에도 화면 상태를 맞춘다.
      // 닫힘 알림은 한 박자 늦게 온다: 그 사이 다시 열렸으면(지금 열려 있으면) 지난 알림이므로 넘긴다.
      onClose={() => { if (open && !dialog.current?.open) onClose(); }}
      // 바깥(어두운 곳)을 누르면 닫는다. 적던 글이 있을 때는 닫지 않는다
      onClick={(e) => { if (e.target === e.currentTarget && mayClose()) onClose(); }}
    >
      {open && <Letter guard={guard} onClose={onClose} />}
    </dialog>
  );
}

function Letter({ guard, onClose }: { guard: RefObject<Guard>; onClose(): void }) {
  const check = useRef<HTMLSpanElement>(null);
  const sentBox = useRef<HTMLDivElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const again = useRef(false);
  /**
   * 지금 기다리는 보내기의 번호. 로그인을 기다리다 그만두거나(취소) 창이 닫히면 번호가 바뀐다:
   * 뒤늦게 돌아온 로그인은 글을 보내지 않고 바로 거둔다.
   */
  const attempt = useRef(0);
  /** 방금 보낸 계정: 어느 계정으로 갔는지 보낸 뒤에 한 번 보여 준다 */
  const [sentAs, setSentAs] = useState('');
  const [name, setName] = useState('');
  const [text, setText] = useState('');
  const [emuEmail, setEmuEmail] = useState('');
  const [inApp] = useState(() => inAppBrowser(navigator.userAgent));
  /** signing = 로그인 창을 기다리는 중(그만둘 수 있다), sending = 글을 보내는 중(닫을 수 없다) */
  const [phase, setPhase] = useState<'idle' | 'signing' | 'sending'>('idle');
  const busy = phase !== 'idle';
  const [fieldError, setFieldError] = useState<string | null>(null);
  // 보내지 못했다는 말은 창 안에 적는다: 창이 화면 맨 위 층이라 바깥의 알림 쪽지는 가려진다
  const [sendError, setSendError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const writing = !sent && (text.trim() !== '' || name.trim() !== '');

  useEffect(() => { guard.current = { busy: phase === 'sending', writing }; });
  // 로그인 창은 누른 그 자리에서 열려야 하므로(기다렸다 열면 브라우저가 막는다) 창을 열 때 미리 준비해 둔다.
  // 창이 닫히면 기다리던 로그인은 버린다(돌아와도 보내지 않는다). 이미 보내기 시작한 글은 끝까지 보내고 로그인을 거둔다.
  useEffect(() => {
    if (!inApp) postboxAuth();
    return () => { attempt.current += 1; };
  }, [inApp]);
  // 누른 단추가 사라지는 때에는 초점을 새 자리로 옮긴다(보낸 뒤에는 확인 글, 하나 더 쓸 때는 글 칸)
  useEffect(() => {
    if (sent) {
      stamp(check.current, 60);
      sentBox.current?.focus({ preventScroll: true });
    } else if (again.current) {
      again.current = false;
      form.current?.querySelector('textarea')?.focus({ preventScroll: true });
    }
  }, [sent]);

  /** 로그인 창을 기다리다 그만둔다(창을 못 찾겠거나 다른 탭에 두고 돌아왔을 때). 적은 글은 그대로다. */
  function cancelSignIn() {
    attempt.current += 1;
    setPhase('idle');
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const body = text.trim();
    if (!body) {
      setFieldError('기도 제목을 적어 주세요');
      return;
    }
    setSendError(null);
    // 기기에 남기지 않는 통로라 「연결되면 보내 둘게요」를 약속할 수 없다: 오프라인이면 받아 두지 않는다
    if (!navigator.onLine) {
      setSendError(NOT_SENT);
      return;
    }
    if (sending) {
      setSendError('앞서 보내던 글을 마무리하고 있어요. 잠시 뒤에 다시 눌러 주세요. 적은 글은 그대로 있어요.');
      return;
    }
    const mine = ++attempt.current;
    const current = () => attempt.current === mine;
    const login = postboxAuth();
    setPhase('signing');
    let timer: ReturnType<typeof setTimeout> | undefined;
    let uid: string | undefined;
    let fresh = false;
    let locked = false;
    try {
      // 누를 때마다 새로 로그인한다: 앞서 남은 로그인이 있더라도 그 계정으로 넘어가지 않는다.
      // (로그인 창은 누른 자리에서 바로 열려야 하므로 로그아웃을 기다리지 않고 잇는다 — SDK 가 차례대로 처리한다)
      if (login.currentUser) void signOut(login).catch(() => undefined);
      let signedIn: UserCredential;
      try {
        signedIn = await (USING_EMULATOR
          ? signInAsEmulatorUser(login, emuEmail.trim() || EMU_EMAIL, EMU_NAME)
          : signInWithGoogle(login, { chooseAccount: true }));
      } catch (err) {
        if (current()) setSendError(signInMessage(err));
        return;
      }
      const user = signedIn.user;
      uid = user.uid;
      fresh = getAdditionalUserInfo(signedIn)?.isNewUser === true;
      // 기다리는 사이 그만두었거나 창을 닫았으면 보내지 않는다
      if (!current()) return;
      if (login.currentUser?.uid !== uid || sending) {
        setSendError('로그인이 풀려서 아직 보내지 못했어요. 다시 눌러 주세요. 적은 글은 그대로 있어요.');
        return;
      }
      if (!user.email) {
        setSendError('이메일 주소가 있는 Google 계정으로 로그인해 주세요. 적은 글은 그대로 있어요.');
        return;
      }
      sending = locked = true;
      setPhase('sending');
      // 이름을 적지 않았으면 계정 이름으로, 그것도 없으면 이메일 앞부분으로 보낸다
      const from = name.trim() || user.displayName?.trim() || user.email.split('@')[0];
      const timeout = new Promise<'timeout'>((resolve) => { timer = setTimeout(() => resolve('timeout'), SEND_TIMEOUT_MS); });
      const result = await Promise.race([sendPrayer(postboxDb(), { name: from, email: user.email, text: body }), timeout]);
      if (result === 'timeout') {
        await discardPostbox();
        setSendError(NOT_SENT);
        return;
      }
      // 같은 기기를 쓰는 다음 사람에게 앞사람의 글·이름이 남지 않게 비운다(보낸 계정만 확인용으로 한 번 보인다)
      setSentAs(user.email);
      setText('');
      setName('');
      setEmuEmail('');
      setSent(true);
    } catch (err) {
      setSendError(describeError(err, 'visitor'));
    } finally {
      clearTimeout(timer);
      if (current()) setPhase('idle');
      // 보냈든 못 보냈든 로그인은 바로 거둔다: 다시 누르면 로그인 창이 새로 열린다
      const left = leave(login, uid, fresh);
      if (locked) void left.finally(() => { sending = false; });
    }
  }

  if (sent) {
    return (
      <div ref={sentBox} className={s.sent} role="status" tabIndex={-1}>
        <span ref={check} className={s.stamp} aria-hidden="true"><Icon name="check" size={28} stroke={2.6} /></span>
        <h2 id="prayer-title">함께 기도할게요</h2>
        <p><b className={s.account} data-account>{sentAs}</b> 계정으로 목사님께 전했어요. 보낸 글은 이 화면에 다시 나오지 않아요.</p>
        <p className={s.shared}>함께 쓰는 기기라면 Google에서도 로그아웃해 주세요.</p>
        <div className={s.after}>
          <Button variant="secondary" onClick={() => { again.current = true; setSentAs(''); setSent(false); }}>하나 더 보내기</Button>
          <Button onClick={onClose}>닫기</Button>
        </div>
      </div>
    );
  }
  return (
    <form ref={form} className={s.letter} onSubmit={submit} noValidate>
      <div className={s.head}>
        <h2 id="prayer-title">기도 제목</h2>
        <button type="button" className={s.close} aria-label="닫기" disabled={phase === 'sending'} onClick={onClose}>
          <Icon name="close" />
        </button>
      </div>
      {/* 쓰기 전에: 누가 읽는지 먼저 말한다 */}
      <p className={s.privacy}>
        <b>목사님 한 분만 읽어요.</b> 다른 사람에게는 보이지 않고, 보낸 글은 다시 볼 수 없어요.
        {' '}보낼 때 Google 계정으로 로그인하고, 그 계정의 <b>이메일 주소</b>가 글과 함께 목사님께 전해져요.
      </p>
      {/* 무엇을 받아 어디에 쓰고 언제 지우는지(2027-01-01 P의 결정: 보호자에게 알리고, 석 달 뒤 지운다) */}
      <details className={s.policy}>
        <summary>보낸 글과 이메일은 어떻게 되나요?</summary>
        <dl>
          <div><dt>받는 것</dt><dd>기도 제목, 이름, Google 계정의 이메일 주소</dd></div>
          <div><dt>쓰는 곳</dt><dd>누가 보냈는지 알고 기도하는 데에만 써요</dd></div>
          <div><dt>보는 사람</dt><dd>목사님 한 분</dd></div>
          <div><dt>지우는 때</dt><dd>보낸 날부터 {PRAYER_KEEP_DAYS}일이 지나면 지워요</dd></div>
          <div><dt>먼저 지우려면</dt><dd>목사님께 말하면 바로 지워요</dd></div>
        </dl>
      </details>
      {inApp ? <OpenOutside kakao={inApp === 'kakao'} /> : (<>
      <fieldset className={s.fields} disabled={busy}>
        <TextArea
          label="기도 제목"
          placeholder="예) 이번 주 시험을 차분하게 볼 수 있게"
          value={text}
          maxLength={PRAYER_TEXT_MAX}
          showCount
          error={fieldError}
          hint={`${PRAYER_TEXT_MAX}자까지 쓸 수 있어요`}
          onChange={(e) => {
            setText(e.target.value);
            if (fieldError) setFieldError(null);
          }}
        />
        <Field
          label="이름"
          placeholder="예) 2학년 1반 김하늘"
          value={name}
          maxLength={PRAYER_NAME_MAX}
          autoComplete="off"
          hint="비워 두면 Google 계정에 적힌 이름으로 보내요"
          onChange={(e) => setName(e.target.value)}
        />
        {USING_EMULATOR && (
          <Field
            label="에뮬레이터 계정"
            type="email"
            placeholder={EMU_EMAIL}
            value={emuEmail}
            autoComplete="off"
            hint="에뮬레이터에서만 보여요. Google 로그인 대신 이 주소로 보내요"
            onChange={(e) => setEmuEmail(e.target.value)}
          />
        )}
      </fieldset>
      {sendError && <p className={s.failed} role="alert"><Icon name="info" size={19} />{sendError}</p>}
      <Button type="submit" block busy={busy}>목사님께 보내기</Button>
      {phase === 'signing' ? (
        <p className={s.next}>
          Google 로그인 창에서 계정을 골라 주세요. 창이 보이지 않으면{' '}
          <button type="button" className={s.cancel} onClick={cancelSignIn}>로그인 취소</button>를 누르고 다시 보내 주세요.
        </p>
      ) : (
        <p className={s.next}>누르면 Google 로그인 창이 열리고, 고른 계정으로 보내요. 이 앱에는 로그인을 남기지 않아요.</p>
      )}
      </>)}
    </form>
  );
}

/**
 * 앱 안 브라우저(카카오톡 등): Google 이 로그인을 막아 여기서는 보낼 수 없다. 적기 전에 먼저 알리고,
 * 바깥 브라우저에서 이 창이 바로 열리는 주소를 준다. 알림 쪽지는 창에 가려지므로 복사 결과도 창 안에 적는다.
 */
function OpenOutside({ kakao }: { kakao: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [copied, setCopied] = useState<'yes' | 'no' | null>(null);
  const url = `${location.origin}${location.pathname}#/prayer`;
  const external = isAndroidKakao(navigator.userAgent) ? kakaoOpenExternalHref(url) : null;

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied('yes');
    } catch {
      input.current?.focus();
      input.current?.select();
      setCopied('no');
    }
  }

  return (
    <div className={s.outside}>
      <p className={s.failed} role="note">
        <Icon name="info" size={19} />
        <span>
          {kakao ? '카카오톡' : '이 앱'} 안에서는 Google 로그인이 안 돼서 보낼 수 없어요. 오른쪽 위 메뉴에서
          {' '}'다른 브라우저로 열기'를 누르거나, 아래 주소를 Safari나 Chrome에 붙여 넣어 주세요.
        </span>
      </p>
      {external && (
        <LinkButton href={external} block icon={<Icon name="link" />}>Chrome으로 열기</LinkButton>
      )}
      <Field
        ref={input}
        label="기도 제목 쓰는 주소"
        readOnly
        value={url}
        onFocus={(e) => e.currentTarget.select()}
      />
      <Button type="button" variant={external ? 'secondary' : 'primary'} block icon={<Icon name="copy" size={20} />} onClick={copy}>
        주소 복사
      </Button>
      <p className={s.next} role="status">
        {copied === 'yes' && '주소를 복사했어요. Safari나 Chrome 주소창에 붙여 넣어 주세요.'}
        {copied === 'no' && '복사하지 못했어요. 주소 칸을 길게 눌러 복사해 주세요.'}
      </p>
    </div>
  );
}
