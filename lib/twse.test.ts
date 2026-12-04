// 台股收盤價解析的測試
import { describe, expect, it } from 'vitest';
import { addTpex, addTwse, emptyPrices, isStockCode, rocToIso , parseMisQuotes, parseCodes, misQuery, effectivePrices, priceTimeText } from './twse';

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

describe('即時股價', () => {
  const sample = {
    msgArray: [
      { c: '2330', n: '台積電', z: '2260.0000', b: '2260.0000_2255.0000_', y: '2315.0000', d: '20261204', t: '13:30:00' },
      // 這幾秒沒成交：用最佳買價
      { c: '0050', n: '元大台灣50', z: '-', b: '210.5000_210.4500_', y: '209.0000', d: '20261204', t: '10:01:05' },
      // 什麼都沒有：用昨收
      { c: '6488', n: '環球晶', z: '-', b: '-', y: '577.0000', d: '20261204', t: '09:00:00' },
      { c: '030123', n: '權證', z: '1.2', d: '20261204', t: '09:00:00' },
    ],
  };

  it('解析成交價，沒成交時用買價、昨收；權證不收', () => {
    const q = parseMisQuotes(sample);
    expect(q['2330']).toEqual({ name: '台積電', price: 2260, at: '2026-12-04 13:30:00' });
    expect(q['0050'].price).toBe(210.5);
    expect(q['6488'].price).toBe(577);
    expect(q['030123']).toBeUndefined();
    expect(() => parseMisQuotes({})).toThrow();
  });

  it('網址參數：只收合法代號、不重複，上市上櫃都查', () => {
    expect(parseCodes('2330, 0050,2330,abc,,00878')).toEqual(['2330', '0050', '00878']);
    expect(parseCodes(null)).toEqual([]);
    expect(misQuery(['2330'])).toBe('tse_2330.tw|otc_2330.tw');
  });

  it('即時股價比收盤價新時優先用；顯示時間', () => {
    const p = {
      date: '2026-12-03',
      prices: { '2330': { name: '台積電', close: 2315 }, '0050': { name: '元大台灣50', close: 209 } },
      live: { at: '2026-12-04 13:30:00', quotes: { '2330': { name: '台積電', price: 2260, at: '2026-12-04 13:30:00' } } },
    };
    expect(effectivePrices(p)['2330'].close).toBe(2260);
    expect(effectivePrices(p)['0050'].close).toBe(209);
    expect(priceTimeText(p)).toBe('12/4 13:30 股價');
    // 收盤價已經更新到比即時股價新：用收盤價
    const newer = { ...p, date: '2026-12-05' };
    expect(effectivePrices(newer)['2330'].close).toBe(2315);
    expect(priceTimeText(newer)).toBe('12/5 收盤價');
    expect(priceTimeText({ date: '2026-12-03', prices: {} })).toBe('12/3 收盤價');
  });
});
