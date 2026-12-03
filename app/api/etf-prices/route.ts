// 轉送證交所公開的 ETF 收盤價（瀏覽器不能直接抓證交所的資料）。
// 只抓「全部 ETF」的價格，不接收任何使用者資料；持有幾股、市值都在手機上計算。
import { cacheLife } from 'next/cache';
import { parseDayAll, type EtfPrices } from '@/lib/twse';

const SOURCE = 'https://openapi.twse.com.tw/v1/exchangeReport/STOCK_DAY_ALL';

async function getPrices(): Promise<EtfPrices> {
  'use cache';
  // 收盤價一天只更新一次，快取一小時就夠了
  cacheLife('hours');
  const res = await fetch(SOURCE, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`證交所回應 ${res.status}`);
  return parseDayAll(await res.json());
}

export async function GET() {
  try {
    return Response.json(await getPrices());
  } catch (err) {
    console.error('抓 ETF 收盤價失敗', err);
    return Response.json({ error: '暫時抓不到證交所的收盤價，請稍後再試' }, { status: 502 });
  }
}
