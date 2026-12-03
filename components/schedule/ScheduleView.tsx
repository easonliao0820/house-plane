'use client';
// 每月目標表（CLAUDE.md 4.5、5.3）：完整的每月目標與目標累計（唯讀）
import { useMemo } from 'react';
import SubPageHead from '@/components/ui/SubPage';
import page from '@/components/ui/Page.module.scss';
import { fmt, ymOf } from '@/lib/format';
import { usePlan } from '@/lib/hooks';
import { monthIndexOf, suggestedEtfPct, type ScheduleRow } from '@/lib/plan';
import { useToday } from '@/lib/useToday';
import styles from './Schedule.module.scss';

export default function ScheduleView() {
  const plan = usePlan();
  const today = useToday();

  const years = useMemo(() => {
    if (!plan) return [];
    const map = new Map<number, ScheduleRow[]>();
    for (const r of plan.schedule.rows) map.set(r.year, [...(map.get(r.year) ?? []), r]);
    return [...map.entries()];
  }, [plan]);

  if (!plan) {
    return (
      <div>
        <SubPageHead title="每月目標表" eyebrow="照計畫每個月要存多少" />
        <div className={page.skeleton} aria-busy="true" aria-label="讀取中" />
      </div>
    );
  }

  const { schedule, settings } = plan;
  const N = schedule.targetIndex;
  const nowIndex = today ? monthIndexOf(settings, ymOf(today)) : 0;
  const last = schedule.rows[schedule.rows.length - 1];

  const jumpToNow = () =>
    document.getElementById(`m-${nowIndex}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });

  return (
    <div>
      <SubPageHead title="每月目標表" eyebrow="照計畫每個月要存多少" />

      <section className={`${page.card} ${page.reveal} ${styles.summary}`} style={{ '--i': 1 } as React.CSSProperties}>
        <div>
          <small>需要的現金</small>
          <b>{fmt(schedule.need)}</b>
        </div>
        <div>
          <small>照計畫達標</small>
          <b>{N != null ? `${last.year}/${last.month}・第 ${N} 個月` : '240 個月內達不到'}</b>
        </div>
        <p className={page.caption}>
          從起始存款 {fmt(settings.startBalance)} 元開始累計。「ETF」是這個月建議的 ETF 比例，僅供參考。
        </p>
        {nowIndex >= 1 && nowIndex <= schedule.rows.length && (
          <button type="button" className={styles.jump} onClick={jumpToNow}>
            跳到這個月（第 {nowIndex} 個月）
          </button>
        )}
      </section>

      {years.map(([year, rows], i) => (
        <section key={year} className={`${page.reveal} ${styles.year}`} style={{ '--i': Math.min(i, 6) + 2 } as React.CSSProperties}>
          <h2 className={styles.yearHead}>{year} 年</h2>
          <div className={`${page.card} ${styles.tableCard}`}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th scope="col">月份</th>
                  <th scope="col">存款</th>
                  <th scope="col">年終</th>
                  <th scope="col">累計</th>
                  <th scope="col">ETF</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr
                    key={r.index}
                    id={`m-${r.index}`}
                    className={`${r.index === nowIndex ? styles.now : ''} ${r.index === N ? styles.goal : ''}`}
                    aria-current={r.index === nowIndex ? 'date' : undefined}
                  >
                    <th scope="row">
                      {r.month} 月<small>#{r.index}</small>
                    </th>
                    <td>{fmt(r.save)}</td>
                    <td className={r.bonus ? styles.bonus : styles.dim}>{r.bonus ? fmt(r.bonus) : '—'}</td>
                    <td className={styles.cum}>{fmt(r.cum)}</td>
                    <td className={styles.dim}>{N != null ? `${Math.round(suggestedEtfPct(N, r.index))}%` : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}
    </div>
  );
}
