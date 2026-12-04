'use client';
// React hooks：資料有變動時畫面自動更新（Dexie useLiveQuery）
// 回傳 undefined 代表還在讀取中。
import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo } from 'react';
import { getDb } from './db';
import {
  buildSchedule,
  calcBalances,
  calcNeed,
  needsBackup,
  type PlanSettings,
  type Schedule,
} from './plan';
import type { SurveyAnswers } from './survey';
import { getCachedPrices, getLastBackupAt, getTimelineStart } from './repo';
import { useToday } from './useToday';

/** 計畫設定。第一次開啟時由 <AppInit> 建立預設值，建立前回傳 undefined */
export function useSettings() {
  // useLiveQuery 裡只能讀、不能寫，所以這裡不呼叫 ensureSettings()
  return useLiveQuery(() => getDb().settings.get('main'));
}

/** 所有紀錄，新的在前 */
export function useTransactions() {
  return useLiveQuery(async () => {
    const rows = await getDb().transactions.toArray();
    // 日期新的在前；同一天的，後記的在前
    return rows.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  });
}

/** 已完成的待辦 id */
export function useTaskDone() {
  return useLiveQuery(async () => new Set((await getDb().taskDone.toArray()).map((t) => t.taskId)));
}

/** 待辦清單的階段（依順序） */
export function useTaskPhases() {
  return useLiveQuery(() => getDb().taskPhases.orderBy('order').toArray());
}

export function useWishlist() {
  return useLiveQuery(() => getDb().wishlistItems.orderBy('createdAt').toArray());
}

export function useHouses() {
  return useLiveQuery(() => getDb().houses.orderBy('createdAt').reverse().toArray());
}

/** 是否已完成第一次開啟的引導；讀取中為 undefined */
export function useOnboarded() {
  return useLiveQuery(async () => Boolean(await getDb().meta.get('onboarded')));
}

/** 問卷剛做完、目前存款還沒填（首頁顯示「先記下目前存款」） */
export function useSavingsPending() {
  return useLiveQuery(async () => Boolean(await getDb().meta.get('savingsPending')));
}

/** 上次問卷的回答；讀取中為 undefined，沒填過為 null */
export function useSurveyAnswers() {
  return useLiveQuery(async () => {
    const v = (await getDb().meta.get('survey'))?.value;
    if (!v) return null;
    try {
      return JSON.parse(v) as SurveyAnswers;
    } catch {
      return null;
    }
  });
}

/** 上班前的人生事件，依月份排序 */
export function useLifeEvents() {
  return useLiveQuery(() => getDb().lifeEvents.orderBy('month').toArray());
}

/** 倒數進度條的起點 'YYYY-MM-DD'；還沒開始使用為 null，讀取中為 undefined */
export function useTimelineStart() {
  return useLiveQuery(getTimelineStart);
}

/** 我的 ETF 持股（依代號排序）、最近一次的收盤價與更新時間 */
export function useEtf() {
  return useLiveQuery(async () => {
    const db = getDb();
    const [holdings, prices, syncedAt] = await Promise.all([
      db.holdings.orderBy('code').toArray(),
      getCachedPrices(),
      db.meta.get('etfSyncedAt'),
    ]);
    return { holdings, prices, syncedAt: syncedAt?.value ?? null };
  });
}

export function useLastBackupAt() {
  return useLiveQuery(getLastBackupAt);
}

/**
 * 備份狀態：上次備份時間、是否該提醒（超過 30 天沒備份）。讀取中為 undefined。
 * 從沒備份過時，從完成引導那天起算。
 */
export function useBackupStatus() {
  const today = useToday();
  const info = useLiveQuery(async () => {
    const db = getDb();
    const [last, onboarded, count] = await Promise.all([
      db.meta.get('lastBackupAt'),
      db.meta.get('onboarded'),
      db.transactions.count(),
    ]);
    return { lastBackupAt: last?.value ?? null, startedAt: onboarded?.value ?? null, hasData: count > 0 };
  });
  if (!info || !today) return undefined;
  const nowIso = `${today}T12:00:00`;
  return { ...info, nowIso, remind: needsBackup(info.lastBackupAt, info.startedAt, info.hasData, nowIso) };
}

export interface PlanState {
  settings: PlanSettings;
  schedule: Schedule;
  need: number;
  balances: ReturnType<typeof calcBalances>;
}

/** 設定＋紀錄算出的計畫狀態；設定改了會自動重算 */
export function usePlan(): PlanState | undefined {
  const settings = useSettings();
  const txs = useTransactions();
  return useMemo(() => {
    if (!settings || !txs) return undefined;
    return {
      settings,
      schedule: buildSchedule(settings),
      need: calcNeed(settings),
      balances: calcBalances(txs),
    };
  }, [settings, txs]);
}
