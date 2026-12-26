import { useMemo, useState } from 'react';
import { useToast } from '../app/Toast';
import { DEFAULT_TITLE } from '../lib/korean';
import { Button } from '../ui/Button';
import { Disclosure } from '../ui/Disclosure';
import { TextArea } from '../ui/Field';
import { Icon } from '../ui/icons';
import { canInvite, parseBulkInvites, type InviteDirectory, type InviteRow } from './bulkInviteForm';
import s from './BulkInvite.module.css';

const labels = { ready: '등록할 줄', fix: '고칠 줄', skip: '건너뛸 줄', check: '살펴볼 줄' };

function Preview({ rows }: { rows: InviteRow[] }) {
  return (
    <table className={s.table} aria-label="초대 미리보기">
      <thead>
        <tr><th>이름</th><th>이메일</th><th>반</th><th>호칭</th><th>상태</th></tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.line}>
            <td className={s.name}>{row.name || '—'}</td>
            <td className={s.email}>{row.email || '—'}</td>
            <td><span className={s.label}>반 </span>{row.classNames || '없음'}</td>
            <td><span className={s.label}>호칭 </span>{row.title || DEFAULT_TITLE}</td>
            <td className={s[row.status]}>
              <strong>{labels[row.status]}</strong>
              {row.reason && <span className={s.reason}>{row.reason}</span>}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

interface Props {
  directory: InviteDirectory;
  read(): Promise<InviteDirectory>;
  invite(row: InviteRow): Promise<void>;
  onDone(): Promise<void>;
}

export function BulkInvite({ directory, read, invite, onDone }: Props) {
  const { show, trackWrite } = useToast();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [partial, setPartial] = useState<{ total: number; sent: InviteDirectory['invites'] } | null>(null);
  const rows = useMemo(() => {
    // 목록 새로 고침까지 실패해도 방금 저장한 주소는 재시도 대상에서 뺀다.
    return parseBulkInvites(text, { ...directory, invites: [...directory.invites, ...(partial?.sent ?? [])] });
  }, [text, directory, partial]);
  const candidates = rows.filter(canInvite);
  const fixes = rows.filter((r) => r.status === 'fix').length;
  const skipped = rows.filter((r) => r.status === 'skip').length;
  const checks = rows.filter((r) => r.status === 'check').length;
  const linked = candidates.filter((r) => r.autoLinked).length;

  async function submit() {
    if (busy || !candidates.length) return;
    setBusy(true);
    const sent: InviteDirectory['invites'] = [];
    try {
      // saveInvite는 기존 초대도 수정하므로 저장 직전에 대상과 반을 다시 대조한다.
      const latest = parseBulkInvites(text, await read()).filter(canInvite);
      if (latest.length !== candidates.length || latest.some((row, i) =>
        row.line !== candidates[i].line || row.classNames !== candidates[i].classNames ||
        row.status !== candidates[i].status || row.classIds.length !== candidates[i].classIds.length ||
        row.classIds.some((id, j) => id !== candidates[i].classIds[j])
      )) {
        show('반이나 초대 목록이 바뀌었어요. 미리보기를 다시 확인해 주세요', 'error');
        return;
      }
      for (const row of latest) {
        await invite(row);
        sent.push({ id: row.email, name: row.name });
      }
      show(`${sent.length}명을 초대했어요`);
      setText('');
      setPartial(null);
    } catch {
      setPartial({ total: candidates.length, sent });
    } finally {
      await onDone();
      setBusy(false);
    }
  }

  return (
    <Disclosure title="명단 붙여 넣기">
      <div className={s.form}>
        <p className={s.help}>한 줄에 한 분씩 이름, 이메일, 반, 호칭 순서로 적어요. 시트에서 네 칸을 복사해 붙여 넣어도 돼요.</p>
        <p className={s.help}>이메일은 선생님이 Google 로 로그인할 때 쓰는 주소여야 해요.</p>
        <TextArea
          label="선생님 명단"
          value={text}
          onChange={(e) => { setText(e.target.value); setPartial(null); }}
          rows={5}
          disabled={busy}
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          placeholder={'고하늘, sky@example.com, 1-1/1-2, 부장님\n윤새봄, spring@example.com'}
          hint="반을 비우면 담임·부담임 이름으로 찾아요. 반을 직접 적으면 그 반만 연결해요. 여러 반은 / 또는 공백으로 나누고, 호칭은 비워도 돼요."
        />
        <p className={s.help}>명단으로는 교사만 초대해요. 관리자는 위에서 한 분씩 초대해 주세요.</p>
        {rows.length > 0 && (
          <>
            <p className={s.summary} aria-live="polite">
              초대할 선생님 {candidates.length}명
              {checks > 0 && ` (살펴볼 줄 ${checks}개 포함)`}
              {fixes > 0 && `, 고칠 줄 ${fixes}개`}
              {skipped > 0 && `, 건너뛸 줄 ${skipped}개`}
            </p>
            <Preview rows={rows} />
            <p className={s.help}>반 설정의 이름과 맞아 자동으로 연결한 선생님 {linked}명</p>
            {fixes > 0 && candidates.length > 0 && (
              <p className={s.help}>고칠 줄은 빼고 초대해요. 고친 뒤 다시 붙여 넣으면 돼요.</p>
            )}
            {partial && (
              <p className={s.fix} role="alert">
                {partial.total}명 중 {partial.sent.length}명 초대했어요. 남은 줄을 다시 눌러 주세요
              </p>
            )}
            <Button variant="secondary" block busy={busy} disabled={!candidates.length}
              onClick={() => trackWrite(submit())} icon={<Icon name="mail" size={20} />}>
              {candidates.length}명 초대하기
            </Button>
          </>
        )}
      </div>
    </Disclosure>
  );
}
