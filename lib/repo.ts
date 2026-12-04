// 所有資料的讀寫都集中在這裡（CLAUDE.md 第 8 節）
// 之後如果要改成雲端同步，只需要換掉這個檔案的實作。
import {
  PRIORITIES,
  ROOMS,
  defaultLifeEvents,
  defaultTaskPhases,
  getDb,
  type HoldingRow,
  type HouseRow,
  type LifeEventRow,
  type SettingsRow,
  type TaskDoneRow,
  type TaskPhaseRow,
  type TransactionRow,
  type WishlistItemRow,
} from './db';
import { DEFAULT_SETTINGS, calcBalances, etfAutoAdjustAmount, holdingsValue, type PlanSettings } from './plan';
import { buildSurveyPlan, type SurveyAnswers, type SurveyPlan } from './survey';
import { PHASE_TITLE_MAX, TASK_TEXT_MAX, moveItem } from './tasks';
import { effectivePrices, isStockCode, priceTimeText, type StockPrices } from './twse';

const now = () => new Date().toISOString();
const newId = () => crypto.randomUUID();

/** 輸入資料有問題時丟出的錯誤（訊息可以直接顯示給使用者） */
export class ValidationError extends Error {}

/* ========== 計畫設定 ========== */

/** 取得設定；第一次開啟時沒有設定，就用預設值建立一筆 */
export async function ensureSettings(): Promise<SettingsRow> {
  const db = getDb();
  return db.transaction('rw', db.settings, async () => {
    const existing = await db.settings.get('main');
    if (existing) return existing;
    const row: SettingsRow = { id: 'main', ...DEFAULT_SETTINGS, updatedAt: now() };
    await db.settings.put(row);
    return row;
  });
}

export async function updateSettings(patch: Partial<PlanSettings> & { goalMonth?: string; workName?: string }): Promise<SettingsRow> {
  const current = await ensureSettings();
  const row: SettingsRow = { ...current, ...patch, id: 'main', updatedAt: now() };
  await getDb().settings.put(row);
  return row;
}

export async function resetSettings(): Promise<SettingsRow> {
  const row: SettingsRow = { id: 'main', ...DEFAULT_SETTINGS, updatedAt: now() };
  await getDb().settings.put(row);
  return row;
}

/* ========== 紀錄 ========== */

export type TransactionInput = Pick<TransactionRow, 'date' | 'type' | 'account' | 'amount'> & {
  note?: string;
};

function checkTransaction(t: TransactionInput): void {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(t.date)) throw new ValidationError('日期格式不對');
  if (!Number.isInteger(t.amount)) throw new ValidationError('金額要是整數');
  if (t.type === 'etf_adjust') {
    if (t.account !== 'etf') throw new ValidationError('股票市值調整的帳戶必須是股票');
    if (t.amount === 0) throw new ValidationError('市值沒有變化，不需要調整');
  } else if (t.type === 'balance_adjust') {
    if (t.account !== 'cash') throw new ValidationError('校正存款的帳戶必須是現金');
    if (t.amount === 0) throw new ValidationError('存款沒有變化，不需要校正');
  } else if (t.amount <= 0) {
    throw new ValidationError('金額要大於 0');
  }
}

export async function addTransaction(input: TransactionInput): Promise<TransactionRow> {
  checkTransaction(input);
  const row: TransactionRow = { id: newId(), note: '', ...input, createdAt: now() };
  row.note = row.note.trim();
  await getDb().transactions.add(row);
  return row;
}

/**
 * ETF 市值調整：輸入「目前 ETF 市值」，自動算出和帳上 ETF 餘額的差額存成一筆。
 * 差額為 0 時不新增，回傳 null。
 */
export async function addEtfMarketValue(marketValue: number, date: string, note = '') {
  if (!Number.isInteger(marketValue) || marketValue < 0) throw new ValidationError('市值要是 0 以上的整數');
  const txs = await getDb().transactions.toArray();
  const diff = marketValue - calcBalances(txs).etf;
  if (diff === 0) return null;
  return addTransaction({ date, type: 'etf_adjust', account: 'etf', amount: diff, note });
}

/**
 * 校正存款：輸入「目前實際的現金存款」，自動算出和帳上現金的差額存成一筆。
 * 差額為 0 時不新增，回傳 null。
 */
export async function addCashCorrection(actualCash: number, date: string, note = '') {
  if (!Number.isInteger(actualCash) || actualCash < 0) throw new ValidationError('存款要是 0 以上的整數');
  const txs = await getDb().transactions.toArray();
  const diff = actualCash - calcBalances(txs).cash;
  if (diff === 0) return null;
  return addTransaction({ date, type: 'balance_adjust', account: 'cash', amount: diff, note });
}

/* ========== 第一次開啟的引導 ========== */

export async function isOnboarded(): Promise<boolean> {
  return Boolean(await getDb().meta.get('onboarded'));
}

/** 完成引導：記下目前的現金存款與 ETF 市值（0 就不記） */
export async function completeOnboarding(cash: number, etf: number, date: string): Promise<void> {
  if (cash > 0) await addCashCorrection(cash, date, '目前存款');
  if (etf > 0) await addEtfMarketValue(etf, date, '目前股票市值');
  await getDb().meta.put({ key: 'onboarded', value: now() });
}

/**
 * 套用問卷產生的計畫：覆蓋計畫設定裡的相關欄位、規劃（人生事件）、待辦清單（勾選狀態全部清掉）。
 * 紀錄不會動。第一次開啟時（firstRunDate）完成引導，並標記「目前存款還沒填」，首頁會請使用者填。
 */
export async function applySurvey(answers: SurveyAnswers, plan: SurveyPlan, opts?: { firstRunDate: string }): Promise<void> {
  const db = getDb();
  await db.transaction('rw', [db.settings, db.lifeEvents, db.taskPhases, db.taskDone, db.meta], async () => {
    const current = await ensureSettings();
    const settings: SettingsRow = { ...current, ...plan.settings, id: 'main', updatedAt: now() };
    if (!plan.settings.goalMonth) delete settings.goalMonth;
    await db.settings.put(settings);
    const createdAt = now();
    await db.lifeEvents.clear();
    await db.lifeEvents.bulkPut(plan.events.map((e) => ({ ...e, createdAt })));
    await db.taskPhases.clear();
    await db.taskPhases.bulkPut(plan.phases.map((p, order) => ({ id: p.id, title: p.title, order, tasks: p.tasks.map((t) => ({ ...t })) })));
    await db.taskDone.clear();
    // 記下回答，之後「重新填問卷」可以帶入
    await db.meta.put({ key: 'survey', value: JSON.stringify(answers) });
    if (opts) await db.meta.put({ key: 'savingsPending', value: createdAt });
  });
  if (opts) await completeOnboarding(0, 0, opts.firstRunDate);
}

/**
 * 首頁「先記下目前存款」：記成校正存款與股票市值調整（0 就不記）。
 * 有問卷回答時，用這個金額重新估算「上班時的存款」（已經上班＝目前存款）。
 */
export async function saveStartingSavings(cash: number, stock: number, date: string): Promise<void> {
  if (!Number.isInteger(cash) || cash < 0 || !Number.isInteger(stock) || stock < 0) throw new ValidationError('金額要是 0 以上的整數');
  await completeOnboarding(cash, stock, date);
  const answers = await getSurveyAnswers();
  if (answers) {
    const [y, m] = date.split('-').map(Number);
    const { startBalance } = buildSurveyPlan({ ...answers, cash, stock }, { year: y, month: m }).settings;
    await updateSettings({ startBalance });
    await getDb().meta.put({ key: 'survey', value: JSON.stringify({ ...answers, cash, stock }) });
  }
  await getDb().meta.delete('savingsPending');
}

/** 「目前沒有存款」：不再提醒 */
export async function dismissSavingsPrompt(): Promise<void> {
  await getDb().meta.delete('savingsPending');
}

/** 上次填問卷的回答（沒有填過為 null） */
export async function getSurveyAnswers(): Promise<SurveyAnswers | null> {
  const v = (await getDb().meta.get('survey'))?.value;
  if (!v) return null;
  try {
    return JSON.parse(v) as SurveyAnswers;
  } catch {
    return null;
  }
}

export async function updateTransaction(id: string, patch: Partial<TransactionInput>) {
  const db = getDb();
  const current = await db.transactions.get(id);
  if (!current) throw new ValidationError('找不到這筆紀錄');
  const next = { ...current, ...patch };
  // 「買 ETF」的紀錄固定是存入 ETF（股數已經加到持股裡，不能改成別的類型）
  if (current.etfCode) Object.assign(next, { type: 'deposit', account: 'etf' });
  checkTransaction(next);
  next.note = next.note.trim();
  await db.transactions.put(next);
  return next;
}

export async function deleteTransaction(id: string): Promise<void> {
  const db = getDb();
  await db.transaction('rw', [db.transactions, db.holdings], async () => {
    const tx = await db.transactions.get(id);
    // 刪掉「買 ETF」的紀錄：把當時加上的股數扣回去
    if (tx?.etfCode && tx.etfShares) {
      const h = await db.holdings.get(tx.etfCode);
      if (h) {
        const left = h.shares - tx.etfShares;
        if (left > 0) await db.holdings.update(h.code, { shares: left, updatedAt: now() });
        else await db.holdings.delete(h.code);
      }
    }
    await db.transactions.delete(id);
  });
}

/**
 * 買 ETF：記一筆「存入 ETF」（花了多少錢），同時把股數加到「我的 ETF」持股。
 * 之後每天自動更新市值時，會用「股數 × 收盤價」把帳上 ETF 調成實際市值。
 */
export async function buyEtf(input: { code: string; shares: number; amount: number; date: string; note?: string; name?: string }): Promise<TransactionRow> {
  const code = input.code.trim().toUpperCase();
  if (!isStockCode(code)) throw new ValidationError('代號格式不對，例如 2330、0050');
  if (!Number.isInteger(input.shares) || input.shares <= 0) throw new ValidationError('請輸入買了幾股');
  const db = getDb();
  return db.transaction('rw', [db.transactions, db.holdings], async () => {
    const h = await db.holdings.get(code);
    await db.holdings.put({
      code,
      name: input.name ?? h?.name ?? code,
      shares: (h?.shares ?? 0) + input.shares,
      updatedAt: now(),
    });
    const base = `買 ${code} ${input.shares.toLocaleString('zh-TW')} 股`;
    const extra = input.note?.trim();
    const row = await addTransaction({ date: input.date, type: 'deposit', account: 'etf', amount: input.amount, note: extra ? `${base}・${extra}` : base });
    const full = { ...row, etfCode: code, etfShares: input.shares };
    await db.transactions.put(full);
    return full;
  });
}

/* ========== 待辦 ========== */

export async function setTaskDone(taskId: string, done: boolean): Promise<void> {
  const db = getDb();
  if (done) await db.taskDone.put({ taskId, doneAt: now() });
  else await db.taskDone.delete(taskId);
}

/* ----- 編輯待辦清單（4.4）：階段與項目都可以新增、改名、刪除、排序 ----- */

function checkPhaseTitle(title: string): string {
  const t = title.trim();
  if (!t) throw new ValidationError('請輸入階段名稱');
  if ([...t].length > PHASE_TITLE_MAX) throw new ValidationError(`階段名稱最多 ${PHASE_TITLE_MAX} 個字`);
  return t;
}

function checkTaskText(text: string): string {
  const t = text.trim();
  if (!t) throw new ValidationError('請輸入待辦內容');
  if ([...t].length > TASK_TEXT_MAX) throw new ValidationError(`待辦內容最多 ${TASK_TEXT_MAX} 個字`);
  return t;
}

/** 依順序取得所有階段 */
export async function getTaskPhases(): Promise<TaskPhaseRow[]> {
  return getDb().taskPhases.orderBy('order').toArray();
}

/** 修改一個階段（在交易裡讀出、改、寫回） */
async function editPhase(phaseId: string, fn: (p: TaskPhaseRow) => TaskPhaseRow): Promise<TaskPhaseRow> {
  const db = getDb();
  return db.transaction('rw', db.taskPhases, async () => {
    const p = await db.taskPhases.get(phaseId);
    if (!p) throw new ValidationError('找不到這個階段');
    const next = fn(p);
    await db.taskPhases.put(next);
    return next;
  });
}

export async function addTaskPhase(title: string): Promise<TaskPhaseRow> {
  const t = checkPhaseTitle(title);
  const db = getDb();
  return db.transaction('rw', db.taskPhases, async () => {
    const last = await db.taskPhases.orderBy('order').last();
    const row: TaskPhaseRow = { id: newId(), title: t, order: (last?.order ?? -1) + 1, tasks: [] };
    await db.taskPhases.add(row);
    return row;
  });
}

export async function renameTaskPhase(phaseId: string, title: string): Promise<TaskPhaseRow> {
  const t = checkPhaseTitle(title);
  return editPhase(phaseId, (p) => ({ ...p, title: t }));
}

/** 刪除階段，連同裡面項目的勾選狀態 */
export async function deleteTaskPhase(phaseId: string): Promise<void> {
  const db = getDb();
  await db.transaction('rw', [db.taskPhases, db.taskDone], async () => {
    const p = await db.taskPhases.get(phaseId);
    if (!p) return;
    await db.taskDone.bulkDelete(p.tasks.map((t) => t.id));
    await db.taskPhases.delete(phaseId);
  });
}

/** 階段往上（-1）或往下（+1）移一格；移動後重新編號 0, 1, 2… */
export async function moveTaskPhase(phaseId: string, dir: -1 | 1): Promise<void> {
  const db = getDb();
  await db.transaction('rw', db.taskPhases, async () => {
    const list = await db.taskPhases.orderBy('order').toArray();
    const moved = moveItem(list, list.findIndex((p) => p.id === phaseId), dir);
    await db.taskPhases.bulkPut(moved.map((p, i) => ({ ...p, order: i })));
  });
}

export async function addTask(phaseId: string, text: string): Promise<TaskPhaseRow> {
  const t = checkTaskText(text);
  return editPhase(phaseId, (p) => ({ ...p, tasks: [...p.tasks, { id: newId(), text: t }] }));
}

export async function updateTask(phaseId: string, taskId: string, text: string): Promise<TaskPhaseRow> {
  const t = checkTaskText(text);
  return editPhase(phaseId, (p) => {
    if (!p.tasks.some((x) => x.id === taskId)) throw new ValidationError('找不到這個項目');
    return { ...p, tasks: p.tasks.map((x) => (x.id === taskId ? { ...x, text: t } : x)) };
  });
}

/** 刪除項目，連同勾選狀態 */
export async function deleteTask(phaseId: string, taskId: string): Promise<void> {
  const db = getDb();
  await db.transaction('rw', [db.taskPhases, db.taskDone], async () => {
    await editPhase(phaseId, (p) => ({ ...p, tasks: p.tasks.filter((x) => x.id !== taskId) }));
    await db.taskDone.delete(taskId);
  });
}

export async function moveTask(phaseId: string, taskId: string, dir: -1 | 1): Promise<void> {
  await editPhase(phaseId, (p) => ({ ...p, tasks: moveItem(p.tasks, p.tasks.findIndex((x) => x.id === taskId), dir) }));
}

/* ========== 願望清單 ========== */

export type WishInput = Pick<WishlistItemRow, 'name' | 'room' | 'priority'> &
  Partial<Pick<WishlistItemRow, 'price' | 'url' | 'note'>>;

function checkWish(w: WishInput): void {
  if (!w.name.trim()) throw new ValidationError('請輸入名稱');
  if (!ROOMS.includes(w.room)) throw new ValidationError('房間不對');
  if (!PRIORITIES.includes(w.priority)) throw new ValidationError('優先度不對');
  if (w.price != null && (!Number.isInteger(w.price) || w.price < 0)) throw new ValidationError('價格要是 0 以上的整數');
}

export async function addWish(input: WishInput): Promise<WishlistItemRow> {
  checkWish(input);
  const row: WishlistItemRow = {
    id: newId(),
    name: input.name.trim(),
    room: input.room,
    priority: input.priority,
    price: input.price ?? null,
    url: input.url?.trim() ?? '',
    note: input.note?.trim() ?? '',
    bought: false,
    boughtAt: null,
    createdAt: now(),
  };
  await getDb().wishlistItems.add(row);
  return row;
}

export async function updateWish(id: string, patch: Partial<WishInput>) {
  const db = getDb();
  const current = await db.wishlistItems.get(id);
  if (!current) throw new ValidationError('找不到這個項目');
  const next = { ...current, ...patch };
  checkWish(next);
  next.name = next.name.trim();
  await db.wishlistItems.put(next);
  return next;
}

export async function setWishBought(id: string, bought: boolean): Promise<void> {
  await getDb().wishlistItems.update(id, { bought, boughtAt: bought ? now() : null });
}

export async function deleteWish(id: string): Promise<void> {
  await getDb().wishlistItems.delete(id);
}

/* ========== 看屋筆記 ========== */

export type HouseInput = Omit<HouseRow, 'id' | 'createdAt'>;

function checkHouse(h: HouseInput): void {
  if (!h.name.trim()) throw new ValidationError('請輸入名稱或地址');
  if (h.score != null && (h.score < 1 || h.score > 5)) throw new ValidationError('喜歡程度是 1 到 5');
}

export async function addHouse(input: HouseInput): Promise<HouseRow> {
  checkHouse(input);
  const row: HouseRow = { ...input, name: input.name.trim(), id: newId(), createdAt: now() };
  await getDb().houses.add(row);
  return row;
}

export async function updateHouse(id: string, patch: Partial<HouseInput>) {
  const db = getDb();
  const current = await db.houses.get(id);
  if (!current) throw new ValidationError('找不到這間房子');
  const next = { ...current, ...patch };
  checkHouse(next);
  await db.houses.put(next);
  return next;
}

export async function deleteHouse(id: string): Promise<void> {
  await getDb().houses.delete(id);
}

/* ========== 上班前的人生事件（首頁倒數進度條） ========== */

export type LifeEventInput = { name: string; month: string };

function checkLifeEvent(e: LifeEventInput): void {
  if (!e.name.trim()) throw new ValidationError('請輸入事件名稱');
  if (e.name.trim().length > 8) throw new ValidationError('事件名稱最多 8 個字');
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(e.month)) throw new ValidationError('請選擇開始月份');
}

export async function addLifeEvent(input: LifeEventInput): Promise<LifeEventRow> {
  checkLifeEvent(input);
  const row: LifeEventRow = { id: newId(), name: input.name.trim(), month: input.month, createdAt: now() };
  await getDb().lifeEvents.add(row);
  return row;
}

export async function updateLifeEvent(id: string, patch: Partial<LifeEventInput>) {
  const db = getDb();
  const current = await db.lifeEvents.get(id);
  if (!current) throw new ValidationError('找不到這個事件');
  const next = { ...current, ...patch };
  checkLifeEvent(next);
  next.name = next.name.trim();
  await db.lifeEvents.put(next);
  return next;
}

export async function deleteLifeEvent(id: string): Promise<void> {
  await getDb().lifeEvents.delete(id);
}

/**
 * 倒數進度條的起點：開始使用 app 那天（完成引導），
 * 如果有更早的紀錄（例如從備份匯入）就用最早一筆紀錄的日期。沒有就是 null。
 */
export async function getTimelineStart(): Promise<string | null> {
  const db = getDb();
  const [onboarded, first] = await Promise.all([db.meta.get('onboarded'), db.transactions.orderBy('date').first()]);
  const dates = [onboarded?.value.slice(0, 10), first?.date].filter((d): d is string => Boolean(d));
  return dates.length ? dates.sort()[0] : null;
}

/* ========== 我的 ETF：持股與每天自動更新市值 ========== */

export async function setHolding(code: string, shares: number, name?: string): Promise<HoldingRow> {
  const c = code.trim().toUpperCase();
  if (!isStockCode(c)) throw new ValidationError('代號格式不對，例如 2330、0050');
  if (!Number.isInteger(shares) || shares <= 0) throw new ValidationError('股數要是大於 0 的整數');
  const db = getDb();
  const current = await db.holdings.get(c);
  const row: HoldingRow = { code: c, name: name ?? current?.name ?? c, shares, updatedAt: now() };
  await db.holdings.put(row);
  return row;
}

export async function deleteHolding(code: string): Promise<void> {
  await getDb().holdings.delete(code);
}

/** 最近一次抓到的收盤價（存在本機，沒網路時也能顯示） */
export async function getCachedPrices(): Promise<StockPrices | null> {
  const v = (await getDb().meta.get('etfPrices'))?.value;
  return v ? (JSON.parse(v) as StockPrices) : null;
}

export async function cachePrices(p: StockPrices): Promise<void> {
  await getDb().meta.put({ key: 'etfPrices', value: JSON.stringify(p) });
}

export type EtfSyncResult =
  | { status: 'no-holdings' }
  | { status: 'missing'; codes: string[] }
  | { status: 'ok'; value: number; amount: number };

/**
 * 用股價（即時股價比收盤價新時用即時）更新股票市值：股數 × 股價 和帳上 ETF 餘額的差額，記成一筆「ETF 市值」調整。
 * 不讓紀錄被自動調整洗版：
 * 1. 最新一筆紀錄就是自動調整（之後沒有記別的）→ 直接改那一筆：金額加上新的變動、日期改成今天
 * 2. 否則今天已經有自動調整 → 改那一筆（同一天只保留一筆）
 * 3. 都沒有才新增。改完差額變 0 就刪掉。
 */
export async function syncEtfMarketValue(prices: StockPrices, today: string): Promise<EtfSyncResult> {
  const db = getDb();
  return db.transaction('rw', [db.holdings, db.transactions, db.meta], async () => {
    const holdings = await db.holdings.toArray();
    if (!holdings.length) return { status: 'no-holdings' } as const;

    const map = effectivePrices(prices);
    // 順便更新名稱
    for (const h of holdings) {
      const q = map[h.code];
      if (q && q.name !== h.name) await db.holdings.update(h.code, { name: q.name });
    }

    const { value, missing } = holdingsValue(holdings, map);
    if (value === null) return { status: 'missing', codes: missing } as const;

    const all = await db.transactions.toArray();
    // 和紀錄頁一樣的順序：日期新的在前，同一天後記的在前
    const latest = [...all].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))[0];
    const target = latest?.auto ? latest : all.find((t) => t.auto && t.date === today);
    const amount = etfAutoAdjustAmount(calcBalances(all).etf, target?.amount ?? 0, value);
    const note = `自動更新市值（${priceTimeText(prices)}）`;

    if (target) {
      if (amount === 0) await db.transactions.delete(target.id);
      // 日期改成今天；createdAt 也更新，同一天裡才會排在最上面
      else await db.transactions.update(target.id, { amount, note, date: today, createdAt: now() });
    } else if (amount !== 0) {
      await db.transactions.add({ id: newId(), date: today, type: 'etf_adjust', account: 'etf', amount, note, createdAt: now(), auto: true });
    }
    await db.meta.put({ key: 'etfSyncedAt', value: now() });
    return { status: 'ok', value, amount } as const;
  });
}

/* ========== 匯出／匯入（4.5） ========== */

export const BACKUP_APP = 'first-home-savings';
// 備份檔格式沒變（只多了 balance_adjust 類型、lifeEvents、holdings、taskPhases），舊備份檔可以直接匯入
export const BACKUP_VERSION = 1;

export interface BackupData {
  settings: SettingsRow | null;
  transactions: TransactionRow[];
  taskDone: TaskDoneRow[];
  houses: HouseRow[];
  wishlistItems: WishlistItemRow[];
  /** 舊備份檔沒有這個欄位，匯入時改用預設事件 */
  lifeEvents?: LifeEventRow[];
  /** 我的 ETF 持股；舊備份檔沒有這個欄位 */
  holdings?: HoldingRow[];
  /** 待辦清單（可編輯）；舊備份檔沒有這個欄位，匯入時改用預設清單 */
  taskPhases?: TaskPhaseRow[];
}

export interface BackupFile {
  app: typeof BACKUP_APP;
  version: number;
  exportedAt: string;
  data: BackupData;
}

/** 匯出全部資料，並記下這次備份時間 */
export async function exportAll(): Promise<BackupFile> {
  const db = getDb();
  const file = await db.transaction('r', [db.settings, db.transactions, db.taskDone, db.houses, db.wishlistItems, db.lifeEvents, db.holdings, db.taskPhases], async () => ({
    app: BACKUP_APP,
    version: BACKUP_VERSION,
    exportedAt: now(),
    data: {
      settings: (await db.settings.get('main')) ?? null,
      transactions: await db.transactions.orderBy('date').toArray(),
      taskDone: await db.taskDone.toArray(),
      houses: await db.houses.toArray(),
      wishlistItems: await db.wishlistItems.toArray(),
      lifeEvents: await db.lifeEvents.orderBy('month').toArray(),
      holdings: await db.holdings.toArray(),
      taskPhases: await db.taskPhases.orderBy('order').toArray(),
    },
  }));
  await db.meta.put({ key: 'lastBackupAt', value: file.exportedAt });
  return file as BackupFile;
}

/** 紀錄匯出成 CSV（加 BOM，Excel 開啟中文才不會亂碼） */
export async function exportTransactionsCsv(): Promise<string> {
  const rows = await getDb().transactions.orderBy('date').toArray();
  const typeLabel = { deposit: '存入', withdraw: '提領', etf_adjust: '股票市值調整', balance_adjust: '校正存款' } as const;
  const esc = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const lines = [
    '日期,類型,帳戶,金額,備註',
    ...rows.map((t) =>
      [t.date, typeLabel[t.type], t.account === 'etf' ? '股票' : '現金', String(t.type === 'withdraw' ? -t.amount : t.amount), esc(t.note)].join(','),
    ),
  ];
  return '﻿' + lines.join('\n');
}

export async function getLastBackupAt(): Promise<string | null> {
  return (await getDb().meta.get('lastBackupAt'))?.value ?? null;
}

/* ----- 匯入：先檢查，再整批取代 ----- */

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === 'string';
const isNumOrNull = (v: unknown) => v === null || typeof v === 'number';

function checkArray<T>(v: unknown, name: string, ok: (x: Record<string, unknown>) => boolean): T[] {
  if (v === undefined) return [];
  if (!Array.isArray(v)) throw new ValidationError(`備份檔的「${name}」格式不對`);
  v.forEach((x, i) => {
    if (!isObj(x) || !ok(x)) throw new ValidationError(`備份檔的「${name}」第 ${i + 1} 筆格式不對`);
  });
  return v as T[];
}

export interface ParsedBackup {
  file: BackupFile;
  summary: { transactions: number; wishlistItems: number; houses: number; taskDone: number; exportedAt: string };
}

/** 檢查備份檔內容；有問題丟出 ValidationError，不會動到資料庫 */
export function parseBackup(text: string): ParsedBackup {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new ValidationError('這不是有效的 JSON 檔');
  }
  if (!isObj(raw) || raw.app !== BACKUP_APP || !isObj(raw.data)) throw new ValidationError('這不是首購存錢的備份檔');
  if (typeof raw.version !== 'number' || raw.version > BACKUP_VERSION) throw new ValidationError('備份檔版本比 app 新，請先更新 app');
  const d = raw.data;

  let settings: SettingsRow | null = null;
  if (d.settings != null) {
    if (!isObj(d.settings)) throw new ValidationError('備份檔的「計畫設定」格式不對');
    const s = d.settings;
    for (const k of Object.keys(DEFAULT_SETTINGS) as (keyof PlanSettings)[]) {
      if (typeof s[k] !== typeof DEFAULT_SETTINGS[k]) throw new ValidationError(`備份檔的計畫設定缺少「${k}」`);
    }
    settings = { ...(s as unknown as SettingsRow), id: 'main' };
  }

  const transactions = checkArray<TransactionRow>(d.transactions, '紀錄', (t) =>
    isStr(t.id) && isStr(t.date) && /^\d{4}-\d{2}-\d{2}$/.test(t.date) &&
    ['deposit', 'withdraw', 'etf_adjust', 'balance_adjust'].includes(t.type as string) &&
    ['cash', 'etf'].includes(t.account as string) && Number.isInteger(t.amount),
  ).map((t) => ({ ...t, note: isStr(t.note) ? t.note : '', createdAt: isStr(t.createdAt) ? t.createdAt : now() }));

  const taskDone = checkArray<TaskDoneRow>(d.taskDone, '待辦', (t) => isStr(t.taskId));

  const wishlistItems = checkArray<WishlistItemRow>(d.wishlistItems, '願望清單', (w) =>
    isStr(w.id) && isStr(w.name) && ROOMS.includes(w.room as never) &&
    PRIORITIES.includes(w.priority as never) && isNumOrNull(w.price ?? null) && typeof w.bought === 'boolean',
  );

  const houses = checkArray<HouseRow>(d.houses, '看屋筆記', (h) => isStr(h.id) && isStr(h.name));

  const lifeEvents =
    d.lifeEvents === undefined
      ? undefined
      : checkArray<LifeEventRow>(d.lifeEvents, '人生事件', (e) =>
          isStr(e.id) && isStr(e.name) && isStr(e.month) && /^\d{4}-(0[1-9]|1[0-2])$/.test(e.month),
        ).map((e) => ({ ...e, createdAt: isStr(e.createdAt) ? e.createdAt : now() }));

  const holdings = checkArray<HoldingRow>(d.holdings, '我的股票', (h) =>
    isStr(h.code) && isStockCode(h.code) && Number.isInteger(h.shares) && (h.shares as number) > 0,
  ).map((h) => ({ ...h, name: isStr(h.name) ? h.name : h.code, updatedAt: isStr(h.updatedAt) ? h.updatedAt : now() }));

  const taskPhases =
    d.taskPhases === undefined
      ? undefined
      : checkArray<TaskPhaseRow>(d.taskPhases, '待辦清單', (p) =>
          isStr(p.id) && isStr(p.title) && typeof p.order === 'number' && Array.isArray(p.tasks) &&
          p.tasks.every((t: unknown) => isObj(t) && isStr(t.id) && isStr(t.text)),
        ).map((p) => ({ id: p.id, title: p.title, order: p.order, tasks: p.tasks.map((t) => ({ id: t.id, text: t.text })) }));

  const file: BackupFile = {
    app: BACKUP_APP,
    version: raw.version,
    exportedAt: isStr(raw.exportedAt) ? raw.exportedAt : '',
    data: { settings, transactions, taskDone, houses, wishlistItems, ...(lifeEvents ? { lifeEvents } : {}), holdings, ...(taskPhases ? { taskPhases } : {}) },
  };
  return {
    file,
    summary: {
      transactions: transactions.length,
      wishlistItems: wishlistItems.length,
      houses: houses.length,
      taskDone: taskDone.length,
      exportedAt: file.exportedAt,
    },
  };
}

/** 用備份檔整批取代目前所有資料（在同一個交易裡，失敗就全部不變） */
export async function importAll(file: BackupFile): Promise<void> {
  const db = getDb();
  const { data } = file;
  await db.transaction('rw', [db.settings, db.transactions, db.taskDone, db.houses, db.wishlistItems, db.lifeEvents, db.holdings, db.taskPhases, db.meta], async () => {
    // 匯入的資料已經包含存款紀錄，不需要再顯示第一次開啟的引導
    await db.meta.put({ key: 'onboarded', value: now() });
    await Promise.all([db.settings.clear(), db.transactions.clear(), db.taskDone.clear(), db.houses.clear(), db.wishlistItems.clear(), db.lifeEvents.clear(), db.holdings.clear(), db.taskPhases.clear()]);
    await db.settings.put(data.settings ?? { id: 'main', ...DEFAULT_SETTINGS, updatedAt: now() });
    await db.transactions.bulkPut(data.transactions);
    await db.taskDone.bulkPut(data.taskDone);
    await db.houses.bulkPut(data.houses);
    await db.wishlistItems.bulkPut(data.wishlistItems);
    await db.lifeEvents.bulkPut(data.lifeEvents ?? defaultLifeEvents());
    await db.holdings.bulkPut(data.holdings ?? []);
    await db.taskPhases.bulkPut(data.taskPhases ?? defaultTaskPhases());
  });
}

/* ========== 儲存空間 ========== */

/** 請瀏覽器把資料標記為「持久保存」，降低被自動清除的機會。回傳是否成功 */
export async function requestPersistentStorage(): Promise<boolean> {
  if (typeof navigator === 'undefined' || !navigator.storage?.persist) return false;
  if (await navigator.storage.persisted()) return true;
  return navigator.storage.persist();
}
