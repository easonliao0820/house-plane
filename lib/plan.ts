// 首購存錢計畫的計算邏輯（CLAUDE.md 第 5 節）
// 全部是純函式：不讀資料庫、不碰畫面，方便寫單元測試。

/* ========== 型別 ========== */

/** 計畫假設（5.1） */
export interface PlanSettings {
  /** 開始上班的月份（第 1 個月），格式 'YYYY-MM' */
  startMonth: string;
  /** 開始上班時預計有的存款（元）。只用來規劃目標，不算進實際總額 */
  startBalance: number;
  /** 起薪（元／月） */
  salary: number;
  /** 每年加薪（%） */
  raisePct: number;
  /** 加薪月份（1–12） */
  raiseMonth: number;
  /** 第 1 年每月存款（元） */
  monthlySave: number;
  /** 年終幾個月 */
  bonusMonths: number;
  /** 年終存下幾 % */
  bonusSavePct: number;
  /** 年終入帳月份（1–12） */
  bonusMonth: number;
  /** 目標房價（萬元） */
  housePrice: number;
  /** 頭期款（%） */
  downPct: number;
  /** 稅費、仲介、代書（%） */
  feesPct: number;
  /** 修繕與家具（萬元） */
  renovation: number;
  /** 緊急預備金（萬元） */
  emergency: number;
}

export const DEFAULT_SETTINGS: PlanSettings = {
  startMonth: '2028-07',
  startBalance: 190000,
  salary: 50000,
  raisePct: 3,
  raiseMonth: 7,
  monthlySave: 35000,
  bonusMonths: 1.5,
  bonusSavePct: 70,
  bonusMonth: 2,
  housePrice: 1100,
  downPct: 20,
  feesPct: 4,
  renovation: 40,
  emergency: 26,
};

/** 日曆月份 */
export interface YearMonth {
  year: number;
  month: number; // 1–12
}

/** 每月目標表的一列（5.3） */
export interface ScheduleRow extends YearMonth {
  /** 第幾個月（從 1 開始） */
  index: number;
  /** 當月薪水 */
  salary: number;
  /** 當月目標存款 */
  save: number;
  /** 當月年終要存下的金額（非年終月份為 0） */
  bonus: number;
  /** 目標累計（含起始存款） */
  cum: number;
}

export interface Schedule {
  rows: ScheduleRow[];
  /** 達標月份（第幾個月）；240 個月內達不到為 null */
  targetIndex: number | null;
  need: number;
}

/**
 * deposit 存入、withdraw 提領、etf_adjust ETF 市值調整、
 * balance_adjust 校正存款（輸入實際現金存款，自動記差額）
 */
export type TransactionType = 'deposit' | 'withdraw' | 'etf_adjust' | 'balance_adjust';

/** 是否為「調整」類紀錄（不算本月存款） */
export const isAdjustment = (type: TransactionType): boolean => type === 'etf_adjust' || type === 'balance_adjust';
export type Account = 'cash' | 'etf';

export interface Transaction {
  /** 'YYYY-MM-DD' */
  date: string;
  type: TransactionType;
  account: Account;
  /** 整數（元）。存入、提領都存正數；兩種調整存差額，可正可負 */
  amount: number;
}

/* ========== 小工具 ========== */

export const MAX_MONTHS = 240;

/** 四捨五入到 500 元 */
export const round500 = (x: number): number => Math.round(x / 500) * 500;

/** 'YYYY-MM' → { year, month } */
export function parseYearMonth(ym: string): YearMonth {
  const [year, month] = ym.split('-').map(Number);
  return { year, month };
}

/** 往後加 k 個月 */
export function addMonths({ year, month }: YearMonth, k: number): YearMonth {
  const total = year * 12 + (month - 1) + k;
  return { year: Math.floor(total / 12), month: (total % 12) + 1 };
}

/** 某個日曆月份是計畫的第幾個月（startMonth = 1；之前會是 0 或負數） */
export function monthIndexOf(settings: PlanSettings, ym: YearMonth): number {
  const start = parseYearMonth(settings.startMonth);
  return ym.year * 12 + ym.month - (start.year * 12 + start.month) + 1;
}

/** 第 i 個月對應的日曆月份 */
export function yearMonthOf(settings: PlanSettings, index: number): YearMonth {
  return addMonths(parseYearMonth(settings.startMonth), index - 1);
}

/* ========== 5.2 需要的現金 ========== */

export function calcNeed(s: PlanSettings): number {
  return (
    (s.housePrice * 10000 * (s.downPct + s.feesPct)) / 100 +
    s.renovation * 10000 +
    s.emergency * 10000
  );
}

/** 需要的現金明細（計畫設定頁顯示用），加總等於 calcNeed */
export function needBreakdown(s: PlanSettings) {
  return [
    { label: '頭期款', note: `房價 × ${s.downPct}%`, amount: (s.housePrice * 10000 * s.downPct) / 100 },
    { label: '稅費、仲介、代書', note: `房價 × ${s.feesPct}%`, amount: (s.housePrice * 10000 * s.feesPct) / 100 },
    { label: '修繕與家具', note: '', amount: s.renovation * 10000 },
    { label: '緊急預備金', note: '', amount: s.emergency * 10000 },
  ];
}

/**
 * 照計畫達標月份和「想要的買房月份」差幾個月：
 * 正數＝照計畫會晚這麼多個月，負數＝會提早，0＝剛好。任一個沒有就是 null。
 */
export function goalGap(planTarget: YearMonth | null, goalMonth: string | undefined): number | null {
  if (!planTarget || !goalMonth || !/^\d{4}-(0[1-9]|1[0-2])$/.test(goalMonth)) return null;
  const goal = parseYearMonth(goalMonth);
  return planTarget.year * 12 + planTarget.month - (goal.year * 12 + goal.month);
}

/* ========== 5.3 每月目標表 ========== */

/** 建立每月目標表，算到達標月份 N 為止（最多 240 個月） */
export function buildSchedule(s: PlanSettings): Schedule {
  const need = calcNeed(s);
  const start = parseYearMonth(s.startMonth);
  const rows: ScheduleRow[] = [];
  let raises = 0;
  let cum = s.startBalance;
  let targetIndex: number | null = null;

  for (let i = 1; i <= MAX_MONTHS; i++) {
    const { year, month } = addMonths(start, i - 1);
    // 第 1 個月本身不算加薪
    if (i > 1 && month === s.raiseMonth) raises++;
    const factor = Math.pow(1 + s.raisePct / 100, raises);
    const salary = s.salary * factor;
    const save = round500(s.monthlySave * factor);
    // 第一次年終上班未滿一年，按 (i − 1) / 12 比例計算
    const bonus =
      month === s.bonusMonth && i > 1
        ? round500(((salary * s.bonusMonths * s.bonusSavePct) / 100) * Math.min(1, (i - 1) / 12))
        : 0;
    cum += save + bonus;
    rows.push({ index: i, year, month, salary, save, bonus, cum });
    if (cum >= need) {
      targetIndex = i;
      break;
    }
  }
  return { rows, targetIndex, need };
}

/** 第 i 個月的目標（存款＋年終）；超過表格範圍時沿用最後一個月的存款 */
export function monthTarget(schedule: Schedule, index: number): number {
  if (index < 1) return 0;
  const row = schedule.rows[index - 1];
  if (row) return row.save + row.bonus;
  return schedule.rows[schedule.rows.length - 1]?.save ?? 0;
}

/** 第 i 個月的目標累計；還沒開始上班時為起始存款，超過 N 時為最後一列的累計 */
export function targetCumulative(schedule: Schedule, s: PlanSettings, index: number): number {
  if (index < 1) return s.startBalance;
  const row = schedule.rows[Math.min(index, schedule.rows.length) - 1];
  return row ? row.cum : s.startBalance;
}

/* ========== 5.4 實際總額與預估達標月份 ========== */

/** 帶正負號的金額：提領為負，其他照原值 */
export const signedAmount = (t: Transaction): number =>
  t.type === 'withdraw' ? -t.amount : t.amount;

export interface Balances {
  cash: number;
  etf: number;
  total: number;
}

/** 實際總額：所有紀錄加總（起始存款只用來規劃，不算進來；目前存款用「校正存款」設定） */
export function calcBalances(txs: Transaction[]): Balances {
  let cash = 0;
  let etf = 0;
  for (const t of txs) {
    if (t.account === 'etf') etf += signedAmount(t);
    else cash += signedAmount(t);
  }
  return { cash, etf, total: cash + etf };
}

/** 本月已存：這個日曆月份的存入減提領（不含 ETF 市值調整、校正存款） */
export function savedInMonth(txs: Transaction[], ym: YearMonth): number {
  const key = `${ym.year}-${String(ym.month).padStart(2, '0')}`;
  return txs
    .filter((t) => t.date.startsWith(key) && !isAdjustment(t.type))
    .reduce((sum, t) => sum + signedAmount(t), 0);
}

/** 領先（正）或落後（負）計畫：實際總額 − 今天所在月份的目標累計 */
export function leadOrLag(
  s: PlanSettings,
  schedule: Schedule,
  actualTotal: number,
  today: YearMonth,
): number {
  return actualTotal - targetCumulative(schedule, s, monthIndexOf(s, today));
}

/**
 * 預估達標月份：從今天所在的月份開始，以實際總額為起點，
 * 之後每個月照目標表加上 save + bonus；超過 N 之後沿用最後一個月的存款。
 * 240 個月內達不到回傳 null。
 */
export function forecastTargetMonth(
  s: PlanSettings,
  schedule: Schedule,
  actualTotal: number,
  today: YearMonth,
): YearMonth | null {
  if (actualTotal >= schedule.need) return today;
  const current = monthIndexOf(s, today);
  let total = actualTotal;
  for (let k = 1; k <= MAX_MONTHS; k++) {
    const index = current + k;
    total += monthTarget(schedule, index);
    if (total >= schedule.need) return yearMonthOf(s, index);
  }
  return null;
}

/* ========== 5.5 建議的 ETF 比例 ========== */

/** 第 i 個月建議的 ETF 比例（%），N 為達標月份 */
export function suggestedEtfPct(targetIndex: number, index: number): number {
  const cashFrom = targetIndex - 12;
  const drawFrom = Math.min(49, Math.max(1, targetIndex - 24));
  if (index >= cashFrom) return 0;
  if (index >= drawFrom) return (30 * (cashFrom - index)) / (cashFrom - drawFrom);
  return 55;
}

/* ========== 5.6 房貸 ========== */

export interface MortgageInput {
  /** 房價（萬元） */
  priceWan: number;
  /** 貸款成數（%） */
  loanPct: number;
  /** 年利率（%） */
  ratePct: number;
  /** 年限 */
  years: number;
  /** 寬限期（年） */
  graceYears: number;
}

export interface MortgageResult {
  loan: number;
  downPayment: number;
  monthly: number;
  graceMonthly: number;
  totalInterest: number;
}

export function calcMortgage(m: MortgageInput): MortgageResult {
  const price = m.priceWan * 10000;
  const loan = (price * m.loanPct) / 100;
  const r = m.ratePct / 100 / 12;
  const n = (m.years - m.graceYears) * 12;
  const monthly = r > 0 ? (loan * r) / (1 - Math.pow(1 + r, -n)) : loan / n;
  const graceMonthly = loan * r;
  const totalInterest = monthly * n + graceMonthly * m.graceYears * 12 - loan;
  return { loan, downPayment: price - loan, monthly, graceMonthly, totalInterest };
}

/** 房貸佔達標月份薪水的比例 */
export function mortgageSalaryRatio(monthly: number, schedule: Schedule): number | null {
  if (schedule.targetIndex === null) return null;
  return monthly / schedule.rows[schedule.targetIndex - 1].salary;
}

/* ========== 首頁摘要（4.1） ========== */

export interface HomeSummary {
  today: YearMonth;
  /** 今天是計畫第幾個月（還沒上班時 ≤ 0） */
  index: number;
  /** 是否已經開始上班 */
  started: boolean;
  /** 距離開始上班還有幾個月（已開始為 0） */
  monthsUntilStart: number;
  need: number;
  balances: Balances;
  /** 目前總額 / 需要的現金（可能超過 1） */
  ratio: number;
  /** 預估達標月份 */
  forecast: YearMonth | null;
  /** 本月已存（存入 − 提領） */
  monthSaved: number;
  /** 本月目標（存款＋年終） */
  monthGoal: number;
  /** 本月年終目標（非年終月份為 0） */
  monthBonus: number;
  /** 本月目標還差多少（不會小於 0） */
  monthRemaining: number;
  /** 領先（正）／落後（負）；還沒上班為 null */
  lead: number | null;
  /** 目前 ETF 佔總額比例（0–1） */
  etfRatio: number;
  /** 這個階段建議的 ETF 比例（%）；計畫達不到時為 null */
  suggestedEtf: number | null;
}

export function homeSummary(s: PlanSettings, txs: Transaction[], today: YearMonth): HomeSummary {
  const schedule = buildSchedule(s);
  const balances = calcBalances(txs);
  const index = monthIndexOf(s, today);
  const started = index >= 1;
  const monthSaved = savedInMonth(txs, today);
  const monthGoal = monthTarget(schedule, index);
  const row = started ? schedule.rows[index - 1] : undefined;
  return {
    today,
    index,
    started,
    monthsUntilStart: started ? 0 : 1 - index,
    need: schedule.need,
    balances,
    ratio: schedule.need > 0 ? balances.total / schedule.need : 0,
    forecast: forecastTargetMonth(s, schedule, balances.total, today),
    monthSaved,
    monthGoal,
    monthBonus: row?.bonus ?? 0,
    monthRemaining: Math.max(0, monthGoal - monthSaved),
    lead: started ? leadOrLag(s, schedule, balances.total, today) : null,
    etfRatio: balances.total > 0 ? Math.max(0, balances.etf) / balances.total : 0,
    suggestedEtf:
      schedule.targetIndex === null ? null : suggestedEtfPct(schedule.targetIndex, Math.max(1, index)),
  };
}

/* ========== 紀錄頁：依月份分組（4.3） ========== */

export interface MonthGroup<T extends Transaction> extends YearMonth {
  /** 'YYYY-MM' */
  key: string;
  /** 這個月是計畫第幾個月（還沒上班 ≤ 0） */
  index: number;
  /** 這個月已存（存入 − 提領，不含調整）；用全部紀錄計算，不受篩選影響 */
  saved: number;
  /** 這個月的目標；還沒上班為 null */
  goal: number | null;
  /** 這個月要顯示的紀錄（新的在前） */
  items: T[];
}

/**
 * 依月份分組，新的月份在前。
 * all：全部紀錄（用來算已存）；shown：篩選後要顯示的紀錄（預設＝全部）。
 */
export function groupByMonth<T extends Transaction>(s: PlanSettings, all: T[], shown: T[] = all): MonthGroup<T>[] {
  const schedule = buildSchedule(s);
  const groups = new Map<string, MonthGroup<T>>();
  const sorted = [...shown].sort((a, b) => b.date.localeCompare(a.date));
  for (const t of sorted) {
    const key = t.date.slice(0, 7);
    let g = groups.get(key);
    if (!g) {
      const ym = parseYearMonth(key);
      const index = monthIndexOf(s, ym);
      g = { ...ym, key, index, saved: savedInMonth(all, ym), goal: index >= 1 ? monthTarget(schedule, index) : null, items: [] };
      groups.set(key, g);
    }
    g.items.push(t);
  }
  return [...groups.values()];
}

/* ========== 里程碑（3.2） ========== */

export const MILESTONES = [0.1, 0.25, 0.5, 0.75, 1] as const;

/** 已經達到的里程碑 */
export function reachedMilestones(ratio: number): number[] {
  return MILESTONES.filter((m) => ratio >= m);
}

/** 從 prev 變成 next 時跨過的里程碑（只算往上跨） */
export function crossedMilestones(prev: number, next: number): number[] {
  return MILESTONES.filter((m) => prev < m && next >= m);
}

/* ========== 計畫設定（4.5） ========== */

/** 計畫的達標月份 N（日曆月份）；240 個月內達不到為 null */
export function planTargetMonth(s: PlanSettings): YearMonth | null {
  const { targetIndex } = buildSchedule(s);
  return targetIndex === null ? null : yearMonthOf(s, targetIndex);
}

type FieldRule = { min: number; max: number; integer?: boolean; label: string };
const RULES: Record<Exclude<keyof PlanSettings, 'startMonth'>, FieldRule> = {
  startBalance: { min: 0, max: 1e9, integer: true, label: '起始存款' },
  salary: { min: 1, max: 1e8, integer: true, label: '起薪' },
  raisePct: { min: 0, max: 50, label: '每年加薪' },
  raiseMonth: { min: 1, max: 12, integer: true, label: '加薪月份' },
  monthlySave: { min: 0, max: 1e8, integer: true, label: '每月存款' },
  bonusMonths: { min: 0, max: 24, label: '年終月數' },
  bonusSavePct: { min: 0, max: 100, label: '年終存下比例' },
  bonusMonth: { min: 1, max: 12, integer: true, label: '年終月份' },
  housePrice: { min: 1, max: 100000, label: '目標房價' },
  downPct: { min: 0, max: 100, label: '頭期款' },
  feesPct: { min: 0, max: 30, label: '稅費比例' },
  renovation: { min: 0, max: 10000, label: '修繕與家具' },
  emergency: { min: 0, max: 10000, label: '緊急預備金' },
};

/** 檢查計畫設定，回傳每個欄位的錯誤訊息（沒有錯誤就是空物件） */
export function validateSettings(s: PlanSettings): Partial<Record<keyof PlanSettings, string>> {
  const errors: Partial<Record<keyof PlanSettings, string>> = {};
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(s.startMonth)) errors.startMonth = '請選擇開始上班的月份';
  for (const [key, r] of Object.entries(RULES) as [keyof typeof RULES, FieldRule][]) {
    const v = s[key];
    if (typeof v !== 'number' || Number.isNaN(v)) errors[key] = `請輸入${r.label}`;
    else if (v < r.min || v > r.max) errors[key] = `${r.label}要在 ${r.min} 到 ${r.max.toLocaleString('zh-TW')} 之間`;
    else if (r.integer && !Number.isInteger(v)) errors[key] = `${r.label}要是整數`;
  }
  return errors;
}

/* ========== 願望清單分組（4.4） ========== */

export interface WishLike {
  room: string;
  priority: string;
  price: number | null;
  bought: boolean;
  createdAt: string;
}

export interface WishGroup<T extends WishLike> {
  room: string;
  items: T[];
  /** 這個房間未買到的預估小計 */
  subtotal: number;
}

/**
 * 依房間分組（照 rooms 的順序，空的房間不列出）。
 * 每組裡：未買到的在前、已買到的在後，各自依新增時間排序。
 */
export function groupWishes<T extends WishLike>(items: T[], rooms: readonly string[], priority: string = 'all'): WishGroup<T>[] {
  const shown = priority === 'all' ? items : items.filter((w) => w.priority === priority);
  return rooms
    .map((room) => {
      const list = shown
        .filter((w) => w.room === room)
        .sort((a, b) => Number(a.bought) - Number(b.bought) || a.createdAt.localeCompare(b.createdAt));
      return { room, items: list, subtotal: list.filter((w) => !w.bought).reduce((sum, w) => sum + (w.price ?? 0), 0) };
    })
    .filter((g) => g.items.length > 0);
}

/* ========== 5.7 願望清單預算 ========== */

export interface WishItemLike {
  price: number | null;
  bought: boolean;
}

export function calcWishBudget(s: PlanSettings, items: WishItemLike[]) {
  const total = items.filter((w) => !w.bought).reduce((sum, w) => sum + (w.price ?? 0), 0);
  const budget = s.renovation * 10000;
  return {
    total,
    budget,
    ratio: budget > 0 ? total / budget : 0,
    boughtCount: items.filter((w) => w.bought).length,
  };
}

/* ========== 看屋筆記（4.5） ========== */

export interface HouseLike {
  /** 總價（萬元） */
  priceWan: number | null;
  /** 建坪 */
  ping: number | null;
  score: number | null;
  createdAt: string;
}

/** 每坪單價（萬元／坪）；總價或坪數沒填就是 null */
export function pricePerPing(h: Pick<HouseLike, 'priceWan' | 'ping'>): number | null {
  if (h.priceWan == null || h.ping == null || h.ping <= 0) return null;
  return h.priceWan / h.ping;
}

export type HouseSort = 'latest' | 'score' | 'unitPrice' | 'price';

/** 依最新、最喜歡、單價最低、總價最低排序；沒有該欄位的排最後，同分時新的在前 */
export function sortHouses<T extends HouseLike>(items: T[], by: HouseSort): T[] {
  const key = (h: T): number | null => {
    if (by === 'score') return h.score == null ? null : -h.score;
    if (by === 'unitPrice') return pricePerPing(h);
    if (by === 'price') return h.priceWan;
    return null;
  };
  return [...items].sort((a, b) => {
    const ka = key(a);
    const kb = key(b);
    if (ka !== kb) {
      if (ka == null) return 1;
      if (kb == null) return -1;
      return ka - kb;
    }
    return b.createdAt.localeCompare(a.createdAt);
  });
}

/* ========== 房貸試算的壓力等級（4.5） ========== */

/** 房貸佔薪比例：三分之一以內合理、超過一半壓力很大 */
export function mortgageLevel(ratio: number): 'ok' | 'tight' | 'heavy' {
  if (ratio <= 1 / 3) return 'ok';
  if (ratio <= 0.5) return 'tight';
  return 'heavy';
}

/* ========== 備份提醒（4.5） ========== */

export const BACKUP_REMIND_DAYS = 30;

/** 兩個時間相差幾天（無條件捨去） */
export function daysBetween(fromIso: string, toIso: string): number {
  return Math.floor((Date.parse(toIso) - Date.parse(fromIso)) / 86_400_000);
}

/**
 * 是否要提醒備份：有資料、而且超過 30 天沒備份。
 * 從沒備份過時，從開始使用（完成引導）那天起算。
 */
export function needsBackup(lastBackupAt: string | null, startedAt: string | null, hasData: boolean, nowIso: string): boolean {
  if (!hasData) return false;
  const from = lastBackupAt ?? startedAt;
  if (!from) return true;
  return daysBetween(from, nowIso) > BACKUP_REMIND_DAYS;
}

/* ========== 上班前的人生時程（首頁倒數進度條） ========== */

export interface LifeEvent {
  id: string;
  /** 事件名稱，例如「實習」「當兵」「碩士」 */
  name: string;
  /** 開始月份 'YYYY-MM' */
  month: string;
}

/** 「上班」節點的預設名稱（可以在計畫設定改，存在 settings.workName） */
export const DEFAULT_WORK_NAME = '上班';

/** 預設事件（「上班」不用存，固定用計畫的 startMonth） */
export const DEFAULT_LIFE_EVENTS: LifeEvent[] = [
  { id: 'internship', name: '實習', month: '2027-02' },
  { id: 'military', name: '當兵', month: '2027-07' },
];

export interface TimelineMarker {
  id: string;
  name: string;
  month: YearMonth;
  /** 在進度條上的位置 0–1 */
  pos: number;
  /** 標籤放第幾排（0 最靠近進度條），避免文字重疊 */
  row: number;
  /** 標籤對齊：靠左邊緣時靠左、靠右邊緣時靠右 */
  align: 'start' | 'center' | 'end';
  /** 是否已經開始（今天已過這個月份的第一天） */
  passed: boolean;
  /** 是否為終點「上班」 */
  isWork: boolean;
  /** 從今天所在的月份算，還有幾個月（已開始為 0） */
  monthsLeft: number;
}

export interface Timeline {
  /** 進度條起點（開始使用 app 那天）'YYYY-MM-DD' */
  start: string;
  /** 今天走到哪裡 0–1 */
  progress: number;
  markers: TimelineMarker[];
  /** 標籤共有幾排 */
  rows: number;
  /** 最近一個還沒開始的事件（都開始了就是「上班」）；倒數用 */
  next: TimelineMarker;
}

/** 兩個標籤至少要隔多遠（佔整條的比例），太近就放到上一排 */
const LABEL_GAP = 0.2;
const EDGE = 0.1;

const dayNum = (date: string) => {
  const [y, m, d] = date.split('-').map(Number);
  return Date.UTC(y, m - 1, d) / 86_400_000;
};
const ymDate = (ym: YearMonth) => `${ym.year}-${String(ym.month).padStart(2, '0')}-01`;

/**
 * 首頁上班前的進度條：起點是開始使用 app 那天，終點是開始上班的月份。
 * 事件依日期放在進度條上；早於起點的放在最左邊，晚於上班的不顯示。
 */
export function lifeTimeline(
  startMonth: string,
  start: string,
  today: string,
  events: LifeEvent[],
  workName: string = DEFAULT_WORK_NAME,
): Timeline {
  const work = parseYearMonth(startMonth);
  const from = dayNum(start);
  const to = dayNum(ymDate(work));
  const span = to - from;
  const posOf = (date: string) => (span <= 0 ? 1 : Math.min(1, Math.max(0, (dayNum(date) - from) / span)));
  const todayNum = dayNum(today);
  const [ty, tm] = today.split('-').map(Number);

  const list = events
    .filter((e) => /^\d{4}-(0[1-9]|1[0-2])$/.test(e.month) && e.month < startMonth)
    .map((e) => ({ id: e.id, name: e.name, month: parseYearMonth(e.month), isWork: false }))
    .sort((a, b) => a.month.year * 12 + a.month.month - (b.month.year * 12 + b.month.month));
  // 「上班」先放在最下面那排（火柴人頭上），其他事件找第一排放得下的位置
  const workItem = { id: 'work', name: workName.trim() || DEFAULT_WORK_NAME, month: work, isWork: true };
  const rows: number[][] = [];
  const place = (e: typeof workItem): TimelineMarker => {
    const pos = posOf(ymDate(e.month));
    let row = rows.findIndex((r) => r.every((p) => Math.abs(pos - p) >= LABEL_GAP));
    if (row === -1) row = rows.push([]) - 1;
    rows[row].push(pos);
    return {
      ...e,
      pos,
      row,
      align: pos < EDGE ? 'start' : pos > 1 - EDGE ? 'end' : 'center',
      passed: todayNum >= dayNum(ymDate(e.month)),
      monthsLeft: Math.max(0, e.month.year * 12 + e.month.month - (ty * 12 + tm)),
    };
  };
  const workMarker = place(workItem);
  const markers = [...list.map(place), workMarker];

  const next = markers.find((m) => !m.passed) ?? workMarker;
  return { start, progress: posOf(today), markers, rows: rows.length, next };
}

/* ========== 我的 ETF：股數 × 收盤價 ========== */

export interface HoldingLike {
  code: string;
  shares: number;
}

/**
 * 持股市值。有任何一檔查不到收盤價時，value 為 null（不要用不完整的數字去調帳）。
 */
export function holdingsValue(holdings: HoldingLike[], prices: Record<string, { close: number }>) {
  const missing = holdings.filter((h) => !prices[h.code]).map((h) => h.code);
  const rows = holdings.map((h) => ({ ...h, close: prices[h.code]?.close ?? null, value: prices[h.code] ? Math.round(h.shares * prices[h.code].close) : null }));
  const value = missing.length ? null : rows.reduce((a, r) => a + (r.value ?? 0), 0);
  return { rows, value, missing };
}

/**
 * 每天自動更新 ETF 市值要記多少：
 * 今天已經有一筆自動調整時，先把它扣掉再算（同一天只保留一筆，直接改那一筆）。
 * 回傳這一筆應該是多少（0 代表不需要調整）。
 */
export function etfAutoAdjustAmount(etfBalance: number, todayAutoAmount: number, marketValue: number): number {
  return marketValue - (etfBalance - todayAutoAmount);
}
