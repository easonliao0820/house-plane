'use client';
// 計畫設定（CLAUDE.md 4.5、5.1）：改完立刻預覽「達標月份從 X 變成 Y」，按儲存才寫入
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useFx } from '@/components/fx/FxProvider';
import { IconBack } from '@/components/icons';
import page from '@/components/ui/Page.module.scss';
import form from '@/components/record/RecordSheet.module.scss';
import { fmt } from '@/lib/format';
import { useSettings } from '@/lib/hooks';
import type { SettingsRow } from '@/lib/db';
import { DEFAULT_SETTINGS, DEFAULT_WORK_NAME, calcNeed, goalGap, needBreakdown, planTargetMonth, validateSettings, type PlanSettings, type YearMonth } from '@/lib/plan';
import { resetSettings, updateSettings } from '@/lib/repo';
import { useToday } from '@/lib/useToday';
import LifeEventsEditor from './LifeEventsEditor';
import RedoSurvey from './RedoSurvey';
import styles from './Settings.module.scss';

type NumKey = Exclude<keyof PlanSettings, 'startMonth'>;
type Field =
  | { key: 'startMonth'; label: string; kind: 'month' }
  | { key: NumKey; label: string; kind: 'money' | 'decimal' | 'monthOfYear'; unit?: string; hint?: string };

const SECTIONS: { title: string; fields: Field[] }[] = [
  {
    title: '上班與薪水',
    fields: [
      { key: 'startMonth', label: '開始上班的月份', kind: 'month' },
      { key: 'startBalance', label: '上班時預計有的存款', kind: 'money', unit: '元', hint: '只用來規劃目標，目前存款請用「校正存款」' },
      { key: 'salary', label: '起薪', kind: 'money', unit: '元／月' },
      { key: 'raisePct', label: '每年加薪', kind: 'decimal', unit: '%' },
      { key: 'raiseMonth', label: '加薪月份', kind: 'monthOfYear' },
    ],
  },
  {
    title: '存款',
    fields: [
      { key: 'monthlySave', label: '第 1 年每月存款', kind: 'money', unit: '元', hint: '之後每年跟著加薪比例調高' },
      { key: 'bonusMonths', label: '年終', kind: 'decimal', unit: '個月' },
      { key: 'bonusSavePct', label: '年終存下', kind: 'decimal', unit: '%' },
      { key: 'bonusMonth', label: '年終入帳月份', kind: 'monthOfYear' },
    ],
  },
  {
    title: '買房目標',
    fields: [
      { key: 'housePrice', label: '目標房價', kind: 'decimal', unit: '萬元' },
      { key: 'downPct', label: '頭期款', kind: 'decimal', unit: '%' },
      { key: 'feesPct', label: '稅費、仲介、代書', kind: 'decimal', unit: '%' },
      { key: 'renovation', label: '修繕與家具', kind: 'decimal', unit: '萬元', hint: '也是願望清單的家具預算' },
      { key: 'emergency', label: '緊急預備金', kind: 'decimal', unit: '萬元' },
    ],
  },
];

type Draft = Record<keyof PlanSettings, string>;

const toDraft = (s: PlanSettings): Draft =>
  Object.fromEntries(
    Object.entries(s).map(([k, v]) => [k, k === 'startMonth' ? String(v) : ['startBalance', 'salary', 'monthlySave'].includes(k) ? fmt(Number(v)) : String(v)]),
  ) as Draft;

const fromDraft = (d: Draft): PlanSettings => {
  const out = { startMonth: d.startMonth } as PlanSettings;
  for (const k of Object.keys(DEFAULT_SETTINGS) as (keyof PlanSettings)[]) {
    if (k === 'startMonth') continue;
    const raw = d[k].replace(/,/g, '').trim();
    out[k] = raw === '' ? NaN : Number(raw);
  }
  return out;
};

const ymText = (ym: YearMonth | null) => (ym ? `${ym.year} 年 ${ym.month} 月` : '達不到');
const ymNum = (ym: YearMonth | null) => (ym ? ym.year * 12 + ym.month : null);

export default function SettingsView() {
  const settings = useSettings();
  if (!settings) return <div className={page.skeleton} aria-busy="true" aria-label="讀取中" />;
  // 設定被外部改變（例如恢復預設）時，用 updatedAt 重新建立表單
  return <SettingsForm key={settings.updatedAt} settings={settings} />;
}

function SettingsForm({ settings }: { settings: SettingsRow }) {
  const fx = useFx();
  const today = useToday();
  const [draft, setDraft] = useState<Draft>(() => toDraft(settings));
  const [confirmReset, setConfirmReset] = useState(false);
  const savedGoal = settings.goalMonth ?? '';
  const [goalMonth, setGoalMonth] = useState(savedGoal);
  const savedWorkName = settings.workName ?? DEFAULT_WORK_NAME;
  const [workName, setWorkName] = useState(savedWorkName);

  const next = useMemo(() => fromDraft(draft), [draft]);
  const errors = useMemo(() => validateSettings(next), [next]);
  const valid = Object.keys(errors).length === 0;
  const dirty = JSON.stringify(toDraft(settings)) !== JSON.stringify(draft) || goalMonth !== savedGoal || workName !== savedWorkName;

  const before = useMemo(() => planTargetMonth(settings), [settings]);
  const after = useMemo(() => (valid ? planTargetMonth(next) : null), [valid, next]);
  const gap = goalGap(after, goalMonth);
  const diff = ymNum(after) !== null && ymNum(before) !== null ? ymNum(after)! - ymNum(before)! : null;

  const set = (key: keyof PlanSettings, value: string) => setDraft((d) => ({ ...d, [key]: value }));

  const save = async () => {
    if (!valid) return;
    await updateSettings({ ...next, goalMonth, workName: workName.trim() || DEFAULT_WORK_NAME });
    fx.toast(diff ? `已儲存，達標月份變成 ${ymText(after)}` : '已儲存');
  };

  return (
    <div className={dirty ? styles.withBar : undefined}>
      <Link href="/more" className={page.back}>
        <IconBack />
        更多
      </Link>
      <header className={page.head}>
        <div>
          <p className={page.eyebrow}>改完會立刻預覽，按儲存才生效</p>
          <h1 className={page.title}>計畫設定</h1>
        </div>
      </header>

      <section className={`${page.card} ${page.reveal} ${styles.summaryCard}`} style={{ '--i': 1 } as React.CSSProperties}>
        <div className={styles.summary}>
          <div>
            <p className={page.caption}>需要的現金</p>
            <p className={styles.big}>{valid ? fmt(calcNeed(next)) : '—'}</p>
          </div>
          <div>
            <p className={page.caption}>照計畫達標</p>
            <p className={styles.big}>{valid ? ymText(after) : '—'}</p>
          </div>
        </div>

        {/* 需要的現金怎麼算：房價只要準備頭期款與稅費，其餘跟銀行貸款 */}
        {valid && (
          <ul className={styles.breakdown} aria-label="需要的現金明細">
            {needBreakdown(next).map((r) => (
              <li key={r.label}>
                <span>
                  {r.label}
                  {r.note && <small>{r.note}</small>}
                </span>
                <b>{fmt(r.amount)}</b>
              </li>
            ))}
            <li className={styles.breakdownNote}>房價 {fmt(next.housePrice)} 萬，其餘 {fmt(100 - next.downPct)}% 跟銀行貸款</li>
          </ul>
        )}

        <div className={styles.goal}>
          <label htmlFor="set-goalMonth" className={styles.label}>
            想要的買房月份
          </label>
          <input
            id="set-goalMonth"
            type="month"
            className={`${form.input} ${styles.input}`}
            value={goalMonth}
            onChange={(e) => setGoalMonth(e.target.value)}
          />
          <p className={styles.goalText}>
            {gap === null ? (
              '選填。填了會顯示照計畫會提早或晚幾個月'
            ) : gap === 0 ? (
              <span className={styles.posText}>照計畫剛好在這個月達標</span>
            ) : gap > 0 ? (
              <span className={styles.negText}>照計畫會晚 {gap} 個月，可以試著調高存款或降低房價</span>
            ) : (
              <span className={styles.posText}>照計畫會提早 {-gap} 個月</span>
            )}
          </p>
        </div>
      </section>

      {SECTIONS.map((sec, i) => (
        <section key={sec.title} className={`${page.card} ${page.reveal} ${styles.section}`} style={{ '--i': i + 2 } as React.CSSProperties}>
          <h2 className={styles.sectionTitle}>{sec.title}</h2>
          {sec.fields.map((f) => (
            <FieldRow key={f.key} field={f} value={draft[f.key]} error={errors[f.key]} onChange={(v) => set(f.key, v)} />
          ))}
        </section>
      ))}

      {today && (
        <LifeEventsEditor
          startMonth={draft.startMonth}
          onStartMonthChange={(v) => set('startMonth', v)}
          startMonthError={errors.startMonth}
          workName={workName}
          onWorkNameChange={setWorkName}
          today={today}
          index={SECTIONS.length + 2}
        />
      )}

      <RedoSurvey index={SECTIONS.length + 3} />

      <section className={`${page.reveal} ${styles.resetArea}`} style={{ '--i': SECTIONS.length + 4 } as React.CSSProperties}>
        {confirmReset ? (
          <div className={form.confirm} role="alertdialog" aria-label="確認恢復預設">
            <p>所有計畫設定會恢復成預設值（紀錄不會被刪除）。確定嗎？</p>
            <div>
              <button type="button" onClick={() => setConfirmReset(false)}>
                取消
              </button>
              <button
                type="button"
                className={form.danger}
                onClick={async () => {
                  await resetSettings();
                  fx.toast('已恢復預設');
                }}
              >
                恢復預設
              </button>
            </div>
          </div>
        ) : (
          <button type="button" className={`${form.ghost} ${form.negText} ${styles.resetBtn}`} onClick={() => setConfirmReset(true)}>
            恢復預設值
          </button>
        )}
      </section>

      {/* 有改動時，底部浮出預覽＋儲存 */}
      <div className={`${styles.bar} ${dirty ? styles.barShow : ''}`} inert={!dirty}>
        <p className={styles.barText}>
          {!valid ? (
            <span className={styles.neg}>
              請修正：
              {SECTIONS.flatMap((s) => s.fields)
                .filter((f) => errors[f.key])
                .map((f) => f.label)
                .join('、')}
            </span>
          ) : diff === 0 || diff === null ? (
            <>達標月份不變：{ymText(after)}</>
          ) : (
            <>
              達標月份從 <b>{ymText(before)}</b> 變成 <b className={diff > 0 ? styles.neg : styles.pos}>{ymText(after)}</b>
              <span className={styles.diff}>（{diff > 0 ? `晚 ${diff}` : `早 ${-diff}`} 個月）</span>
            </>
          )}
        </p>
        <div className={styles.barBtns}>
          <button type="button" className={styles.cancel} onClick={() => setDraft(toDraft(settings))}>
            還原
          </button>
          <button type="button" className={styles.saveBtn} onClick={save} disabled={!valid}>
            儲存
          </button>
        </div>
      </div>
    </div>
  );
}

function FieldRow({ field, value, error, onChange }: { field: Field; value: string; error?: string; onChange: (v: string) => void }) {
  const id = `set-${field.key}`;
  let input;
  if (field.kind === 'month') {
    input = <input id={id} type="month" className={`${form.input} ${styles.input}`} value={value} onChange={(e) => onChange(e.target.value)} />;
  } else if (field.kind === 'monthOfYear') {
    input = (
      <select id={id} className={`${form.input} ${styles.input}`} value={value} onChange={(e) => onChange(e.target.value)}>
        {Array.from({ length: 12 }, (_, i) => (
          <option key={i + 1} value={String(i + 1)}>
            {i + 1} 月
          </option>
        ))}
      </select>
    );
  } else {
    const money = field.kind === 'money';
    input = (
      <div className={styles.withUnit}>
        <input
          id={id}
          className={`${form.input} ${styles.input}`}
          inputMode={money ? 'numeric' : 'decimal'}
          autoComplete="off"
          value={value}
          aria-invalid={Boolean(error)}
          onChange={(e) => {
            if (money) {
              const digits = e.target.value.replace(/[^\d]/g, '');
              onChange(digits ? fmt(Number(digits)) : '');
            } else {
              onChange(e.target.value.replace(/[^\d.]/g, ''));
            }
          }}
        />
        {field.unit && <span>{field.unit}</span>}
      </div>
    );
  }
  return (
    <div className={styles.field}>
      <label htmlFor={id} className={styles.label}>
        {field.label}
      </label>
      {input}
      {error ? <p className={styles.error}>{error}</p> : 'hint' in field && field.hint ? <p className={styles.hint}>{field.hint}</p> : null}
    </div>
  );
}
