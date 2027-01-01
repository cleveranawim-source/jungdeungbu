import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { describeError, useToast } from '../app/Toast';
import { useLoader } from '../app/useLoader';
import { useLeaveGuard } from '../app/leaveGuard';
import { getChurchInfo, getMemberInfo, saveInfo } from '../data/info';
import { db } from '../lib/firebase';
import { Button } from '../ui/Button';
import { ChoiceChips } from '../ui/ChoiceChips';
import { emptySheet } from '../sheet/model';
import { Contacts, Etiquette, Motto, Place, Servants, SheetLevel, Teams } from '../sheet/parts';
import sheet from '../sheet/Sheet.module.css';
import { Field, TextArea } from '../ui/Field';
import { LoadError } from '../ui/LoadError';
import { Loading } from '../ui/Loading';
import { EditorBar, EditorErrorLink } from './EditorBar';
import { InfoPairRows } from './InfoPairRows';
import { savedPairRows } from './infoPairRowsState';
import { EditorLayout, EditorSection, focusEditorSection } from './EditorLayout';
import {
  MAP_ERROR, fromSaved, moveServant, paperViewForSection, readForm, snapshot, type Form, type PaperView,
} from './infoAdminForm';
import s from './InfoAdmin.module.css';

const InfoPaper = lazy(() => import('../print/InfoPaper'));
const teamTitle = '학생임원 및 팀장';
const previewHint = '고치는 내용이 바로 보여요. 저장해야 실제 주보에 반영돼요.';

/**
 * 관리 → 중등부 안내. 표어·섬기는 분들·예배 에티켓·오시는 길·연락처를 한 번에 저장한다.
 * 공개 안내(settings/info)와 이름·번호(memberInfo/main)는 다른 문서지만 한 번에(한 배치로) 저장한다.
 * 저장 안 한 내용이 있으면 앱 안 메뉴로 나가려 할 때 그 자리에서 묻는다.
 */
export function InfoAdmin({ thisSunday }: { thisSunday: string }) {
  const { show } = useToast();
  const loaded = useLoader(
    useCallback(async () => {
      const [church, members] = await Promise.all([getChurchInfo(db), getMemberInfo(db)]);
      return { church, members };
    }, []),
  );
  const [form, setForm] = useState<Form | null>(null);
  // 마지막으로 불러오거나 저장한 값(이것과 같으면 저장 버튼이 잠긴다)
  const [base, setBase] = useState('');
  const [savedRows, setSavedRows] = useState<Pick<Form, 'people' | 'teams' | 'contacts'>>({
    people: [], teams: [], contacts: [],
  });
  const [preview, setPreview] = useState<'student' | 'paper'>('paper');
  const [paper, setPaper] = useState<PaperView>({ face: 'cover', edge: 'top' });
  const lastSection = useRef('');
  const [busy, setBusy] = useState(false);
  const [checked, setChecked] = useState(false);
  const [focusBad, setFocusBad] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  // 저장 안 한 내용이 있을 때 붙잡아 둔 이동(묻는 중이면 그 이동, 아니면 null)
  const [pending, setPending] = useState<{ go(): void; origin: Element | null } | null>(null);

  const data = loaded.data;
  useEffect(() => {
    if (!data) return;
    const f = fromSaved(data.church, data.members);
    setForm(f);
    setBase(snapshot(f));
    setSavedRows(f);
  }, [data]);

  useEffect(() => {
    if (focusBad) rootRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [focusBad]);

  const dirty = form !== null && snapshot(form) !== base;
  useLeaveGuard(useMemo(() => dirty ? (go: () => void) => {
    const origin = document.activeElement;
    setPending(previous => ({ go, origin: previous?.origin ?? origin }));
  } : null, [dirty]), true);

  if (!form) {
    if (loaded.error && !loaded.loading)
      return <LoadError error={loaded.error} onRetry={loaded.reload} />;
    return <Loading />;
  }

  const update = (patch: Partial<Form>) => setForm((f) => (f ? { ...f, ...patch } : f));
  const { church, members, mapInvalid } = readForm(form);
  const mapError = checked && mapInvalid ? MAP_ERROR : null;

  async function save() {
    const read = readForm(form!);
    if (read.mapInvalid) {
      setChecked(true);
      setFocusBad((n) => n + 1);
      show('고칠 곳이 있어요', 'error');
      return;
    }
    setBusy(true);
    try {
      await saveInfo(db, read.church, read.members);
      const saved = {
        ...fromSaved(read.church, read.members),
        people: savedPairRows(form!.people),
        teams: savedPairRows(form!.teams),
        contacts: savedPairRows(form!.contacts),
      };
      setForm((current) => (current && snapshot(current) === snapshot(form!) ? saved : current));
      setBase(snapshot(saved));
      setSavedRows(saved);
      setChecked(false);
      setPending(null);
      show('모든 주보에 반영했어요');
    } catch (e) {
      show(describeError(e), 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={s.stack} ref={rootRef} onFocusCapture={(event) => {
      // 같은 구역에서 다음 칸을 고칠 때는 직접 고른 면과 스크롤 위치를 유지한다.
      const id = event.target.closest('section[id]')?.id;
      if (!id || id === lastSection.current) return;
      const view = paperViewForSection(id);
      if (!view) return;
      lastSection.current = id;
      setPaper(view);
    }}>
      <div className={s.intro}>
        <h2>한 번 고치면 모든 주보에 반영돼요</h2>
        <p>저장하면 지난 주보를 포함한 모든 주보의 안내가 바뀌어요.</p>
      </div>
      <EditorLayout
        sections={[
          { id: 'info-motto', title: '올해 표어' },
          { id: 'info-etiquette', title: '예배 시간과 에티켓' },
          { id: 'info-place', title: '오시는 길' },
          { id: 'info-servants', title: '섬기는 분들' },
          { id: 'info-teams', title: teamTitle },
          { id: 'info-contacts', title: '연락처' },
        ]}
        mobilePreview={
          <button type="button" onClick={() => {
            setPreview('paper');
            focusEditorSection('info-preview');
          }}>주보 모양으로 보기</button>
        }
        preview={
          <div id="info-preview" className={preview === 'paper' ? s.paper : s.preview} tabIndex={-1}>
            <ChoiceChips<'student' | 'paper'>
              legend="미리보기"
              options={[{ value: 'student', label: '휴대폰 화면' }, { value: 'paper', label: '종이 주보' }]}
              value={preview}
              onChange={setPreview}
              hint={preview === 'student' && previewHint}
            />
            {preview === 'paper' ? (
              <>
                <ChoiceChips<PaperView['face']>
                  legend={<span className="sr-only">주보 면</span>}
                  options={[{ value: 'cover', label: '앞표지' }, { value: 'guide', label: '예배안내 면' }]}
                  value={paper.face}
                  onChange={(face) => setPaper({ face, edge: 'top' })}
                />
                <p className={s.hint}>{previewHint}</p>
                <Suspense fallback={<Loading />}>
                  <InfoPaper date={thisSunday} church={church} members={members} view={paper} />
                </Suspense>
              </>
            ) : (
              <div>
                <h2 className={s.previewTitle}>휴대폰에서 보일 안내</h2>
                <SheetLevel value={3}>
                  <InfoPreview m={emptySheet(thisSunday, church, members)} />
                </SheetLevel>
              </div>
            )}
          </div>
        }
      >
        <EditorSection
          id="info-motto"
          title="올해 표어"
          description="누구나 볼 수 있어요"
          tone="tint"
        >
          <div className={s.fields}>
            <Field
              label="표어"
              autoComplete="off"
              value={form.title}
              placeholder="예: 함께 지어져 가는 우리"
              onChange={(e) => update({ title: e.target.value })}
            />
            <TextArea
              label="설명"
              rows={2}
              value={form.subtitle}
              onChange={(e) => update({ subtitle: e.target.value })}
            />
            <TextArea
              label="말씀"
              rows={3}
              value={form.verse}
              onChange={(e) => update({ verse: e.target.value })}
            />
            <Field
              label="말씀 출처"
              autoComplete="off"
              value={form.ref}
              placeholder="예: 에베소서 2:21-22"
              onChange={(e) => update({ ref: e.target.value })}
            />
          </div>
        </EditorSection>

        <EditorSection
          id="info-etiquette"
          title="예배 시간과 에티켓"
          description="누구나 볼 수 있어요"
        >
          <p className={s.hint}>종이 주보의 예배안내 면에 나와요</p>
          <TextArea
            label="예배 에티켓"
            rows={5}
            value={form.etiquette}
            hint="한 줄에 하나씩 적어요. 예배 시간도 여기에 함께 안내해요."
            onChange={(e) => update({ etiquette: e.target.value })}
          />
        </EditorSection>

        <EditorSection id="info-place" title="오시는 길" description="누구나 볼 수 있어요">
          <p className={s.hint}>종이 주보에는 '예배장소'로 나와요</p>
          <div className={s.fields}>
            <Field
              label="장소 이름"
              autoComplete="off"
              value={form.placeName}
              onChange={(e) => update({ placeName: e.target.value })}
            />
            <TextArea
              rows={2}
              label="주소"
              autoComplete="off"
              value={form.address}
              onChange={(e) => update({ address: e.target.value })}
            />
            <Field
              label="지도 링크"
              autoComplete="off"
              inputMode="url"
              value={form.mapUrl}
              error={mapError}
              onChange={(e) => update({ mapUrl: e.target.value })}
            />
            <Field
              label="교회 전화"
              type="tel"
              inputMode="tel"
              autoComplete="off"
              value={form.churchPhone}
              hint="누구나 볼 수 있어요"
              onChange={(e) => update({ churchPhone: e.target.value })}
            />
          </div>
        </EditorSection>
        <EditorSection
          id="info-servants"
          title="섬기는 분들"
          description="주보 앞표지의 위쪽 표예요. 한 분씩 적은 줄은 세 분씩 나란히, 여러 분을 가운뎃점(·)이나 쉼표로 이어 적은 줄(예: 찬양팀)은 한 줄 전체로 나와요."
          tone="community"
        >
          <p className={s.hint}>주보를 여는 누구나 볼 수 있어요</p>
          <InfoPairRows
            legend="섬기는 분들"
            labelA="직책"
            labelB="이름"
            addLabel="한 줄 추가"
            rows={form.people}
            savedRows={savedRows.people}
            onChange={(people) => update({ people })}
            transfer={{ label: '아래 표로 옮기기', move: (index) => {
              setForm(moveServant(form, 'people', index));
              show('아래 표 마지막 줄로 옮겼어요');
            } }}
          />
        </EditorSection>
        <EditorSection
          id="info-teams"
          title={teamTitle}
          description="주보 앞표지의 아래쪽 표예요. 팀마다 한 줄, 이름은 가운뎃점(·)이나 쉼표로 이어 적어요."
          tone="community"
        >
          <p className={s.hint}>주보를 여는 누구나 볼 수 있어요</p>
          <InfoPairRows
            legend={teamTitle}
            labelA="팀·모임"
            labelB="이름들"
            addLabel="한 줄 추가"
            multilineB
            rows={form.teams}
            savedRows={savedRows.teams}
            onChange={(teams) => update({ teams })}
            transfer={{ label: '위 표로 옮기기', move: (index) => {
              setForm(moveServant(form, 'teams', index));
              show('위 표 마지막 줄로 옮겼어요');
            } }}
          />
        </EditorSection>
        <EditorSection
          id="info-contacts"
          title="연락처"
          description="주보를 여는 누구나 볼 수 있어요. 개인 번호는 본인께 여쭌 뒤에 실어 주세요"
        >
          <p className={s.hint}>종이 주보의 예배안내 면에 나와요</p>
          <InfoPairRows
            legend="연락처"
            labelA="이름"
            labelB="전화번호"
            addLabel="연락처 추가"
            inputModeB="tel"
            rows={form.contacts}
            savedRows={savedRows.contacts}
            onChange={(contacts) => update({ contacts })}
          />
        </EditorSection>
      </EditorLayout>
      <EditorBar
        dirty={dirty}
        note="모든 주보의 중등부 안내에 반영돼요."
        validation={
          mapError ? (
            <EditorErrorLink onClick={() => setFocusBad((n) => n + 1)}>
              지도 링크를 확인해 주세요 — 고칠 곳으로
            </EditorErrorLink>
          ) : undefined
        }
        leave={
          pending
            ? {
                onStay: () => {
                  setPending(null);
                  if (pending.origin instanceof HTMLElement) pending.origin.focus({ preventScroll: true });
                },
                onLeave: () => {
                  const { go } = pending;
                  setPending(null);
                  go();
                },
              }
            : null
        }
      >
        <Button busy={busy} disabled={!dirty} onClick={save}>
          모든 주보에 반영
        </Button>
      </EditorBar>
    </div>
  );
}

/** 누구나 보는 「안내」 화면에 실리는 모습 그대로(섬기는 분들은 「우리 반」에 실린다). */
function InfoPreview({ m }: { m: ReturnType<typeof emptySheet> }) {
  return (
    <div className={sheet.page} id="church-info">
      <Motto m={m} />
      <Place m={m} />
      <Etiquette m={m} />
      <Contacts m={m} />
      <Servants m={m} />
      <Teams m={m} />
    </div>
  );
}
