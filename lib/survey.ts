// 第一次開啟的問卷：依回答產生預設的計畫、規劃（人生事件）與待辦清單。
// 全部是純函式（不碰資料庫），方便寫單元測試。產生的都只是「預設值」，之後都可以在 app 裡改。
import { DEFAULT_SETTINGS, addMonths, buildSchedule, forecastTargetMonth, round500, yearMonthOf, type LifeEvent, type PlanSettings, type YearMonth } from './plan';
import { TASK_PHASES, type TaskItem, type TaskPhase } from './tasks';

export type Status = 'college' | 'grad' | 'graduated' | 'serving' | 'working';
export type WorkYears = 'lt1' | '1to3' | '3to5' | 'gt5';

export interface SurveyAnswers {
  age: number;
  status: Status;
  /** 大學在學時：打算讀研究所（準備考或已錄取） */
  master: boolean;
  /** 還需要服兵役 */
  military: boolean;
  /** 已經上班時：上班多久了 */
  workYears: WorkYears;
  /** 目前月薪（已上班）或預期起薪（元） */
  salary: number;
  /** 目標房價（萬元） */
  housePrice: number;
  /** 打算幾年內買房；null = 還不確定 */
  buyYears: number | null;
  /** 想買的區域（可空） */
  area: string;
  /** 目前的現金存款、股票市值（元） */
  cash: number;
  stock: number;
}

export const DEFAULT_ANSWERS: SurveyAnswers = {
  age: 22,
  status: 'college',
  master: false,
  military: false,
  workYears: 'lt1',
  salary: DEFAULT_SETTINGS.salary,
  housePrice: DEFAULT_SETTINGS.housePrice,
  buyYears: null,
  area: '',
  cash: 0,
  stock: 0,
};

export const AGE_MIN = 15;
export const AGE_MAX = 65;

export type QuestionId = 'age' | 'status' | 'master' | 'military' | 'workYears' | 'salary' | 'housePrice' | 'buyYears' | 'area' | 'savings';

/** 依目前的回答，列出要問的題目（不相關的題目跳過） */
export function surveyQuestions(a: SurveyAnswers, opts: { savings?: boolean } = {}): QuestionId[] {
  const q: QuestionId[] = ['age', 'status'];
  if (a.status === 'college') q.push('master');
  // 服役中、已經上班的人不問兵役
  if (a.status === 'college' || a.status === 'grad' || a.status === 'graduated') q.push('military');
  if (a.status === 'working') q.push('workYears');
  q.push('salary', 'housePrice', 'buyYears', 'area');
  if (opts.savings !== false) q.push('savings');
  return q;
}

/* ========== 產生計畫 ========== */

/** 估算上班時的存款：服役期間每月存 1 萬、其他時間（在學、實習）每月存 3 千 */
export const SAVE_MILITARY = 10000;
export const SAVE_OTHER = 3000;
/** 大學、研究所畢業的年齡 */
const COLLEGE_GRAD_AGE = 22;
const MASTER_GRAD_AGE = 24;
/** 服役中：假設還要 6 個月退伍 */
const SERVING_LEFT = 6;

export const ymString = ({ year, month }: YearMonth): string => `${year}-${String(month).padStart(2, '0')}`;
const monthsBetween = (a: YearMonth, b: YearMonth) => b.year * 12 + b.month - (a.year * 12 + a.month);

export interface SurveyPlan {
  settings: Pick<PlanSettings, 'startMonth' | 'startBalance' | 'salary' | 'monthlySave' | 'housePrice'> & { goalMonth?: string };
  events: LifeEvent[];
  phases: TaskPhase[];
}

/**
 * 依問卷回答產生計畫。
 * - 上班月份：大學 22 歲、研究所 24 歲的 6 月畢業；要當兵就 7 月入伍、一年後上班
 * - 上班時的存款：目前存款 ＋ 到上班前每月存的錢（估計）
 * - 每月存款：月薪 × 預設比例（35,000 / 50,000 = 70%）
 */
export function buildSurveyPlan(a: SurveyAnswers, today: YearMonth): SurveyPlan {
  const next = addMonths(today, 1);
  // 這個學年在哪一年的 6 月結束（7 月起算下一學年）
  const schoolEnd = today.month <= 6 ? today.year : today.year + 1;
  const events: LifeEvent[] = [];
  let free = next; // 讀完書、可以當兵或上班的月份
  let start: YearMonth;
  let militaryMonths = 0;

  if (a.status === 'college') {
    const gy = schoolEnd + Math.max(0, COLLEGE_GRAD_AGE - 1 - a.age);
    events.push({ id: 'graduate', name: '畢業', month: `${gy}-06` });
    free = { year: gy, month: 7 };
    if (a.master) {
      events.push({ id: 'master', name: '讀研究所', month: `${gy}-09` });
      events.push({ id: 'master-grad', name: '碩士畢業', month: `${gy + 2}-06` });
      free = { year: gy + 2, month: 7 };
    }
  } else if (a.status === 'grad') {
    const gy = schoolEnd + Math.max(0, MASTER_GRAD_AGE - 1 - a.age);
    events.push({ id: 'master-grad', name: '碩士畢業', month: `${gy}-06` });
    free = { year: gy, month: 7 };
  }

  if (a.status === 'working') {
    // 已經上班：計畫從這個月開始，上班時的存款就是目前的存款
    start = today;
  } else if (a.status === 'serving') {
    militaryMonths = SERVING_LEFT;
    start = addMonths(today, SERVING_LEFT);
  } else if (a.military) {
    events.push({ id: 'military', name: '當兵', month: ymString(free) });
    militaryMonths = 12;
    start = addMonths(free, 12);
  } else {
    start = free;
  }

  const savings = a.cash + a.stock;
  const startBalance =
    a.status === 'working'
      ? savings
      : Math.round(
          (savings + militaryMonths * SAVE_MILITARY + Math.max(0, monthsBetween(today, start) - militaryMonths) * SAVE_OTHER) / 10000,
        ) * 10000;

  const ratio = DEFAULT_SETTINGS.monthlySave / DEFAULT_SETTINGS.salary;
  return {
    settings: {
      startMonth: ymString(start),
      startBalance,
      salary: a.salary,
      monthlySave: round500(a.salary * ratio),
      housePrice: a.housePrice,
      ...(a.buyYears ? { goalMonth: ymString(addMonths(today, a.buyYears * 12)) } : {}),
    },
    events,
    phases: surveyPhases(a),
  };
}

/** 依回答挑選待辦清單的階段與項目 */
export function surveyPhases(a: SurveyAnswers): TaskPhase[] {
  const base = new Map(TASK_PHASES.map((p) => [p.id, p]));
  const item = (id: string): TaskItem => {
    const [pid] = id.split('-');
    const t = base.get(pid)!.tasks.find((x) => x.id === id)!;
    return { ...t };
  };
  const copy = (id: string, title?: string): TaskPhase => {
    const p = base.get(id)!;
    return { id, title: title ?? p.title, tasks: p.tasks.map((t) => ({ ...t })) };
  };

  const out: TaskPhase[] = [];
  const student = a.status === 'college' || a.status === 'grad';
  const working = a.status === 'working';

  if (student) {
    const p = copy('grad');
    // 未滿 18 歲還不能辦信用卡
    if (a.age < 18) p.tasks[0] = { id: 'grad-1', text: '先用簽帳金融卡練習記帳與控制花費' };
    if (a.master || a.status === 'grad') p.tasks.push({ id: 'grad-m1', text: '研究所期間找助理或兼職，每月固定存一部分' });
    out.push(p);
  } else if (a.status === 'graduated') {
    const p = copy('grad', '開始上班前');
    p.tasks = p.tasks.filter((t) => t.id !== 'grad-3');
    p.tasks.push({ id: 'grad-j1', text: '找工作時問清楚薪水結構：底薪、年終、調薪' });
    out.push(p);
  }

  if (a.status === 'serving' || (!working && a.military)) out.push(copy('army', '服役期間'));

  // 很快就要買房：提早開始看屋與試算貸款
  const soon = a.buyYears !== null && a.buyYears <= 3;

  if (working) {
    const now: TaskPhase = {
      id: 'now',
      title: '現在開始',
      tasks: [item('army-3'), item('y1-2'), item('y1-3'), item('y1-4')],
    };
    if (a.workYears === '3to5' || a.workYears === 'gt5') now.tasks.push(item('y23-3'));
    if (a.workYears === 'gt5' || soon) now.tasks.push(item('y45-1'), item('y45-3'));
    out.push(now);
    if (a.workYears === 'lt1' || a.workYears === '1to3') out.push(copy('y23', '接下來 1–2 年'));
    if (a.workYears !== 'gt5' && !soon) out.push(copy('y45', '接下來 3–5 年'));
  } else {
    out.push(copy('y1'), copy('y23'), copy('y45'));
  }

  const pre = copy('pre');
  // 年紀越大，房貸年限越受限制
  if (a.age >= 30) pre.tasks.push({ id: 'pre-age', text: '確認貸款年限：買房時的年齡加貸款年數最好不超過 75' });
  out.push(pre, copy('check'));

  // 填了想買的區域，就把待辦裡的「想買區域」「這一區」換成實際的區域
  const area = a.area.trim();
  if (area) {
    for (const p of out) {
      p.tasks = p.tasks.map((t) => ({ ...t, text: t.text.replace('想買區域', area).replace('這一區', area) }));
    }
  }
  return out;
}

/**
 * 預覽用：預計哪個月可以達標（240 個月內達不到為 null）。
 * 還沒上班：照計畫（假設上班時存到起始存款）；
 * 已經上班（有 actual）：和首頁一樣，從目前的存款往後推算。
 */
export function previewTarget(
  current: PlanSettings,
  plan: SurveyPlan,
  actual?: { total: number; today: YearMonth },
): { settings: PlanSettings; target: YearMonth | null } {
  const settings: PlanSettings = { ...current, ...plan.settings };
  const schedule = buildSchedule(settings);
  if (actual) return { settings, target: forecastTargetMonth(settings, schedule, actual.total, actual.today) };
  return { settings, target: schedule.targetIndex === null ? null : yearMonthOf(settings, schedule.targetIndex) };
}
