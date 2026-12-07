import { useLayoutEffect, useRef, type TextareaHTMLAttributes } from 'react';
import s from './GrowingTextarea.module.css';

export function GrowingTextarea({ className, value, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const input = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = input.current;
    if (!el || CSS.supports('field-sizing', 'content')) return;
    function fit() {
      if (!el || !el.clientWidth) return;
      el.style.height = 'auto';
      const style = getComputedStyle(el);
      const border = parseFloat(style.borderTopWidth) + parseFloat(style.borderBottomWidth);
      el.style.height = (el.scrollHeight + border) + 'px';
    }
    fit();
    let width = el.clientWidth;
    const observer = new ResizeObserver(() => {
      if (width === el.clientWidth) return;
      width = el.clientWidth;
      fit();
    });
    observer.observe(el);
    el.addEventListener('input', fit);
    return () => { observer.disconnect(); el.removeEventListener('input', fit); };
  }, [value]);
  return <textarea {...props} ref={input} value={value} className={[className, s.growing].filter(Boolean).join(' ')} />;
}
