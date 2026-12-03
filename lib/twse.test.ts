// 台股收盤價解析的測試
import { describe, expect, it } from 'vitest';
import { addTpex, addTwse, emptyPrices, isStockCode, rocToIso } from './twse';

describe('台股收盤價', () => {
  it('民國日期轉西元', () => {
    expect(rocToIso('1151202')).toBe('2026-12-02');
    expect(rocToIso('991231')).toBe('2010-12-31');
    expect(rocToIso('abc')).toBeNull();
  });

  it('股票、ETF 代號判斷（不收權證）', () => {
    for (const c of ['2330', '0050', '006208', '00878', '00632R', '00679B', '2881A']) expect(isStockCode(c)).toBe(true);
    for (const c of ['030123', '12', '23301', 'ABCD']) expect(isStockCode(c)).toBe(false);
  });

  it('上市＋上櫃合在一起，沒成交的不收', () => {
    const out = emptyPrices();
    addTwse(
      [
        { Date: '1151202', Code: '0050', Name: '元大台灣50', ClosingPrice: '97.30' },
        { Date: '1151202', Code: '2330', Name: '台積電', ClosingPrice: '1,450.00' },
        { Date: '1151202', Code: '00900', Name: '沒成交', ClosingPrice: '' },
      ],
      out,
    );
    addTpex(
      [
        { Date: '1151202', SecuritiesCompanyCode: '6488', CompanyName: '環球晶', Close: '565.00' },
        { Date: '1151202', SecuritiesCompanyCode: '030123', CompanyName: '某權證', Close: '1.00' },
      ],
      out,
    );
    expect(out.date).toBe('2026-12-02');
    expect(Object.keys(out.prices).sort()).toEqual(['0050', '2330', '6488']);
    expect(out.prices['2330']).toEqual({ name: '台積電', close: 1450 });
    expect(() => addTwse('x', out)).toThrow();
  });
});
