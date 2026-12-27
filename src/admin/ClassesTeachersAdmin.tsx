import { useCallback, useState, type FormEvent } from 'react';
import { describeError, useToast } from '../app/Toast';
import { useLoader } from '../app/useLoader';
import { createClass, listClasses, updateClass } from '../data/classes';
import {
  deleteInvite,
  listInvites,
  listTeachers,
  removeTeacher,
  saveInvite,
  saveTeacherProfile,
} from '../data/teachers';
import { classStaff } from '../lib/classTeachers';
import { db } from '../lib/firebase';
import { withTitle } from '../lib/korean';
import type { ClassDoc, Invite, Role, Teacher, WithId } from '../types';
import { Button } from '../ui/Button';
import { SectionJump } from '../ui/SectionJump';
import { Card } from '../ui/Card';
import { ChoiceChips } from '../ui/ChoiceChips';
import { ConfirmAction } from '../ui/ConfirmAction';
import { Field } from '../ui/Field';
import { Icon } from '../ui/icons';
import { List, ListRow } from '../ui/List';
import { LoadError } from '../ui/LoadError';
import { Loading } from '../ui/Loading';
import s from './ClassesTeachersAdmin.module.css';
import { TitleField } from './TitleField';

type Cls = WithId<ClassDoc>;
type StaffFields = Required<Pick<ClassDoc, 'homeroom' | 'assistant'>>;

function classSummary(cls: ClassDoc) {
  const { homeroom, assistant } = classStaff(cls);
  const parts = [`${cls.grade}학년, 순서 ${cls.order}`];
  if (homeroom.length) parts.push('담임 ' + homeroom.join(' · '));
  if (assistant.length) parts.push('부담임 ' + assistant.join(' · '));
  return parts.join(' · ');
}

// 로그인해서 쓰는 사람은 관리자뿐이다. 예전에 초대한 '교사' 계정은 남아 있어도 할 수 있는 일이 없다.
const ROLE_LABEL: Record<Role, string> = { teacher: '권한 없음', admin: '관리자' };
const ROLE_CHOICES = [
  { value: 'admin', label: '관리자' },
  { value: 'teacher', label: '권한 없음' },
] as const;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function loadAll() {
  const [classes, invites, teachers] = await Promise.all([
    listClasses(db),
    listInvites(db),
    listTeachers(db),
  ]);
  return { classes, invites, teachers };
}

/**
 * 관리 → 반·관리자: 반 목록(고치기·추가), 관리자 초대(대기 중 초대 고치기·취소),
 * 로그인한 계정(이름·호칭·권한, 내보내기). 내 줄에서는 내 이름·호칭만 고친다.
 */
export function ClassesTeachersAdmin({
  myUid,
  onProfileChanged,
}: {
  myUid: string;
  onProfileChanged(): Promise<void>;
}) {
  const { data, error, loading, reload } = useLoader(useCallback(loadAll, []));
  const [open, setOpen] = useState<string | null>(null); // 펼친 줄: 'c:반ID' | 'i:이메일' | 't:uid'
  const toggle = (k: string) => setOpen((o) => (o === k ? null : k));

  if (!data) {
    if (error) return <LoadError error={error} onRetry={reload} />;
    return <Loading />;
  }
  const { classes, invites, teachers } = data;
  const registered = new Set(teachers.map((t) => t.email.toLowerCase()));
  const pending = invites.filter((i) => !registered.has(i.id));

  return (
    <div className={s.stack} aria-busy={loading || undefined}>
      <div className={s.jumps}>
        <SectionJump mobile target="new-class">새 반으로 이동</SectionJump>
        <SectionJump mobile target="new-invite">관리자 초대로 이동</SectionJump>
      </div>
      <Card title="반" tone="work">
        {classes.length === 0 ? (
          <p className={s.muted}>아직 반이 없어요. 아래에서 첫 반을 만들어 주세요.</p>
        ) : (
          <List label="반 목록">
            {classes.map((c) => (
              <ListRow
                key={c.id}
                title={c.name}
                meta={classSummary(c)}
                open={open === `c:${c.id}`}
                onToggle={() => toggle(`c:${c.id}`)}
              >
                <ClassEdit
                  cls={c}
                  otherNames={classes.filter((o) => o.id !== c.id).map((o) => o.name)}
                  onSaved={async () => {
                    setOpen(null);
                    await reload();
                  }}
                />
              </ListRow>
            ))}
          </List>
        )}
        <NewClass
          nextOrder={Math.max(0, ...classes.map((c) => c.order)) + 1}
          classNames={classes.map((c) => c.name)}
          onAdded={reload}
        />
      </Card>

      <Card title="관리자 초대" tone="work">
        <NewInvite invited={new Set(invites.map((i) => i.id))} registered={registered} onSaved={reload} />
        {pending.length > 0 && (
          <div className={s.sub}>
            <h3>아직 로그인하지 않은 초대</h3>
            <List label="대기 중인 초대">
              {pending.map((inv) => (
                <ListRow
                  key={inv.id}
                  title={withTitle(inv.name, inv.title)}
                  meta={inv.id}
                  aside={ROLE_LABEL[inv.role]}
                  open={open === `i:${inv.id}`}
                  onToggle={() => toggle(`i:${inv.id}`)}
                >
                  <InviteEdit
                    invite={inv}
                    onDone={async () => {
                      setOpen(null);
                      await reload();
                    }}
                  />
                </ListRow>
              ))}
            </List>
          </div>
        )}
      </Card>

      <Card title="로그인한 계정" tone="work">
        {teachers.length === 0 ? (
          <p className={s.muted}>초대받은 분이 로그인하면 여기에 보여요.</p>
        ) : (
          <List label="로그인한 계정">
            {teachers.map((t) => (
              <ListRow
                key={t.id}
                title={
                  t.id === myUid ? `${withTitle(t.name, t.title)} (나)` : withTitle(t.name, t.title)
                }
                meta={t.email}
                aside={ROLE_LABEL[t.role]}
                open={open === `t:${t.id}`}
                onToggle={() => toggle(`t:${t.id}`)}
              >
                {t.id === myUid ? (
                  <SelfEdit
                    teacher={t}
                    onDone={async () => {
                      setOpen(null);
                      await Promise.all([reload(), onProfileChanged()]);
                    }}
                  />
                ) : (
                  <TeacherEdit
                    teacher={t}
                    onDone={async () => {
                      setOpen(null);
                      await reload();
                    }}
                  />
                )}
              </ListRow>
            ))}
          </List>
        )}
      </Card>
    </div>
  );
}

/** 학년·순서: 1 이상의 정수만 */
function toPositiveInt(raw: string): number | null {
  const n = Number(raw);
  return Number.isInteger(n) && n >= 1 ? n : null;
}

function ClassFields({
  name,
  grade,
  order,
  staff,
  onStaff,
  onName,
  onGrade,
  onOrder,
  errors,
}: {
  name: string;
  grade: string;
  order: string;
  staff: StaffFields;
  onStaff(value: StaffFields): void;
  onName(v: string): void;
  onGrade(v: string): void;
  onOrder(v: string): void;
  errors: { name?: string; grade?: string; order?: string };
}) {
  return (
    <>
      <Field
        label="반 이름"
        value={name}
        onChange={(e) => onName(e.target.value)}
        placeholder="예: 1학년 4반"
        autoComplete="off"
        maxLength={30}
        error={errors.name}
      />
      <div className={s.pair}>
        <Field
          label="학년"
          inputMode="numeric"
          value={grade}
          onChange={(e) => onGrade(e.target.value)}
          error={errors.grade}
        />
        <Field
          label="순서"
          inputMode="numeric"
          value={order}
          onChange={(e) => onOrder(e.target.value)}
          hint="목록에 보이는 차례"
          error={errors.order}
        />
      </div>
      <div className={s.pair}>
        <Field label="담임" autoComplete="off" maxLength={40} value={staff.homeroom}
          onChange={(e) => onStaff({ ...staff, homeroom: e.target.value })} />
        <Field label="부담임" autoComplete="off" maxLength={40} value={staff.assistant}
          onChange={(e) => onStaff({ ...staff, assistant: e.target.value })} />
      </div>
      <p className={s.muted}>이름만 적어요. 두 분이면 가운뎃점(·)이나 쉼표로 이어요. 선생님을 초대할 때 이름이 같으면 이 반에 자동으로 연결돼요.</p>
    </>
  );
}

/** otherNames: 이 반을 뺀 나머지 반 이름들(같은 이름이면 일괄 등록·고르기에서 어느 반인지 알 수 없다) */
function validateClass(name: string, grade: string, order: string, otherNames: readonly string[], originalOrder?: number) {
  const errors: { name?: string; grade?: string; order?: string } = {};
  if (!name.trim()) errors.name = '반 이름을 적어 주세요';
  else if (otherNames.some((n) => n.trim() === name.trim()))
    errors.name = '같은 이름의 반이 이미 있어요';
  if (toPositiveInt(grade) === null) errors.grade = '1 이상의 숫자로 적어 주세요';
  // 예전 목록은 0부터 시작하기도 한다. 이름만 고칠 때에는 원래 순서를 유지한다.
  const keepZero = originalOrder === 0 && order.trim() === '0';
  if (!keepZero && toPositiveInt(order) === null) errors.order = '1 이상의 숫자로 적어 주세요';
  return errors;
}

function NewClass({
  nextOrder,
  classNames,
  onAdded,
}: {
  nextOrder: number;
  classNames: string[];
  onAdded(): Promise<void>;
}) {
  const { show } = useToast();
  const [name, setName] = useState('');
  const [grade, setGrade] = useState('1');
  const [order, setOrder] = useState<string | null>(null); // null = 다음 순서 자동
  const [staff, setStaff] = useState({ homeroom: '', assistant: '' });
  const [errors, setErrors] = useState<ReturnType<typeof validateClass>>({});
  const [busy, setBusy] = useState(false);
  const orderValue = order ?? String(nextOrder);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const errs = validateClass(name, grade, orderValue, classNames);
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      await createClass(db, {
        name: name.trim(),
        grade: toPositiveInt(grade)!,
        order: toPositiveInt(orderValue)!,
        homeroom: staff.homeroom.trim(),
        assistant: staff.assistant.trim(),
      });
      show('반을 추가했어요');
      setName('');
      setOrder(null);
      setStaff({ homeroom: '', assistant: '' });
      await onAdded();
    } catch (err) {
      show(describeError(err), 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form id="new-class" tabIndex={-1} className={s.form} onSubmit={submit} noValidate aria-label="새 반">
      <h3>새 반</h3>
      <ClassFields
        name={name}
        grade={grade}
        order={orderValue}
        staff={staff}
        onStaff={setStaff}
        errors={errors}
        onName={setName}
        onGrade={setGrade}
        onOrder={setOrder}
      />
      <Button type="submit" block busy={busy} icon={<Icon name="plus" size={20} />}>
        반 추가
      </Button>
    </form>
  );
}

function ClassEdit({
  cls,
  otherNames,
  onSaved,
}: {
  cls: Cls;
  otherNames: string[];
  onSaved(): Promise<void>;
}) {
  const { show } = useToast();
  const [name, setName] = useState(cls.name);
  const [grade, setGrade] = useState(String(cls.grade));
  const [order, setOrder] = useState(String(cls.order));
  const [staff, setStaff] = useState({ homeroom: cls.homeroom ?? '', assistant: cls.assistant ?? '' });
  const [errors, setErrors] = useState<ReturnType<typeof validateClass>>({});
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const errs = validateClass(name, grade, order, otherNames, cls.order);
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      await updateClass(db, cls.id, {
        name: name.trim(),
        grade: toPositiveInt(grade)!,
        order: Number(order),
        homeroom: staff.homeroom.trim(),
        assistant: staff.assistant.trim(),
      });
      show('반을 고쳤어요');
      await onSaved();
    } catch (err) {
      show(describeError(err), 'error');
      setBusy(false);
    }
  }

  return (
    <form className={s.form} onSubmit={submit} noValidate>
      <ClassFields
        name={name}
        grade={grade}
        order={order}
        staff={staff}
        onStaff={setStaff}
        errors={errors}
        onName={setName}
        onGrade={setGrade}
        onOrder={setOrder}
      />
      <Button type="submit" variant="secondary" block busy={busy}>
        반 고치기
      </Button>
    </form>
  );
}

function RoleChoice({ role, onRole }: { role: Role; onRole(r: Role): void }) {
  return (
    <ChoiceChips
      legend="권한"
      options={ROLE_CHOICES}
      value={role}
      onChange={onRole}
      hint={role === 'admin'
        ? '주보를 쓰고, 모든 반의 출석을 찍고, 학생 명단을 고쳐요'
        : '로그인해도 할 수 있는 일이 없어요. 주보는 로그인 없이 누구나 봐요'}
    />
  );
}

function NewInvite({
  invited,
  registered,
  onSaved,
}: {
  /** 이미 초대한 이메일 */
  invited: Set<string>;
  /** 이미 로그인한 이메일 */
  registered: Set<string>;
  onSaved(): Promise<void>;
}) {
  const { show } = useToast();
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [title, setTitle] = useState('');
  const [errors, setErrors] = useState<{ email?: string; name?: string }>({});
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    const id = email.trim().toLowerCase();
    const errs: typeof errors = {};
    if (!EMAIL_RE.test(id)) errs.email = 'Google 계정 이메일을 적어 주세요';
    else if (registered.has(id)) errs.email = '이미 로그인한 계정이에요. 아래 목록에서 고쳐 주세요';
    else if (invited.has(id)) errs.email = '이미 초대한 이메일이에요. 아래 목록에서 고쳐 주세요';
    if (!name.trim()) errs.name = '이름을 적어 주세요';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      await saveInvite(db, id, { name: name.trim(), title, role: 'admin', classIds: [] });
      show('초대했어요');
      setEmail('');
      setName('');
      setTitle('');
      await onSaved();
    } catch (err) {
      show(describeError(err), 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form id="new-invite" tabIndex={-1} className={s.form} onSubmit={submit} noValidate aria-label="관리자 초대">
      <p className={s.muted}>
        주보를 쓰고 출석을 찍을 분만 초대해요. 초대한 이메일의 Google 계정으로 로그인하면 바로 들어와요.
        주보를 보기만 하는 분은 초대하지 않아도 돼요.
      </p>
      <Field
        label="이메일"
        type="email"
        inputMode="email"
        autoComplete="off"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        placeholder="name@example.com"
        error={errors.email}
      />
      <Field
        label="이름"
        autoComplete="off"
        value={name}
        maxLength={20}
        onChange={(e) => setName(e.target.value)}
        error={errors.name}
      />
      <TitleField value={title} onChange={setTitle} />
      <Button type="submit" variant="secondary" block busy={busy} icon={<Icon name="mail" size={20} />}>
        관리자로 초대하기
      </Button>
    </form>
  );
}

function InviteEdit({
  invite,
  onDone,
}: {
  invite: WithId<Invite>;
  onDone(): Promise<void>;
}) {
  const { show } = useToast();
  const [name, setName] = useState(invite.name);
  const [title, setTitle] = useState(invite.title ?? '');
  const [role, setRole] = useState<Role>(invite.role);
  const [nameError, setNameError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setNameError('이름을 적어 주세요');
      return;
    }
    setBusy(true);
    try {
      await saveInvite(db, invite.id, { name: name.trim(), title, role, classIds: invite.classIds });
      show('초대를 고쳤어요');
      await onDone();
    } catch (err) {
      show(describeError(err), 'error');
      setBusy(false);
    }
  }

  return (
    <form className={s.form} onSubmit={submit} noValidate>
      <Field
        label="이름"
        autoComplete="off"
        value={name}
        maxLength={20}
        onChange={(e) => setName(e.target.value)}
        error={nameError}
      />
      <TitleField value={title} onChange={setTitle} />
      <RoleChoice role={role} onRole={setRole} />
      <div className={s.actions}>
        <Button type="submit" variant="secondary" busy={busy}>
          초대 고치기
        </Button>
        <ConfirmAction
          label="초대 취소"
          icon="close"
          confirmLabel="초대 취소하기"
          message={
            <>{invite.id} 로는 더 이상 들어올 수 없어요. 다시 들이려면 새로 초대해야 해요.</>
          }
          onConfirm={async () => {
            await deleteInvite(db, invite.id);
            show('초대를 취소했어요');
            await onDone();
          }}
        />
      </div>
    </form>
  );
}

function TeacherEdit({
  teacher,
  onDone,
}: {
  teacher: WithId<Teacher>;
  onDone(): Promise<void>;
}) {
  const { show } = useToast();
  const [name, setName] = useState(teacher.name);
  const [title, setTitle] = useState(teacher.title ?? '');
  const [role, setRole] = useState<Role>(teacher.role);
  const [nameError, setNameError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const label = withTitle(teacher.name, teacher.title);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setNameError('이름을 적어 주세요');
      return;
    }
    setBusy(true);
    try {
      // 교사 문서와 초대를 한 번에 같게 맞춘다(교사 문서가 지워졌다 다시 생길 때 옛 값으로 돌아가지 않게)
      await saveTeacherProfile(db, teacher.id, teacher.email, {
        name: name.trim(),
        title,
        role,
        classIds: teacher.classIds,
      });
      show('저장했어요');
      await onDone();
    } catch (err) {
      show(describeError(err), 'error');
      setBusy(false);
    }
  }

  return (
    <form className={s.form} onSubmit={submit} noValidate aria-label={`${label} 고치기`}>
      <Field
        label="이름"
        autoComplete="off"
        value={name}
        maxLength={20}
        onChange={(e) => setName(e.target.value)}
        error={nameError}
      />
      <TitleField value={title} onChange={setTitle} />
      <RoleChoice role={role} onRole={setRole} />
      <div className={s.actions}>
        <Button type="submit" variant="secondary" busy={busy}>
          저장
        </Button>
        <ConfirmAction
          label="계정 내보내기"
          icon="userOff"
          confirmLabel="내보내기"
          message={
            <>{label} 계정으로는 더 이상 들어올 수 없어요. 다시 들이려면 새로 초대해야 해요.</>
          }
          onConfirm={async () => {
            await removeTeacher(db, teacher.id, teacher.email);
            show(`${label} 계정을 내보냈어요`);
            await onDone();
          }}
        />
      </div>
    </form>
  );
}

/** 내 줄: 이름·호칭만(권한과 내보내기는 다른 관리자가 한다 — 스스로 관리자 권한을 잃지 않게). */
function SelfEdit({ teacher, onDone }: { teacher: WithId<Teacher>; onDone(): Promise<void> }) {
  const { show } = useToast();
  const [name, setName] = useState(teacher.name);
  const [title, setTitle] = useState(teacher.title ?? '');
  const [nameError, setNameError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setNameError('이름을 적어 주세요');
      return;
    }
    setBusy(true);
    try {
      await saveTeacherProfile(db, teacher.id, teacher.email, {
        name: name.trim(),
        title,
        role: teacher.role,
        classIds: teacher.classIds,
      });
      show('저장했어요');
      await onDone();
    } catch (err) {
      show(describeError(err), 'error');
      setBusy(false);
    }
  }

  return (
    <form className={s.form} onSubmit={submit} noValidate aria-label="내 이름·호칭 고치기">
      <Field
        label="이름"
        autoComplete="off"
        value={name}
        maxLength={20}
        onChange={(e) => setName(e.target.value)}
        error={nameError}
      />
      <TitleField value={title} onChange={setTitle} />
      <p className={s.muted}>내 권한은 다른 관리자가 바꿀 수 있어요.</p>
      <Button type="submit" variant="secondary" busy={busy}>
        저장
      </Button>
    </form>
  );
}
