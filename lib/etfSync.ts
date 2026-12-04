'use client';
// 抓股價並更新股票市值。開啟 app、切回 app 時自動跑（最多 5 分鐘一次），「我的股票」頁也可以手動更新。
// - 全部股票的收盤價：不送出任何資料（買股票時估算金額、查名稱用）
// - 持股的即時股價：只送出持有的股票代號（不含股數、金額）
import { getDb } from './db';
import { todayString } from './format';
import { cachePrices, getCachedPrices, syncEtfMarketValue, type EtfSyncResult } from './repo';
import { emptyPrices, type LiveQuote, type StockPrices } from './twse';

const THROTTLE_MS = 5 * 60 * 1000;

/** 從自己的伺服器抓全部股票的收盤價（不會送出任何持股資料）；保留之前抓到的即時股價 */
export async function fetchStockPrices(): Promise<StockPrices> {
  const res = await fetch('/api/stock-prices', { cache: 'no-store' });
  const body = await res.json().catch(() => null);
  if (!res.ok || !body?.prices) throw new Error(body?.error ?? '抓不到收盤價，請檢查網路');
  const old = await getCachedPrices();
  const next: StockPrices = { ...(body as StockPrices), ...(old?.live ? { live: old.live } : {}) };
  await cachePrices(next);
  return next;
}

/** 抓持股的即時股價（只送代號） */
export async function fetchLiveQuotes(codes: string[]): Promise<Record<string, LiveQuote>> {
  const res = await fetch(`/api/stock-quotes?codes=${encodeURIComponent(codes.join(','))}`, { cache: 'no-store' });
  const body = await res.json().catch(() => null);
  if (!res.ok || !body?.quotes) throw new Error(body?.error ?? '抓不到即時股價，請檢查網路');
  return body.quotes as Record<string, LiveQuote>;
}

/** 立刻抓價格並更新市值：收盤價和即時股價一起抓，其中一個失敗就用另一個 */
export async function refreshEtf(): Promise<EtfSyncResult> {
  const codes = (await getDb().holdings.toArray()).map((h) => h.code);
  const [closes, live] = await Promise.allSettled([fetchStockPrices(), codes.length ? fetchLiveQuotes(codes) : Promise.resolve({} as Record<string, LiveQuote>)]);
  if (closes.status === 'rejected' && live.status === 'rejected') throw closes.reason;
  const base = closes.status === 'fulfilled' ? closes.value : ((await getCachedPrices()) ?? emptyPrices());
  let prices = base;
  if (live.status === 'fulfilled' && Object.keys(live.value).length) {
    const at = Object.values(live.value).reduce((m, q) => (q.at > m ? q.at : m), '');
    prices = { ...base, live: { at, quotes: live.value } };
    await cachePrices(prices);
  }
  return syncEtfMarketValue(prices, todayString());
}

/** 開啟或切回 app 時：有持股、而且超過 5 分鐘沒更新，才去抓 */
export async function autoRefreshEtf(): Promise<void> {
  const db = getDb();
  if ((await db.holdings.count()) === 0) return;
  const last = (await db.meta.get('etfSyncedAt'))?.value;
  if (last && Date.now() - Date.parse(last) < THROTTLE_MS) return;
  await refreshEtf();
}
