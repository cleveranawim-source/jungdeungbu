import { useCallback, useMemo, useState } from 'react';
import { describeError, useToast } from '../app/Toast';
import { useLoader } from '../app/useLoader';
import { listAttendanceByDate } from '../data/attendance';
import { listClasses } from '../data/classes';
import { listStudents } from '../data/students';
import { attendanceCsv } from '../lib/csv';
import { formatMonthDay, sundaysBetween, weeksBetween, yearStart } from '../lib/dates';
import { db } from '../lib/firebase';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { EmptyState } from '../ui/EmptyState';
import { Icon } from '../ui/icons';
import { LoadError } from '../ui/LoadError';
import { Loading } from '../ui/Loading';
import { SundayStepper } from '../ui/SundayStepper';
import { computeStats, type Stats } from './stats';
import s from './StatsAdmin.module.css';

/** 한 번에 읽을 수 있는 주일 수(읽기 횟수 = 주일 수) */
export const MAX_WEEKS = 30;

function Meter({ rate }: { rate: number | null }) {
  return (
    <span className={s.track} aria-hidden="true">
      <span className={s.fill} style={{ width: `${rate ?? 0}%` }} />
    </span>
  );
}

const pct = (rate: number | null) => (rate === null ? '-' : `${rate}%`);

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/** 관리 → 출석 현황: 기간(시작·끝 주일) → 주일별 전체 출석률 · 반별 평균 · 학생별, CSV 내보내기. */
export function StatsAdmin({ thisSunday }: { thisSunday: string }) {
  const { show } = useToast();
  const [from, setFrom] = useState(
    () => sundaysBetween(yearStart(thisSunday), thisSunday)[0] ?? thisSunday, // 올해 첫 주일부터
  );
  const [to, setTo] = useState(thisSunday);
  const [showStudents, setShowStudents] = useState(false);

  const roster = useLoader(
    useCallback(async () => {
      const [students, classes] = await Promise.all([listStudents(db), listClasses(db)]);
      return { students, classes };
    }, []),
  );
  const dates = useMemo(() => sundaysBetween(from, to), [from, to]);
  const att = useLoader(
    useCallback(async () => {
      const maps = await Promise.all(dates.map((d) => listAttendanceByDate(db, d)));
      return { dates, byDate: new Map(dates.map((d, i) => [d, maps[i]])) };
    }, [dates]),
  );

  // 읽은 기간(att.data.dates)과 고른 기간(dates)이 같고 읽는 중도 아닐 때만 숫자를 보여 주고 내보낸다
  const fresh = !!att.data && att.data.dates === dates && !att.loading && !att.error;
  const stats: Stats | null = useMemo(
    () =>
      roster.data && att.data
        ? computeStats(roster.data.students, roster.data.classes, att.data.byDate, att.data.dates)
        : null,
    [roster.data, att.data],
  );

  const pick = (nextFrom: string, nextTo: string) => {
    if (weeksBetween(nextFrom, nextTo) + 1 > MAX_WEEKS) {
      show(`한 번에 ${MAX_WEEKS}주까지 볼 수 있어요`);
      return;
    }
    setFrom(nextFrom);
    setTo(nextTo);
  };

  const retry = () => {
    void roster.reload();
    void att.reload();
  };
  if (!roster.data || !att.data || !stats) {
    const failed = roster.error || att.error;
    if (failed) return <LoadError error={failed} onRetry={retry} />;
    return <Loading />;
  }
  const { students, classes } = roster.data;
  const failed = roster.error || att.error;

  const exportCsv = () => {
    try {
      download(
        `출석_${from}_${to}.csv`,
        attendanceCsv(students, classes, att.data!.byDate, att.data!.dates),
      );
      show('CSV를 내려받았어요');
    } catch (e) {
      show(describeError(e), 'error');
    }
  };

  return (
    <div className={s.stack} aria-busy={att.loading || undefined}>
      <Card title="기간" tone="work" className={s.range}>
        <SundayStepper
          label="시작 주일"
          showLabel
          compact
          value={from}
          thisSunday={thisSunday}
          latest={to}
          onChange={(v) => pick(v, to)}
        />
        <SundayStepper
          label="끝 주일"
          showLabel
          compact
          value={to}
          thisSunday={thisSunday}
          earliest={from}
          latest={thisSunday}
          onChange={(v) => pick(from, v)}
        />
        {fresh && (
          <p className={s.summary} role="status">
            {dates.length}주 동안 전체 평균 출석률 <strong>{pct(stats.overall)}</strong>
          </p>
        )}
        <p>현재 등록 학생 기준이에요. 기록이 없는 주일은 결석으로 계산해요</p>
      </Card>

      {failed ? (
        <LoadError error={failed} onRetry={retry} />
      ) : !fresh ? (
        <Loading>{`${dates.length}주 출석을 불러오는 중이에요`}</Loading>
      ) : students.length === 0 ? (
        <EmptyState icon="list" title="등록된 학생이 없어요">
          학생 명단에서 학생을 먼저 등록해 주세요.
        </EmptyState>
      ) : (
        <>
          <Card title="주일별 출석" tone="work">
            <table className={s.table}>
              <caption className="sr-only">주일별 출석</caption>
              <thead>
                <tr>
                  <th scope="col">주일</th>
                  <th scope="col">출석/전체</th>
                  <th scope="col">비율</th>
                </tr>
              </thead>
              <tbody>
                {stats.perDate.map((d) => (
                  <tr key={d.date}>
                    <th scope="row">{formatMonthDay(d.date)}</th>
                    <td className={s.num}>
                      {d.present}/{d.total}명
                    </td>
                    <td className={s.rate}>
                      <strong>{pct(d.rate)}</strong>
                      <Meter rate={d.rate} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>

          <Card title="반별 평균" tone="work">
            <table className={s.table}>
              <caption className="sr-only">반별 평균 출석률</caption>
              <thead>
                <tr>
                  <th scope="col">반</th>
                  <th scope="col">학생 수</th>
                  <th scope="col">평균 출석률</th>
                </tr>
              </thead>
              <tbody>
                {stats.perClass.map((c) => (
                  <tr key={c.id}>
                    <th scope="row">{c.name}</th>
                    <td className={s.num}>{c.students}명</td>
                    <td className={s.rate}>
                      <strong>{pct(c.rate)}</strong>
                      <Meter rate={c.rate} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>

          <Card>
            <Button
              variant="ghost"
              aria-expanded={showStudents}
              onClick={() => setShowStudents((v) => !v)}
              icon={<Icon name={showStudents ? 'chevronUp' : 'chevronDown'} />}
            >
              학생별 출석 {showStudents ? '접기' : `보기 (${stats.perStudent.length}명)`}
            </Button>
            {showStudents && (
              <ul className={s.rows} aria-label="학생별 출석">
                {stats.perStudent.map((st) => (
                  <li key={st.id} className={s.row}>
                    <span className={s.name}>
                      {st.name} <span className={s.cls}>{st.className}</span>
                    </span>
                    <span className={s.value}>
                      <strong>{st.present}</strong>/{st.weeks}주
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </>
      )}

      <Button
        block
        icon={<Icon name="download" />}
        onClick={exportCsv}
        disabled={!fresh || students.length === 0}
      >
        CSV 내보내기
      </Button>
    </div>
  );
}
