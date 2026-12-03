'use client';
// 房貸試算（CLAUDE.md 4.5、5.6）：改數字立刻重算，只是試算，不會存起來
import { useMemo, useState } from 'react';
import SubPageHead from '@/components/ui/SubPage';
import page from '@/components/ui/Page.module.scss';
import set from '@/components/settings/Settings.module.scss';
import form from '@/components/record/RecordSheet.module.scss';
import { fmt, fmtDec } from '@/lib/format';
import { usePlan, type PlanState } from '@/lib/hooks';
import { calcMortgage, mortgageLevel, mortgageSalaryRatio, yearMonthOf } from '@/lib/plan';
import { useAnimatedNumber } from '@/lib/useAnimatedNumber';
import styles from './Mortgage.module.scss';

type Key = 'priceWan' | 'loanPct' | 'ratePct' | 'years' | 'graceYears';
const FIELDS: { key: Key; label: string; unit: string; min: number; max: number; integer?: boolean }[] = [
  { key: 'priceWan', label: '房價', unit: '萬元', min: 1, max: 100000 },
  { key: 'loanPct', label: '貸款成數', unit: '%', min: 1, max: 100 },
  { key: 'ratePct', label: '年利率', unit: '%', min: 0, max: 20 },
  { key: 'years', label: '貸款年限', unit: '年', min: 1, max: 50, integer: true },
  { key: 'graceYears', label: '寬限期', unit: '年', min: 0, max: 5, integer: true },
];

const LEVEL_TEXT = {
  ok: '在三分之一以內，負擔合理',
  tight: '超過三分之一，會有點吃緊',
  heavy: '超過一半，壓力很大，建議降低房價或拉長年限',
} as const;

export default function MortgageView() {
  const plan = usePlan();
  return (
    <div>
      <SubPageHead title="房貸試算" eyebrow="只是試算，不會改到計畫" />
      {/* 等設定讀到後，房價才能預設成計畫的目標房價 */}
      {plan ? <MortgageForm plan={plan} /> : <div className={page.skeleton} aria-busy="true" aria-label="讀取中" />}
    </div>
  );
}

function MortgageForm({ plan }: { plan: PlanState }) {
  const [draft, setDraft] = useState<Record<Key, string>>({
    priceWan: String(plan.settings.housePrice),
    loanPct: String(100 - plan.settings.downPct),
    ratePct: '2.3',
    years: '40',
    graceYears: '0',
  });

  // 檢查每個欄位；有錯就不算
  const { values, errors } = useMemo(() => {
    const values = {} as Record<Key, number>;
    const errors: Partial<Record<Key, string>> = {};
    for (const f of FIELDS) {
      const v = draft[f.key].trim() === '' ? NaN : Number(draft[f.key]);
      if (Number.isNaN(v)) errors[f.key] = `請輸入${f.label}`;
      else if (v < f.min || v > f.max) errors[f.key] = `要在 ${f.min} 到 ${fmt(f.max)} 之間`;
      else if (f.integer && !Number.isInteger(v)) errors[f.key] = '要是整數';
      values[f.key] = v;
    }
    if (!errors.years && !errors.graceYears && values.graceYears >= values.years) errors.graceYears = '寬限期要比年限短';
    return { values, errors };
  }, [draft]);
  const valid = Object.keys(errors).length === 0;

  const result = valid ? calcMortgage(values) : null;
  const ratio = result ? mortgageSalaryRatio(result.monthly, plan.schedule) : null;
  const level = ratio != null ? mortgageLevel(ratio) : null;
  const target = plan.schedule.targetIndex;
  const targetSalary = target != null ? plan.schedule.rows[target - 1].salary : null;
  const targetYm = target != null ? yearMonthOf(plan.settings, target) : null;

  const shownMonthly = useAnimatedNumber(result?.monthly ?? 0, { duration: 700 });
  const shownRatio = useAnimatedNumber(ratio ?? 0, { duration: 700 });

  return (
    <div className={styles.stack}>
      <section className={`${page.card} ${page.reveal} ${styles.hero}`} style={{ '--i': 1 } as React.CSSProperties}>
        <p className={page.caption}>每月房貸{values.graceYears > 0 && valid ? '（寬限期後）' : ''}</p>
        <p className={styles.big}>{result ? fmt(shownMonthly) : '—'}<small> 元</small></p>
        {result && values.graceYears > 0 && (
          <p className={styles.grace}>
            寬限期 {values.graceYears} 年內每月只繳利息 <b>{fmt(result.graceMonthly)}</b> 元
          </p>
        )}

        {ratio != null && level && (
          <div className={styles.ratio}>
            <div className={styles.ratioHead}>
              <span>佔買房時月薪</span>
              <b className={styles[level]}>{fmtDec(shownRatio * 100)}%</b>
            </div>
            {/* 刻度：三分之一、一半 */}
            <div className={styles.meter}>
              <i className={styles[level]} style={{ width: `${Math.min(100, shownRatio * 100)}%` }} />
              <span style={{ left: '33.33%' }} />
              <span style={{ left: '50%' }} />
            </div>
            <p className={`${styles.levelText} ${styles[level]}`}>{LEVEL_TEXT[level]}</p>
            {targetYm && targetSalary != null && (
              <p className={page.caption}>
                以 {targetYm.year} 年 {targetYm.month} 月（計畫達標）預估月薪 {fmt(targetSalary)} 元計算
              </p>
            )}
          </div>
        )}
        {result && ratio == null && <p className={page.caption}>計畫目前達不到目標，算不出買房時的月薪</p>}
      </section>

      {result && (
        <section className={`${page.card} ${page.reveal} ${styles.facts}`} style={{ '--i': 2 } as React.CSSProperties}>
          <div>
            <small>頭期款</small>
            <b>{fmt(result.downPayment)}</b>
          </div>
          <div>
            <small>貸款金額</small>
            <b>{fmt(result.loan)}</b>
          </div>
          <div>
            <small>總利息</small>
            <b>{fmt(result.totalInterest)}</b>
          </div>
          <div>
            <small>總共要還</small>
            <b>{fmt(result.loan + result.totalInterest)}</b>
          </div>
        </section>
      )}

      <section className={`${page.card} ${page.reveal}`} style={{ '--i': 3 } as React.CSSProperties}>
        <h2 className={set.sectionTitle}>試算條件</h2>
        {FIELDS.map((f) => (
          <div key={f.key} className={set.field}>
            <label htmlFor={`m-${f.key}`} className={set.label}>
              {f.label}
            </label>
            <div className={set.withUnit}>
              <input
                id={`m-${f.key}`}
                className={`${form.input} ${set.input}`}
                inputMode={f.integer ? 'numeric' : 'decimal'}
                autoComplete="off"
                value={draft[f.key]}
                aria-invalid={Boolean(errors[f.key])}
                onChange={(e) => setDraft((d) => ({ ...d, [f.key]: e.target.value.replace(f.integer ? /[^\d]/g : /[^\d.]/g, '') }))}
              />
              <span>{f.unit}</span>
            </div>
            {errors[f.key] && <p className={set.error}>{errors[f.key]}</p>}
          </div>
        ))}
        <p className={`${page.caption} ${styles.note}`}>利率、年限依銀行核貸為準，數字僅供參考。</p>
      </section>
    </div>
  );
}
