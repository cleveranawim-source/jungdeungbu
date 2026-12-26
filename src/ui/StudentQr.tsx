import { useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Button } from './Button';
import { QrCode } from './QrCode';
import type { ShareLinkProps } from './ShareLink';
import s from './StudentQr.module.css';

export default function StudentQr({ token, name, className, classmates, onClose }: ShareLinkProps & {
  onClose(): void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const [selected, setSelected] = useState(token);
  const index = classmates?.findIndex((st) => st.id === selected) ?? -1;
  const student = index < 0 || selected === token ? { id: token, name } : classmates![index];

  function close() {
    dialog.current?.close();
    onClose();
  }

  useLayoutEffect(() => {
    const el = dialog.current!;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    el.showModal();
    return () => {
      el.close();
      document.body.style.overflow = previous;
    };
  }, []);

  return createPortal(
    <dialog ref={dialog} role="dialog" aria-modal="true" aria-labelledby={title} className={s.dialog}
      onCancel={(e) => { e.preventDefault(); close(); }}
      onKeyDown={(e) => {
        if (e.key !== 'Tab') return;
        const buttons = e.currentTarget.querySelectorAll<HTMLButtonElement>('button:enabled');
        const first = buttons[0];
        const last = buttons[buttons.length - 1];
        if (document.activeElement === (e.shiftKey ? first : last) || document.activeElement === document.body) {
          e.preventDefault();
          (e.shiftKey ? last : first).focus();
        }
      }}>
      <div className={s.content}>
        <div aria-live="polite" aria-atomic="true">
          <p className={s.className}>{className}</p>
          <h2 id={title}>{student.name}</h2>
        </div>
        <QrCode id={student.id} name={student.name} />
        <p>학생 휴대폰 카메라로 찍으면 {student.name}의 화면이 열려요</p>
        {classmates && classmates.length > 1 && index >= 0 && (
          <div className={s.navigation}>
            <Button variant="secondary" disabled={!index}
              onClick={() => setSelected(classmates[index - 1].id)}>이전 학생</Button>
            <span>{index + 1} / {classmates.length}</span>
            <Button disabled={index === classmates.length - 1}
              onClick={() => setSelected(classmates[index + 1].id)}>다음 학생</Button>
          </div>
        )}
        <Button block variant="ghost" onClick={close}>닫기</Button>
      </div>
    </dialog>,
    document.body,
  );
}
