// 台股收盤價的解析（伺服器端的 /api/stock-prices 使用）
// 資料來源（公開資料，不需要金鑰）：
// - 上市：臺灣證券交易所 https://openapi.twse.com.tw/v1/exchangeReport/STOCK_DAY_ALL
// - 上櫃：證券櫃檯買賣中心 https://www.tpex.org.tw/openapi/v1/tpex_mainboard_daily_close_quotes

export interface StockQuote {
  name: string;
  /** 收盤價（元） */
  close: number;
}

export interface StockPrices {
  /** 收盤價日期 'YYYY-MM-DD'（上市、上櫃取比較新的那天） */
  date: string;
  /** 代號 → 收盤價 */
  prices: Record<string, StockQuote>;
  /** 持股的即時股價（比收盤價新時優先使用） */
  live?: { at: string; quotes: Record<string, LiveQuote> };
}

/** 民國日期 '1151202' → '2026-12-02' */
export function rocToIso(roc: string): string | null {
  const m = /^(\d{2,3})(\d{2})(\d{2})$/.exec(roc.trim());
  if (!m) return null;
  return `${Number(m[1]) + 1911}-${m[2]}-${m[3]}`;
}

/**
 * 股票或 ETF 的代號：一般股票 4 碼（2330）、特別股 4 碼加英文（2881A）、
 * ETF 00 開頭（0050、006208、00878、00632R、00679B）。權證等其他商品不收。
 */
export const isStockCode = (code: string) => /^(\d{4}[A-Z]?|00\d{2,4}[A-Z]?)$/.test(code);

type Fields = { code: string; name: string; close: string; date: string };

function collect(rows: unknown, pick: (r: Record<string, unknown>) => Fields, out: StockPrices): void {
  if (!Array.isArray(rows)) throw new Error('收盤價資料格式不對');
  for (const r of rows) {
    if (typeof r !== 'object' || r === null) continue;
    const f = pick(r as Record<string, unknown>);
    const code = f.code.trim();
    if (!isStockCode(code)) continue;
    const close = Number(f.close.replace(/,/g, ''));
    if (!Number.isFinite(close) || close <= 0) continue; // 當天沒成交
    out.prices[code] = { name: f.name.trim() || code, close };
    const date = rocToIso(f.date) ?? '';
    if (date > out.date) out.date = date;
  }
}

const str = (v: unknown) => (typeof v === 'string' ? v : '');

/** 證交所（上市） */
export function addTwse(rows: unknown, out: StockPrices): void {
  collect(rows, (r) => ({ code: str(r.Code), name: str(r.Name), close: str(r.ClosingPrice), date: str(r.Date) }), out);
}

/** 櫃買中心（上櫃） */
export function addTpex(rows: unknown, out: StockPrices): void {
  collect(rows, (r) => ({ code: str(r.SecuritiesCompanyCode), name: str(r.CompanyName), close: str(r.Close), date: str(r.Date) }), out);
}

export const emptyPrices = (): StockPrices => ({ date: '', prices: {} });

/* ========== 即時股價（盤中成交價；收盤後就是收盤價） ========== */
// 來源：臺灣證券交易所「基本市況報導」https://mis.twse.com.tw（上市、上櫃都有，約 5 秒更新）
// 要用代號查，所以會送出持有的股票代號（不含股數、金額）。

export const MIS_URL = 'https://mis.twse.com.tw/stock/api/getStockInfo.jsp';
/** 一次最多查幾檔 */
export const MAX_QUOTE_CODES = 30;

export interface LiveQuote {
  name: string;
  /** 最新成交價（元）；這幾秒沒成交時用最佳買價，再沒有就用昨收 */
  price: number;
  /** 資料時間 'YYYY-MM-DD HH:MM:SS' */
  at: string;
}

/** 查詢參數：上市、上櫃都查（不知道是哪一個市場），例如 tse_2330.tw|otc_2330.tw */
export function misQuery(codes: string[]): string {
  return codes.flatMap((c) => [`tse_${c}.tw`, `otc_${c}.tw`]).join('|');
}

/** 整理網址參數 '2330,0050' → 合法、不重複的代號（最多 MAX_QUOTE_CODES 檔） */
export function parseCodes(raw: string | null): string[] {
  const codes = (raw ?? '').toUpperCase().split(',').map((c) => c.trim()).filter(isStockCode);
  return [...new Set(codes)].slice(0, MAX_QUOTE_CODES);
}

const num = (v: unknown): number | null => {
  const n = Number(String(v ?? '').split('_')[0]);
  return Number.isFinite(n) && n > 0 ? n : null;
};

/** 解析 getStockInfo.jsp 的回應 → 代號 → 即時價格 */
export function parseMisQuotes(body: unknown): Record<string, LiveQuote> {
  const out: Record<string, LiveQuote> = {};
  const rows = (body as { msgArray?: unknown })?.msgArray;
  if (!Array.isArray(rows)) throw new Error('即時股價資料格式不對');
  for (const r of rows) {
    if (typeof r !== 'object' || r === null) continue;
    const row = r as Record<string, unknown>;
    const code = str(row.c).trim();
    if (!isStockCode(code)) continue;
    // z = 最新成交價（沒成交是 '-'）、b = 最佳五檔買價 '2260.0000_2255.0000_'、y = 昨收
    const price = num(row.z) ?? num(row.b) ?? num(row.y);
    if (price === null) continue;
    const d = str(row.d);
    const at = /^\d{8}$/.test(d) ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)} ${str(row.t) || str(row['%'])}`.trim() : '';
    out[code] = { name: str(row.n).trim() || code, price, at };
  }
  return out;
}

/** 實際要用的價格：收盤價，再用比較新的即時股價蓋過去 */
export function effectivePrices(p: StockPrices | null | undefined): Record<string, StockQuote> {
  if (!p) return {};
  const out = { ...p.prices };
  for (const [code, q] of Object.entries(p.live?.quotes ?? {})) {
    // 即時股價是昨天以前的（例如收盤價已經更新到今天），就不用
    if (q.at.slice(0, 10) >= p.date) out[code] = { name: q.name, close: q.price };
  }
  return out;
}

/** 價格的時間說明：「12/4 13:30 即時」或「12/3 收盤」 */
export function priceTimeText(p: StockPrices | null | undefined): string {
  if (!p) return '';
  const live = p.live && p.live.at.slice(0, 10) >= p.date ? p.live.at : null;
  const [date, time] = (live ?? p.date).split(' ');
  const [, m, d] = date.split('-').map(Number);
  if (!m) return '';
  return live ? `${m}/${d} ${time?.slice(0, 5) ?? ''} 股價` : `${m}/${d} 收盤價`;
}
