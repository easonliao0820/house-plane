// 本機資料庫（IndexedDB，用 Dexie 操作）—— CLAUDE.md 第 8 節
// 元件不要直接用這個檔案，請透過 lib/repo.ts 或 lib/hooks.ts。
import Dexie, { type EntityTable } from 'dexie';
import { DEFAULT_LIFE_EVENTS, type Account, type LifeEvent, type PlanSettings, type TransactionType } from './plan';
import { TASK_PHASES, type TaskItem } from './tasks';

/* ========== 資料表型別 ========== */

export interface SettingsRow extends PlanSettings {
  id: 'main';
  /** 想要的買房月份 'YYYY-MM'（選填，只用來顯示和計畫的差距） */
  goalMonth?: string;
  /** 規劃裡「上班」節點的名稱（選填，預設「上班」） */
  workName?: string;
  updatedAt: string;
}

export interface TransactionRow {
  id: string;
  /** 'YYYY-MM-DD' */
  date: string;
  type: TransactionType;
  account: Account;
  /** 整數（元）。存入、提領存正數；ETF 市值調整、校正存款存差額，可正可負 */
  amount: number;
  note: string;
  createdAt: string;
  /** 由「我的 ETF」每天自動更新市值產生的調整（同一天只保留一筆） */
  auto?: boolean;
  /** 「買 ETF」記的存入：買了哪一檔、幾股（刪除這筆時會把股數扣回去） */
  etfCode?: string;
  etfShares?: number;
}

export interface TaskDoneRow {
  taskId: string;
  doneAt: string;
}

/** 待辦清單的一個階段（項目直接放在階段裡，排序就是陣列順序） */
export interface TaskPhaseRow {
  id: string;
  title: string;
  /** 階段的排列順序（小的在前） */
  order: number;
  tasks: TaskItem[];
}

export const defaultTaskPhases = (): TaskPhaseRow[] =>
  TASK_PHASES.map((p, i) => ({ id: p.id, title: p.title, order: i, tasks: p.tasks.map((t) => ({ ...t })) }));

export interface HouseRow {
  id: string;
  name: string;
  area: string;
  visitDate: string | null;
  priceWan: number | null;
  ping: number | null;
  age: number | null;
  floor: string;
  /** 喜歡程度 1–5 */
  score: number | null;
  pros: string;
  cons: string;
  createdAt: string;
}

export const ROOMS = ['living', 'bedroom', 'kitchen', 'bathroom', 'balcony', 'other'] as const;
export type Room = (typeof ROOMS)[number];
export const ROOM_LABELS: Record<Room, string> = {
  living: '客廳',
  bedroom: '臥室',
  kitchen: '廚房',
  bathroom: '浴室',
  balcony: '陽台',
  other: '其他',
};

export const PRIORITIES = ['must', 'want', 'dream'] as const;
export type Priority = (typeof PRIORITIES)[number];
export const PRIORITY_LABELS: Record<Priority, string> = { must: '必要', want: '想要', dream: '夢想' };

export interface WishlistItemRow {
  id: string;
  name: string;
  room: Room;
  /** 整數（元），可空 */
  price: number | null;
  priority: Priority;
  url: string;
  note: string;
  bought: boolean;
  boughtAt: string | null;
  createdAt: string;
}

/** 上班前的人生事件（實習、當兵、碩士…），顯示在首頁的倒數進度條 */
export interface LifeEventRow extends LifeEvent {
  createdAt: string;
}

export const defaultLifeEvents = (): LifeEventRow[] => {
  const createdAt = new Date().toISOString();
  return DEFAULT_LIFE_EVENTS.map((e) => ({ ...e, createdAt }));
};

/** 我的 ETF：持有幾股（只記目前總股數） */
export interface HoldingRow {
  /** 證交所代號，例如 '0050'、'00878' */
  code: string;
  /** 名稱（從收盤價資料帶入，查不到時是代號） */
  name: string;
  /** 股數（整數，零股也可以） */
  shares: number;
  updatedAt: string;
}

export interface MetaRow {
  key: string;
  value: string;
}

/* ========== 資料庫 ========== */

export const DB_NAME = 'first-home-savings';

export class AppDB extends Dexie {
  settings!: EntityTable<SettingsRow, 'id'>;
  transactions!: EntityTable<TransactionRow, 'id'>;
  taskDone!: EntityTable<TaskDoneRow, 'taskId'>;
  houses!: EntityTable<HouseRow, 'id'>;
  wishlistItems!: EntityTable<WishlistItemRow, 'id'>;
  meta!: EntityTable<MetaRow, 'key'>;
  lifeEvents!: EntityTable<LifeEventRow, 'id'>;
  holdings!: EntityTable<HoldingRow, 'code'>;
  taskPhases!: EntityTable<TaskPhaseRow, 'id'>;

  constructor(name = DB_NAME) {
    super(name);
    // 第一個欄位是主鍵，後面是索引。之後改結構請加新的 version(n) 並寫 upgrade()，不要改舊版本。
    const stores = {
      settings: 'id',
      transactions: 'id, date, type',
      taskDone: 'taskId',
      houses: 'id, createdAt',
      wishlistItems: 'id, room, priority, createdAt',
      meta: 'key',
    };
    this.version(1).stores(stores);

    // 第 2 版：實際總額不再自動加上「起始存款」。
    // 舊資料如果已經有紀錄，補一筆「校正存款」＝起始存款，總額才不會變少。
    this.version(2)
      .stores(stores)
      .upgrade(async (tx) => {
        const txTable = tx.table<TransactionRow, string>('transactions');
        const count = await txTable.count();
        if (count === 0) return; // 沒有紀錄：之後由第一次開啟的引導來設定
        const settings = await tx.table<SettingsRow, string>('settings').get('main');
        const first = await txTable.orderBy('date').first();
        const amount = settings?.startBalance ?? 0;
        const createdAt = new Date().toISOString();
        if (amount > 0) {
          await txTable.add({
            id: crypto.randomUUID(),
            date: first?.date ?? createdAt.slice(0, 10),
            type: 'balance_adjust',
            account: 'cash',
            amount,
            note: '起始存款（自動轉換）',
            createdAt,
          });
        }
        await tx.table<MetaRow, string>('meta').put({ key: 'onboarded', value: createdAt });
      });

    // 第 3 版：新增「人生事件」資料表，放入預設的實習、當兵
    this.version(3)
      .stores({ ...stores, lifeEvents: 'id, month' })
      .upgrade(async (tx) => {
        await tx.table<LifeEventRow, string>('lifeEvents').bulkPut(defaultLifeEvents());
      });

    // 第 4 版：新增「我的 ETF」持股資料表（不需要搬資料）
    this.version(4).stores({ ...stores, lifeEvents: 'id, month', holdings: 'code' });

    // 第 5 版：待辦清單從程式碼搬進資料庫（可以自己編輯）。
    // 預設項目的 id 和舊版一樣，已經打勾的狀態不會不見
    this.version(5)
      .stores({ ...stores, lifeEvents: 'id, month', holdings: 'code', taskPhases: 'id, order' })
      .upgrade(async (tx) => {
        await tx.table<TaskPhaseRow, string>('taskPhases').bulkPut(defaultTaskPhases());
      });

    // 全新的資料庫（不會跑 upgrade）也放入預設事件與待辦
    this.on('populate', async (tx) => {
      await tx.table<LifeEventRow, string>('lifeEvents').bulkPut(defaultLifeEvents());
      await tx.table<TaskPhaseRow, string>('taskPhases').bulkPut(defaultTaskPhases());
    });
  }
}

let instance: AppDB | null = null;

/** 取得資料庫（第一次呼叫時才建立，避免在伺服器端執行） */
export function getDb(): AppDB {
  if (!instance) instance = new AppDB();
  return instance;
}

/** 測試用：刪掉資料庫並重新建立 */
export async function resetDbForTest(): Promise<void> {
  if (instance) {
    instance.close();
    await instance.delete();
  }
  instance = new AppDB();
}
