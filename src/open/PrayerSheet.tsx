import { useEffect, useRef, useState, type FormEvent, type RefObject } from 'react';
import { describeError } from '../app/Toast';
import { PRAYER_NAME_MAX, PRAYER_TEXT_MAX, sendPrayer } from '../data/prayers';
import { discardPostbox, postboxDb } from '../lib/firebase';
import { Button } from '../ui/Button';
import { Field, TextArea } from '../ui/Field';
import { Icon } from '../ui/icons';
import { stamp } from '../ui/motion';
import s from './PrayerSheet.module.css';

/** 이 시간 안에 닿지 않으면 보내기를 거두고 다시 누르게 한다 */
const SEND_TIMEOUT_MS = 15_000;
const NOT_SENT = '아직 보내지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요. 적은 글은 그대로 있어요.';

/** 안쪽 글이 지금 닫혀도 되는 상태인지(보내는 중·적는 중이면 아니다) */
interface Guard { busy: boolean; writing: boolean }

/**
 * 기도 제목 쓰기. 어느 화면에서든 아래에서 올라온다.
 * 누구나 적어 보내고, 읽는 사람은 목사님 한 분이다(규칙이 지킨다) — 쓰기 전에 먼저 그 말을 보인다.
 * 보낸 글은 이 화면에 다시 나오지 않는다. 이름은 비워도 된다.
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
  const [name, setName] = useState('');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [fieldError, setFieldError] = useState<string | null>(null);
  // 보내지 못했다는 말은 창 안에 적는다: 창이 화면 맨 위 층이라 바깥의 알림 쪽지는 가려진다
  const [sendError, setSendError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const writing = !sent && (text.trim() !== '' || name.trim() !== '');

  useEffect(() => { guard.current = { busy, writing }; });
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
    setBusy(true);
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const timeout = new Promise<'timeout'>((resolve) => { timer = setTimeout(() => resolve('timeout'), SEND_TIMEOUT_MS); });
      const result = await Promise.race([sendPrayer(postboxDb(), { name, text: body }), timeout]);
      if (result === 'timeout') {
        await discardPostbox();
        setSendError(NOT_SENT);
        return;
      }
      // 같은 기기를 쓰는 다음 사람에게 앞사람의 글과 이름이 보이지 않게 둘 다 비운다
      setText('');
      setName('');
      setSent(true);
    } catch (err) {
      setSendError(describeError(err, 'visitor'));
    } finally {
      clearTimeout(timer);
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <div ref={sentBox} className={s.sent} role="status" tabIndex={-1}>
        <span ref={check} className={s.stamp} aria-hidden="true"><Icon name="check" size={28} stroke={2.6} /></span>
        <h2 id="prayer-title">함께 기도할게요</h2>
        <p>목사님께 전했어요. 보낸 글은 이 화면에 다시 나오지 않아요.</p>
        <div className={s.after}>
          <Button variant="secondary" onClick={() => { again.current = true; setSent(false); }}>하나 더 보내기</Button>
          <Button onClick={onClose}>닫기</Button>
        </div>
      </div>
    );
  }
  return (
    <form ref={form} className={s.letter} onSubmit={submit} noValidate>
      <div className={s.head}>
        <h2 id="prayer-title">기도 제목</h2>
        <button type="button" className={s.close} aria-label="닫기" disabled={busy} onClick={onClose}>
          <Icon name="close" />
        </button>
      </div>
      {/* 쓰기 전에: 누가 읽는지 먼저 말한다 */}
      <p className={s.privacy}>
        <b>목사님 한 분만 읽어요.</b> 다른 사람에게는 보이지 않고, 보낸 글은 다시 볼 수 없어요. 이름은 안 적어도 돼요.
      </p>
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
          placeholder="적지 않아도 돼요"
          value={name}
          maxLength={PRAYER_NAME_MAX}
          autoComplete="off"
          hint="이름을 적으면 목사님이 누구를 위해 기도할지 알 수 있어요"
          onChange={(e) => setName(e.target.value)}
        />
      </fieldset>
      {sendError && <p className={s.failed} role="alert"><Icon name="info" size={19} />{sendError}</p>}
      <Button type="submit" block busy={busy}>목사님께 보내기</Button>
    </form>
  );
}
