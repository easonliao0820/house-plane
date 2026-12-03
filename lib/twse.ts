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
