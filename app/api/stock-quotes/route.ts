// 轉送證交所「基本市況報導」的即時股價（瀏覽器不能直接抓）。
// 只收股票代號（?codes=2330,0050），不收股數、金額或任何其他使用者資料，也不記錄；市值都在手機上計算。
import { MIS_URL, misQuery, parseCodes, parseMisQuotes } from '@/lib/twse';

export async function GET(request: Request) {
  const codes = parseCodes(new URL(request.url).searchParams.get('codes'));
  if (codes.length === 0) return Response.json({ error: '請提供股票代號' }, { status: 400 });
  try {
    const url = `${MIS_URL}?ex_ch=${encodeURIComponent(misQuery(codes))}&json=1&delay=0`;
    const res = await fetch(url, { headers: { Accept: 'application/json' }, cache: 'no-store' });
    if (!res.ok) throw new Error(`即時股價回應 ${res.status}`);
    return Response.json({ quotes: parseMisQuotes(await res.json()) }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    console.error('抓即時股價失敗', err);
    return Response.json({ error: '暫時抓不到即時股價' }, { status: 502 });
  }
}
