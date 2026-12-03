// 證交所「上市個股日成交資訊」的解析（伺服器端的 /api/etf-prices 使用）
// 資料來源：https://openapi.twse.com.tw/v1/exchangeReport/STOCK_DAY_ALL（公開資料，不需要金鑰）

export interface EtfQuote {
  name: string;
  /** 收盤價（元） */
  close: number;
}

export interface EtfPrices {
  /** 收盤價日期 'YYYY-MM-DD' */
  date: string;
  /** 代號 → 收盤價 */
  prices: Record<string, EtfQuote>;
}

/** 民國日期 '1151202' → '2026-12-02' */
export function rocToIso(roc: string): string | null {
  const m = /^(\d{2,3})(\d{2})(\d{2})$/.exec(roc.trim());
  if (!m) return null;
  return `${Number(m[1]) + 1911}-${m[2]}-${m[3]}`;
}

/** ETF 代號都是 00 開頭（例如 0050、006208、00878、00632R） */
export const isEtfCode = (code: string) => /^00[0-9A-Z]{2,4}$/.test(code);

/** 只留下 ETF、有收盤價的資料 */
export function parseDayAll(rows: unknown): EtfPrices {
  if (!Array.isArray(rows)) throw new Error('證交所資料格式不對');
  const prices: Record<string, EtfQuote> = {};
  let date = '';
  for (const r of rows) {
    if (typeof r !== 'object' || r === null) continue;
    const { Code, Name, ClosingPrice, Date } = r as Record<string, unknown>;
    if (typeof Code !== 'string' || !isEtfCode(Code)) continue;
    const close = Number(String(ClosingPrice ?? '').replace(/,/g, ''));
    if (!Number.isFinite(close) || close <= 0) continue; // 當天沒成交
    prices[Code] = { name: typeof Name === 'string' ? Name.trim() : Code, close };
    if (!date && typeof Date === 'string') date = rocToIso(Date) ?? '';
  }
  return { date, prices };
}
