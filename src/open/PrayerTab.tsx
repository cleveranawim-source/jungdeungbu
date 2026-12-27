import { useState, type FormEvent } from 'react';
import { describeError, useToast } from '../app/Toast';
import { PRAYER_NAME_MAX, PRAYER_TEXT_MAX, sendPrayer } from '../data/prayers';
import { discardPostbox, postboxDb } from '../lib/firebase';
import { Button } from '../ui/Button';
import { Field, TextArea } from '../ui/Field';
import { Icon } from '../ui/icons';
import { InkArt } from '../ui/InkArt';
import s from './PrayerTab.module.css';

/** 이 시간 안에 닿지 않으면 보내기를 거두고 다시 누르게 한다 */
const SEND_TIMEOUT_MS = 15_000;
const NOT_SENT = '아직 보내지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요. 적은 글은 그대로 있어요.';

/**
 * 기도: 누구나 적어 보내고, 읽는 사람은 목사님 한 분이다(규칙이 지킨다). 보낸 글은 이 화면에 다시 나오지 않는다.
 * 이름은 비워도 된다.
 */
export function PrayerTab() {
  const { show } = useToast();
  const [name, setName] = useState('');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const body = text.trim();
    if (!body) {
      setFieldError('기도 제목을 적어 주세요');
      return;
    }
    // 기기에 남기지 않는 통로라 「연결되면 보내 둘게요」를 약속할 수 없다: 오프라인이면 받아 두지 않는다
    if (!navigator.onLine) {
      show(NOT_SENT, 'error');
      return;
    }
    setBusy(true);
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const timeout = new Promise<'timeout'>((resolve) => { timer = setTimeout(() => resolve('timeout'), SEND_TIMEOUT_MS); });
      const result = await Promise.race([sendPrayer(postboxDb(), { name, text: body }), timeout]);
      if (result === 'timeout') {
        await discardPostbox();
        show(NOT_SENT, 'error');
        return;
      }
      // 같은 기기를 쓰는 다음 사람에게 앞사람의 이름이 보이지 않게 둘 다 비운다
      setText('');
      setName('');
      setSent(true);
    } catch (err) {
      show(describeError(err, 'visitor'), 'error');
    } finally {
      clearTimeout(timer);
      setBusy(false);
    }
  }

  return (
    <div className={s.layout}>
      <section className={s.clearing}>
        <header className={s.grove}>
          <h2>작은 마음도 들려주세요</h2>
          <div className={s.groveArt}><InkArt scene="prayer" /></div>
        </header>
        {sent ? (
          <div className={s.sent} role="status">
            <span className={s.stamp} aria-hidden="true"><Icon name="check" size={26} /></span>
            <h3><span>목사님께 전했어요</span></h3>
            <p>보낸 글은 목사님만 읽고, 이 화면에는 다시 나오지 않아요.</p>
            <Button variant="secondary" onClick={() => setSent(false)}>
              하나 더 보내기
            </Button>
          </div>
        ) : (
          <form className={s.form} onSubmit={submit} noValidate>
            <p className={s.hint}>
              여기 적은 글은 <b>목사님만</b> 읽어요. 다른 사람에게는 보이지 않아요.
            </p>
            <fieldset className={s.fields} disabled={busy}>
              <TextArea
                label="기도 제목"
                placeholder="예) 이번 주 시험을 차분하게 볼 수 있게"
                value={text}
                maxLength={PRAYER_TEXT_MAX}
                showCount
                className={s.letter}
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
            <Button type="submit" block busy={busy}>
              목사님께 보내기
            </Button>
          </form>
        )}
      </section>
    </div>
  );
}
