// 證交所資料解析的測試
import { describe, expect, it } from 'vitest';
import { isEtfCode, parseDayAll, rocToIso } from './twse';

describe('證交所收盤價', () => {
  it('民國日期轉西元', () => {
    expect(rocToIso('1151202')).toBe('2026-12-02');
    expect(rocToIso('991231')).toBe('2010-12-31');
    expect(rocToIso('abc')).toBeNull();
  });

  it('只留 ETF、有收盤價的資料', () => {
    const rows = [
      { Date: '1151202', Code: '0050', Name: '元大台灣50', ClosingPrice: '97.30' },
      { Date: '1151202', Code: '00632R', Name: '元大台灣50反1', ClosingPrice: '3.10' },
      { Date: '1151202', Code: '2330', Name: '台積電', ClosingPrice: '1,450.00' },
      { Date: '1151202', Code: '00900', Name: '沒成交', ClosingPrice: '' },
    ];
    const r = parseDayAll(rows);
    expect(r.date).toBe('2026-12-02');
    expect(Object.keys(r.prices).sort()).toEqual(['0050', '00632R']);
    expect(r.prices['0050']).toEqual({ name: '元大台灣50', close: 97.3 });
  });

  it('ETF 代號判斷', () => {
    expect(isEtfCode('006208')).toBe(true);
    expect(isEtfCode('2330')).toBe(false);
    expect(parseDayAll.bind(null, 'x')).toThrow();
  });
});
