'use client';
// 抓 ETF 收盤價並更新市值。開啟 app 時自動跑（最多一小時一次），「我的 ETF」頁也可以手動更新。
import { getDb } from './db';
import { todayString } from './format';
import { cachePrices, syncEtfMarketValue, type EtfSyncResult } from './repo';
import type { StockPrices } from './twse';

const THROTTLE_MS = 60 * 60 * 1000;

/** 從自己的伺服器抓全部 ETF 的收盤價（不會送出任何持股資料） */
export async function fetchStockPrices(): Promise<StockPrices> {
  const res = await fetch('/api/stock-prices', { cache: 'no-store' });
  const body = await res.json().catch(() => null);
  if (!res.ok || !body?.prices) throw new Error(body?.error ?? '抓不到收盤價，請檢查網路');
  await cachePrices(body as StockPrices);
  return body as StockPrices;
}

/** 立刻抓價格並更新市值 */
export async function refreshEtf(): Promise<EtfSyncResult> {
  const prices = await fetchStockPrices();
  return syncEtfMarketValue(prices, todayString());
}

/** 開啟 app 時：有持股、而且超過一小時沒更新，才去抓 */
export async function autoRefreshEtf(): Promise<void> {
  const db = getDb();
  if ((await db.holdings.count()) === 0) return;
  const last = (await db.meta.get('etfSyncedAt'))?.value;
  if (last && Date.now() - Date.parse(last) < THROTTLE_MS) return;
  await refreshEtf();
}
