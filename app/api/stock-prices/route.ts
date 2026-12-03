// 轉送證交所（上市）與櫃買中心（上櫃）公開的收盤價（瀏覽器不能直接抓這兩個網站的資料）。
// 只抓「全部股票、ETF」的價格，不接收任何使用者資料；持有幾股、市值都在手機上計算。
import { cacheLife } from 'next/cache';
import { addTpex, addTwse, emptyPrices, type StockPrices } from '@/lib/twse';

const TWSE = 'https://openapi.twse.com.tw/v1/exchangeReport/STOCK_DAY_ALL';
const TPEX = 'https://www.tpex.org.tw/openapi/v1/tpex_mainboard_daily_close_quotes';

async function getJson(url: string): Promise<unknown> {
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`${url} 回應 ${res.status}`);
  return res.json();
}

async function getPrices(): Promise<StockPrices> {
  'use cache';
  // 收盤價一天只更新一次，快取一小時就夠了
  cacheLife('hours');
  const [twse, tpex] = await Promise.allSettled([getJson(TWSE), getJson(TPEX)]);
  if (twse.status === 'rejected' && tpex.status === 'rejected') throw twse.reason;
  const out = emptyPrices();
  // 其中一邊失敗時，另一邊的價格照樣用（查不到價格的股票這次就不會調帳）
  if (twse.status === 'fulfilled') addTwse(twse.value, out);
  if (tpex.status === 'fulfilled') addTpex(tpex.value, out);
  return out;
}

export async function GET() {
  try {
    return Response.json(await getPrices());
  } catch (err) {
    console.error('抓股票收盤價失敗', err);
    return Response.json({ error: '暫時抓不到收盤價，請稍後再試' }, { status: 502 });
  }
}
