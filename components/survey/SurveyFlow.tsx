'use client';
// 問卷（一題一頁＋進度條）：依回答產生計畫、規劃與待辦清單。
// 第一次開啟時顯示（含說明資料只存在手機裡），之後可以在計畫設定重新填（步驟 3）。
import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useFx } from '@/components/fx/FxProvider';
import { IconBack } from '@/components/icons';
import form from '@/components/record/RecordSheet.module.scss';
import { fmt, parseAmount, todayString, ymOf } from '@/lib/format';
import { useSettings } from '@/lib/hooks';
import { DEFAULT_SETTINGS, calcNeed, goalGap, type YearMonth } from '@/lib/plan';
import { applySurvey, completeOnboarding } from '@/lib/repo';
import {
  AGE_MAX,
  AGE_MIN,
  DEFAULT_ANSWERS,
  buildSurveyPlan,
  previewTarget,
  surveyQuestions,
  type QuestionId,
  type Status,
  type SurveyAnswers,
  type WorkYears,
} from '@/lib/survey';
import { useToday } from '@/lib/useToday';
import styles from './Survey.module.scss';

type Step = 'intro' | QuestionId | 'preview';

interface Props {
  /** 第一次開啟：有開頭說明、會問存款，完成後結束引導 */
  firstTime: boolean;
  /** 帶入的回答（重新填問卷時用上次的） */
  initial?: SurveyAnswers | null;
  /** 重新填問卷時：目前帳上的現金與股票（不再問存款，用來估算起始存款） */
  savings?: { cash: number; stock: number };
  /** 關閉（重新填問卷時才有；第一次開啟用「先跳過」） */
  onClose?: () => void;
  /** 套用完成 */
  onDone?: () => void;
}

const ymText = (m: YearMonth) => `${m.year} 年 ${m.month} 月`;
/** 幾個月 → 「2 年 3 個月」 */
const monthsText = (n: number) => {
  const y = Math.floor(n / 12);
  const m = n % 12;
  return [y ? `${y} 年` : '', m ? `${m} 個月` : ''].filter(Boolean).join(' ');
};
const ymShort = (s: string) => {
  const [y, m] = s.split('-');
  return `${y}/${Number(m)}`;
};

const STATUS_OPTIONS: { value: Status; label: string }[] = [
  { value: 'college', label: '大學／專科在學' },
  { value: 'grad', label: '研究所在學' },
  { value: 'graduated', label: '已畢業，還沒上班' },
  { value: 'serving', label: '服役中' },
  { value: 'working', label: '已經上班' },
];
const WORK_OPTIONS: { value: WorkYears; label: string }[] = [
  { value: 'lt1', label: '未滿 1 年' },
  { value: '1to3', label: '1–3 年' },
  { value: '3to5', label: '3–5 年' },
  { value: 'gt5', label: '5 年以上' },
];
const BUY_OPTIONS: { value: number | null; label: string }[] = [
  { value: 3, label: '3 年內' },
  { value: 5, label: '5 年內' },
  { value: 8, label: '8 年內' },
  { value: 10, label: '10 年內' },
  { value: null, label: '還不確定' },
];

export default function SurveyFlow({ firstTime, initial, savings, onClose, onDone }: Props) {
  const fx = useFx();
  const settings = useSettings();
  const today = useToday();
  const [answers, setAnswers] = useState<SurveyAnswers>(() => ({ ...DEFAULT_ANSWERS, ...initial, ...savings }));
  const [step, setStep] = useState<Step>(firstTime ? 'intro' : 'age');
  const [dir, setDir] = useState<1 | -1>(1);
  const [saving, setSaving] = useState(false);
  // 回答過的題目（回到上一題時，才標出之前選的選項）
  const [answered, setAnswered] = useState<QuestionId[]>([]);
  // 輸入中的文字（數字題用）
  const [ageText, setAgeText] = useState(initial ? String(initial.age) : '');
  const [salaryText, setSalaryText] = useState(initial ? fmt(initial.salary) : '');
  const [priceText, setPriceText] = useState(fmt(initial?.housePrice ?? DEFAULT_ANSWERS.housePrice));
  const [cashText, setCashText] = useState('');
  const [stockText, setStockText] = useState('');

  const questions = surveyQuestions(answers, { savings: firstTime });
  const steps: Step[] = [...(firstTime ? (['intro'] as Step[]) : []), ...questions, 'preview'];
  const qIndex = questions.indexOf(step as QuestionId);

  const go = (to: Step, d: 1 | -1) => {
    setDir(d);
    setStep(to);
  };
  const back = () => {
    const i = steps.indexOf(step);
    if (i > 0) go(steps[i - 1], -1);
    else onClose?.();
  };
  /** 存下回答並到下一題（下一題依新的回答決定） */
  const answer = (patch: Partial<SurveyAnswers>) => {
    const next = { ...answers, ...patch };
    setAnswers(next);
    setAnswered((a) => (a.includes(step as QuestionId) ? a : [...a, step as QuestionId]));
    const list: Step[] = [...surveyQuestions(next, { savings: firstTime }), 'preview'];
    const i = list.indexOf(step);
    go(list[i + 1] ?? 'preview', 1);
  };

  const todayYm = today ? ymOf(today) : null;
  const plan = useMemo(() => (todayYm ? buildSurveyPlan(answers, todayYm) : null), [answers, todayYm?.year, todayYm?.month]); // eslint-disable-line react-hooks/exhaustive-deps
  // 已經上班：和首頁一樣從目前存款推算；還沒上班：照計畫
  const preview =
    plan && todayYm
      ? previewTarget(settings ?? DEFAULT_SETTINGS, plan, answers.status === 'working' ? { total: answers.cash + answers.stock, today: todayYm } : undefined)
      : null;

  const finish = async () => {
    if (!plan || saving) return;
    setSaving(true);
    try {
      await applySurvey(answers, plan, firstTime ? { cash: answers.cash, stock: answers.stock, date: todayString() } : undefined);
      fx.confetti(70);
      fx.toast(firstTime ? '計畫排好了，開始存錢吧！' : '已經照新的回答更新計畫');
      onDone?.();
    } finally {
      setSaving(false);
    }
  };

  const skipAll = async () => {
    if (saving) return;
    setSaving(true);
    try {
      await completeOnboarding(0, 0, todayString());
    } finally {
      setSaving(false);
    }
  };

  const money = (value: string, set: (v: string) => void, id: string) => ({
    id,
    inputMode: 'numeric' as const,
    autoComplete: 'off',
    placeholder: '0',
    value,
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
      const v = parseAmount(e.target.value);
      set(v ? fmt(v) : e.target.value.replace(/[^\d]/g, ''));
    },
  });

  const age = Number(ageText);
  const ageOk = Number.isInteger(age) && age >= AGE_MIN && age <= AGE_MAX;
  const salary = parseAmount(salaryText);
  const price = parseAmount(priceText);

  const choice = <T,>(options: { value: T; label: string }[], current: T | undefined, pick: (v: T) => void) => (
    <div className={styles.options}>
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          className={`${styles.option} ${current === o.value ? styles.optionOn : ''}`}
          aria-pressed={current === o.value}
          onClick={() => pick(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );

  // 已經回答過（或重新填問卷）才標出目前的選項
  const seen = (id: QuestionId) => Boolean(initial) || answered.includes(id);

  let body: React.ReactNode;
  switch (step) {
    case 'intro':
      body = (
        <>
          <h1 className={styles.title}>歡迎！先花一分鐘排好你的計畫</h1>
          <p className={styles.lead}>回答幾個問題，幫你算出什麼時候可以買房，並排好待辦清單。之後每一項都可以自己改。</p>
          <div className={styles.privacy}>
            <h2>你的資料只存在這支手機裡</h2>
            <ul>
              <li>不用登入、沒有帳號，存款和回答都不會傳到任何伺服器。</li>
              <li>唯一會連網的是抓股票收盤價：只下載公開的價格，不會送出你的資料。</li>
              <li>換手機或清除瀏覽器資料前，記得到「更多 → 匯出／匯入資料」備份。</li>
            </ul>
          </div>
          <div className={styles.actions}>
            <button type="button" className={form.save} onClick={() => go(steps[1], 1)}>
              開始
            </button>
            <button type="button" className={form.ghost} onClick={skipAll} disabled={saving}>
              先跳過，之後再設定
            </button>
          </div>
        </>
      );
      break;

    case 'age':
      body = (
        <Question title="你今年幾歲？" lead="用來估算畢業、上班的時間，以及適合你的待辦。">
          <form
            className={styles.inputForm}
            onSubmit={(e) => {
              e.preventDefault();
              if (ageOk) answer({ age });
            }}
          >
            <div className={form.amountBox}>
              <input id="sv-age" aria-label="年齡" inputMode="numeric" autoComplete="off" placeholder="22" maxLength={2} value={ageText} onChange={(e) => setAgeText(e.target.value.replace(/[^\d]/g, ''))} />
              <span>歲</span>
            </div>
            {ageText && !ageOk && <p className={form.error} role="alert">請輸入 {AGE_MIN}–{AGE_MAX} 歲</p>}
            <button type="submit" className={form.save} disabled={!ageOk}>
              下一步
            </button>
          </form>
        </Question>
      );
      break;

    case 'status':
      body = (
        <Question title="你現在的狀態是？">
          {choice(STATUS_OPTIONS, seen('status') ? answers.status : undefined, (status) => answer({ status }))}
        </Question>
      );
      break;

    case 'master':
      body = (
        <Question title="打算讀研究所嗎？" lead="會影響畢業和開始上班的時間。">
          {choice(
            [
              { value: false, label: '不打算' },
              { value: true, label: '準備考，或已經錄取' },
            ],
            seen('master') ? answers.master : undefined,
            (master) => answer({ master }),
          )}
        </Question>
      );
      break;

    case 'military':
      body = (
        <Question title="還需要服兵役嗎？" lead="以一年役期估算，退伍後開始上班。">
          {choice(
            [
              { value: true, label: '還需要服役' },
              { value: false, label: '已經服完，或不需要服役' },
            ],
            seen('military') ? answers.military : undefined,
            (military) => answer({ military }),
          )}
        </Question>
      );
      break;

    case 'workYears':
      body = (
        <Question title="上班多久了？">
          {choice(WORK_OPTIONS, seen('workYears') ? answers.workYears : undefined, (workYears) => answer({ workYears }))}
        </Question>
      );
      break;

    case 'salary':
      body = (
        <Question
          title={answers.status === 'working' ? '目前月薪大約多少？' : '預期的起薪大約多少？'}
          lead="用來估算每月可以存多少（預設存月薪的 70%），之後可以在計畫設定調整。"
        >
          <form
            className={styles.inputForm}
            onSubmit={(e) => {
              e.preventDefault();
              if (salary > 0) answer({ salary });
            }}
          >
            <div className={form.amountBox}>
              <span>NT$</span>
              <input aria-label="月薪" {...money(salaryText, setSalaryText, 'sv-salary')} placeholder="50,000" />
            </div>
            <button type="submit" className={form.save} disabled={salary <= 0}>
              下一步
            </button>
          </form>
        </Question>
      );
      break;

    case 'housePrice':
      body = (
        <Question title="想買多少錢的房子？" lead="總價，單位是萬元。會算出需要準備多少現金（頭期款、稅費、裝潢、預備金）。">
          <form
            className={styles.inputForm}
            onSubmit={(e) => {
              e.preventDefault();
              if (price > 0) answer({ housePrice: price });
            }}
          >
            <div className={form.amountBox}>
              <input aria-label="目標房價（萬元）" {...money(priceText, setPriceText, 'sv-price')} placeholder="1,100" />
              <span>萬</span>
            </div>
            {price > 0 && (
              <p className={form.hint}>
                大約要準備 <b className={styles.num}>{fmt(calcNeed({ ...(settings ?? DEFAULT_SETTINGS), housePrice: price }))}</b> 元現金
              </p>
            )}
            <button type="submit" className={form.save} disabled={price <= 0}>
              下一步
            </button>
            <button
              type="button"
              className={form.ghost}
              onClick={() => {
                setPriceText(fmt(DEFAULT_ANSWERS.housePrice));
                answer({ housePrice: DEFAULT_ANSWERS.housePrice });
              }}
            >
              還不確定，先用 {fmt(DEFAULT_ANSWERS.housePrice)} 萬
            </button>
          </form>
        </Question>
      );
      break;

    case 'buyYears':
      body = (
        <Question title="打算幾年內買房？" lead="只用來和計畫比較，看看照計畫來不來得及。">
          {choice(BUY_OPTIONS, seen('buyYears') ? answers.buyYears : undefined, (buyYears) => answer({ buyYears }))}
        </Question>
      );
      break;

    case 'area':
      body = (
        <Question title="想買在哪一區？" lead="會放進待辦清單，例如「每季看一次○○的實價登錄」。">
          <form
            className={styles.inputForm}
            onSubmit={(e) => {
              e.preventDefault();
              answer({ area: answers.area.trim() });
            }}
          >
            <input
              className={form.input}
              aria-label="想買的區域"
              placeholder="例如：新北市板橋區"
              maxLength={12}
              autoComplete="off"
              value={answers.area}
              onChange={(e) => setAnswers({ ...answers, area: e.target.value })}
            />
            <button type="submit" className={form.save} disabled={!answers.area.trim()}>
              下一步
            </button>
            <button type="button" className={form.ghost} onClick={() => answer({ area: '' })}>
              還沒想好，跳過
            </button>
          </form>
        </Question>
      );
      break;

    case 'savings':
      body = (
        <Question title="現在有多少存款？" lead="進度會從這裡開始算。只存在這支手機裡，之後可以用「＋ 記一筆 → 校正存款」更新。">
          <form
            className={styles.inputForm}
            onSubmit={(e) => {
              e.preventDefault();
              answer({ cash: parseAmount(cashText), stock: parseAmount(stockText) });
            }}
          >
            <div className={form.field}>
              <label htmlFor="sv-cash" className={form.label}>現金存款</label>
              <div className={form.amountBox}>
                <span>NT$</span>
                <input {...money(cashText, setCashText, 'sv-cash')} />
              </div>
            </div>
            <div className={form.field}>
              <label htmlFor="sv-stock" className={form.label}>股票市值（沒有就留空）</label>
              <div className={form.amountBox}>
                <span>NT$</span>
                <input {...money(stockText, setStockText, 'sv-stock')} />
              </div>
            </div>
            <button type="submit" className={form.save}>
              下一步
            </button>
          </form>
        </Question>
      );
      break;

    case 'preview': {
      const s = plan?.settings;
      const working = answers.status === 'working';
      const gap = preview ? goalGap(preview.target, s?.goalMonth) : null;
      body =
        plan && s && preview ? (
          <>
            <h1 className={styles.title}>幫你排好了</h1>
            <p className={styles.lead}>這些都是預設值，之後可以在「更多 → 計畫設定」和「清單」裡調整。</p>
            <dl className={styles.summary}>
              <div className={styles.hero}>
                <dt>{working ? '預計可以買房' : '照計畫可以買房'}</dt>
                <dd>{preview.target ? ymText(preview.target) : '照這個計畫還達不到'}</dd>
                {!working && preview.target && <p className={styles.heroNote}>上班時存到 {fmt(s.startBalance)} 元的話</p>}
              </div>
              {s.goalMonth && (
                <div>
                  <dt>想買的時間</dt>
                  <dd>
                    {ymText({ year: Number(s.goalMonth.slice(0, 4)), month: Number(s.goalMonth.slice(5)) })}
                    {gap !== null && (
                      <small className={gap > 0 ? styles.late : styles.early}>
                        {gap > 0 ? `照計畫會晚 ${monthsText(gap)}` : gap < 0 ? `照計畫會提早 ${monthsText(-gap)}` : '剛好趕上'}
                      </small>
                    )}
                  </dd>
                </div>
              )}
              <div>
                <dt>{working ? '計畫開始' : '開始上班'}</dt>
                <dd>{ymShort(s.startMonth)}</dd>
              </div>
              {plan.events.length > 0 && (
                <div>
                  <dt>規劃</dt>
                  <dd>{plan.events.map((e) => `${e.name} ${ymShort(e.month)}`).join('、')}</dd>
                </div>
              )}
              <div>
                <dt>{working ? '目前存款' : '上班時的存款目標'}</dt>
                <dd className={styles.num}>{fmt(s.startBalance)} 元</dd>
              </div>
              <div>
                <dt>月薪／每月存</dt>
                <dd className={styles.num}>
                  {fmt(s.salary)}／{fmt(s.monthlySave)}
                </dd>
              </div>
              <div>
                <dt>目標房價</dt>
                <dd className={styles.num}>
                  {fmt(s.housePrice)} 萬（要準備 {fmt(calcNeed(preview.settings))} 元）
                </dd>
              </div>
            </dl>

            <div className={styles.phases}>
              <h2>待辦清單（{plan.phases.length} 個階段、{plan.phases.reduce((n, p) => n + p.tasks.length, 0)} 項）</h2>
              <ol>
                {plan.phases.map((p) => (
                  <li key={p.id}>
                    {p.title}
                    <small>{p.tasks.length} 項</small>
                  </li>
                ))}
              </ol>
            </div>

            {!firstTime && <p className={form.hint}>會取代目前的規劃與待辦清單（勾選會清掉），存款紀錄不會動。</p>}

            <div className={styles.actions}>
              <button type="button" className={form.save} onClick={finish} disabled={saving}>
                {firstTime ? '開始使用' : '套用新的計畫'}
              </button>
            </div>
          </>
        ) : null;
      break;
    }
  }

  const total = questions.length;
  const progress = step === 'intro' ? 0 : step === 'preview' ? 1 : (qIndex + 1) / (total + 1);

  return createPortal(
    <div className={styles.overlay} role="dialog" aria-modal="true" aria-label="問卷">
      <div className={styles.inner}>
        {step !== 'intro' && (
          <header className={styles.top}>
            <button type="button" className={styles.back} aria-label={steps.indexOf(step) === 0 ? '關閉' : '上一題'} onClick={back}>
              <IconBack />
            </button>
            <div className={styles.bar} aria-hidden="true">
              <i style={{ width: `${progress * 100}%` }} />
            </div>
            <span className={styles.count}>{step === 'preview' ? '完成' : `${qIndex + 1} / ${total}`}</span>
          </header>
        )}
        <div key={step} className={`${styles.page} ${dir === 1 ? styles.fromRight : styles.fromLeft}`}>
          {body}
        </div>
      </div>
    </div>,
    document.body,
  );
}

function Question({ title, lead, children }: { title: string; lead?: string; children: React.ReactNode }) {
  return (
    <>
      <h1 className={styles.title}>{title}</h1>
      {lead && <p className={styles.lead}>{lead}</p>}
      <div className={styles.answer}>{children}</div>
    </>
  );
}
