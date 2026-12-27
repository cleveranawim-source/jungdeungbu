import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import { describeError, useToast, type ErrorAudience } from '../app/Toast';
import { Button } from './Button';
import { Icon, type IconName } from './icons';
import s from './ConfirmAction.module.css';

export interface ConfirmActionProps {
  /** 처음 보이는 버튼 글자("링크 재발급") */
  label: string;
  triggerLabel?: string;
  icon?: IconName;
  /** 확인 단계에서 보이는 설명: 무슨 일이 생기는지, 되돌릴 수 있는지 */
  message: ReactNode;
  /** 확인 버튼 글자("재발급하기"). label 과 다른 말로(같은 화면에서 헷갈리지 않게) */
  confirmLabel: string;
  /** 실패하면 예외로 확인을 유지한다. 검증 오류는 false를 돌려주고 해당 입력칸으로 초점을 옮긴다. */
  onConfirm(): Promise<void | false>;
  describedBy?: string;
  successFocus?: RefObject<HTMLElement | null>;
  disabled?: boolean;
  /** 줄마다 되풀이되는 목록에서: 테두리 없는 글자 버튼(ghost)으로 조용하게. 기본은 보조 버튼 */
  quiet?: boolean;
  tone?: 'danger' | 'action';
  /** 실패 문구를 누구 말로(로그인 없이 보는 화면이면 'visitor') */
  errorAudience?: ErrorAudience;
}

/**
 * 되돌리기 어려운 행동의 줄 안 확인(브라우저 confirm 창을 쓰지 않는다).
 * 버튼을 누르면 그 자리에 설명 + 취소 + 빨간 확인 버튼이 열린다. Esc 나 취소로 닫힌다.
 */
export function ConfirmAction({ label, triggerLabel, icon, message, confirmLabel, onConfirm, disabled, describedBy, successFocus, quiet = false, tone = 'danger', errorAudience }: ConfirmActionProps) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const reopenFocus = useRef(false);
  const alive = useRef(true);
  const { show } = useToast();

  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => {
    if (open) cancelRef.current?.focus();
    else if (reopenFocus.current) { reopenFocus.current = false; triggerRef.current?.focus(); }
  }, [open]);

  function close() { reopenFocus.current = true; setOpen(false); }

  async function confirm() {
    if (busy || disabled) return;
    const box = cancelRef.current?.closest('[data-confirm-action]');
    const route = window.location.hash;
    const section = box?.closest('section');
    const main = box?.closest('main');
    setBusy(true);
    try {
      const result = await onConfirm();
      if (alive.current) setOpen(false);
      if (result === false) return;
      requestAnimationFrame(() => {
        if (window.location.hash !== route || !main?.isConnected) return;
        if (document.activeElement !== document.body && !box?.contains(document.activeElement)) return;
        const trigger = triggerRef.current;
        const target = successFocus?.current ?? (trigger && !trigger.disabled ? trigger : null);
        if (target) target.focus();
        else {
          // 삭제로 원래 행이 사라지면 현재 목록의 제목에서 다시 탐색한다.
          const heading = section?.isConnected ? section.querySelector<HTMLElement>('h2, h3') : null;
          const next = heading ?? main;
          next.tabIndex = -1;
          next.focus();
        }
      });
    } catch (e) {
      show(describeError(e, errorAudience), 'error');
    } finally {
      if (alive.current) setBusy(false);
    }
  }

  function onKeyDown(e: KeyboardEvent) {
    if (e.key === 'Escape' && !busy) { e.stopPropagation(); close(); }
  }

  if (!open) {
    return (
      <span className={s.wrap}>
        <Button ref={triggerRef} aria-label={triggerLabel} variant={tone === 'action' ? (quiet ? 'secondary' : 'primary') : quiet ? 'ghost' : 'secondary'} size="sm" className={tone === 'action' ? undefined : quiet ? `${s.trigger} ${s.quiet}` : s.trigger} disabled={disabled} aria-describedby={describedBy}
          icon={icon && <Icon name={icon} size={18} />} onClick={() => setOpen(true)}>
          {label}
        </Button>
      </span>
    );
  }
  return (
    <div className={tone === 'action' ? `${s.box} ${s.action}` : s.box} role="group" data-confirm-action="" aria-label={label} onKeyDown={onKeyDown}>
      <p className={s.message}>
        <Icon name="alert" size={20} />
        <span>{message}</span>
      </p>
      <div className={s.buttons}>
        <Button ref={cancelRef} variant="secondary" size="sm" onClick={close} disabled={busy}>취소</Button>
        <Button variant={tone === 'action' ? 'primary' : 'danger'} disabled={disabled} size="sm" busy={busy} onClick={confirm}>{confirmLabel}</Button>
      </div>
    </div>
  );
}
