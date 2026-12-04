// 驗收數字（CLAUDE.md 第 6 節）＋實際進度計算的測試
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SETTINGS as S,
  buildSchedule,
  calcBalances,
  calcMortgage,
  calcNeed,
  calcWishBudget,
  crossedMilestones,
  groupByMonth,
  groupWishes,
  planTargetMonth,
  validateSettings,
  lifeTimeline,
  needBreakdown,
  goalGap,
  holdingsValue,
  etfAutoAdjustAmount,
  homeSummary,
  reachedMilestones,
  forecastTargetMonth,
  leadOrLag,
  monthIndexOf,
  mortgageSalaryRatio,
  savedInMonth,
  suggestedEtfPct,
  daysBetween,
  mortgageLevel,
  needsBackup,
  pricePerPing,
  sortHouses,
  type Transaction,
} from './plan';
import { currentPhaseId, moveItem } from './tasks';

const schedule = buildSchedule(S);
const row = (i: number) => schedule.rows[i - 1];

describe('第 6 節驗收數字（預設值）', () => {
  it('need = 3,300,000', () => {
    expect(calcNeed(S)).toBe(3_300_000);
  });

  it('第 1 個月（2028/07）：save 35,000，cum 225,000', () => {
    expect(row(1)).toMatchObject({ year: 2028, month: 7, save: 35_000, cum: 225_000 });
  });

  it('第 8 個月（2029/02）：bonus 30,500，cum 500,500', () => {
    expect(row(8)).toMatchObject({ year: 2029, month: 2, bonus: 30_500, cum: 500_500 });
  });

  it('第 12 個月（2029/06）：cum 640,500', () => {
    expect(row(12)).toMatchObject({ year: 2029, month: 6, cum: 640_500 });
  });

  it('第 13 個月（2029/07）：save 36,000', () => {
    expect(row(13)).toMatchObject({ year: 2029, month: 7, save: 36_000 });
  });

  it('第 24 個月：cum 1,126,500', () => {
    expect(row(24).cum).toBe(1_126_500);
  });

  it('第 48 個月：cum 2,139,500', () => {
    expect(row(48).cum).toBe(2_139_500);
  });

  it('第 68 個月（2034/02）：bonus 61,000', () => {
    expect(row(68)).toMatchObject({ year: 2034, month: 2, bonus: 61_000 });
  });

  it('達標月份 N = 74（2034/08），cum 3,303,500', () => {
    expect(schedule.targetIndex).toBe(74);
    expect(schedule.rows).toHaveLength(74);
    expect(row(74)).toMatchObject({ year: 2034, month: 8, cum: 3_303_500 });
  });

  it('建議 ETF 比例：第 48 個月 55%，第 62 個月 0%', () => {
    expect(suggestedEtfPct(74, 48)).toBe(55);
    expect(suggestedEtfPct(74, 62)).toBe(0);
  });

  it('房貸：1,100 萬、80%、2.3%、40 年、無寬限期 → 每月約 28,058 元', () => {
    const m = calcMortgage({ priceWan: 1100, loanPct: 80, ratePct: 2.3, years: 40, graceYears: 0 });
    expect(Math.round(m.monthly)).toBe(28_058);
    expect(m.downPayment).toBe(2_200_000);
  });
});

describe('ETF 比例線性下降區間', () => {
  it('drawFrom = 49 時 30%，中間線性下降', () => {
    expect(suggestedEtfPct(74, 49)).toBe(30);
    expect(suggestedEtfPct(74, 55)).toBeCloseTo(30 * (62 - 55) / 13);
  });
});

describe('寬限期房貸', () => {
  it('寬限期只付利息，總利息含寬限期', () => {
    const m = calcMortgage({ priceWan: 1000, loanPct: 80, ratePct: 2.4, years: 30, graceYears: 2 });
    expect(m.graceMonthly).toBeCloseTo(8_000_000 * 0.002);
    expect(m.totalInterest).toBeCloseTo(m.monthly * 336 + m.graceMonthly * 24 - 8_000_000);
  });

  it('利率 0 時平均攤還', () => {
    expect(calcMortgage({ priceWan: 1200, loanPct: 100, ratePct: 0, years: 10, graceYears: 0 }).monthly).toBe(100_000);
  });

  it('房貸佔薪比例用達標月份的薪水', () => {
    const ratio = mortgageSalaryRatio(28_058, schedule)!;
    expect(ratio).toBeCloseTo(28_058 / row(74).salary);
  });
});

describe('第 5.4 節：實際進度', () => {
  const txs: Transaction[] = [
    { date: '2030-03-05', type: 'deposit', account: 'cash', amount: 16_000 },
    { date: '2030-03-05', type: 'deposit', account: 'etf', amount: 20_000 },
    { date: '2030-03-10', type: 'withdraw', account: 'cash', amount: 3_000 },
    { date: '2030-03-31', type: 'etf_adjust', account: 'etf', amount: -5_000 },
    { date: '2030-02-05', type: 'deposit', account: 'cash', amount: 36_000 },
  ];

  it('現金、ETF 分開加總；起始存款不算進實際總額', () => {
    expect(calcBalances(txs)).toEqual({ cash: 49_000, etf: 15_000, total: 64_000 });
  });

  it('校正存款算進現金，但不算本月已存', () => {
    const withFix: Transaction[] = [...txs, { date: '2030-03-20', type: 'balance_adjust', account: 'cash', amount: 190_000 }];
    expect(calcBalances(withFix).cash).toBe(239_000);
    expect(savedInMonth(withFix, { year: 2030, month: 3 })).toBe(33_000);
  });

  it('本月已存不含 ETF 市值調整', () => {
    expect(savedInMonth(txs, { year: 2030, month: 3 })).toBe(33_000);
  });

  it('第幾個月：2028/07 = 1、2026/12 = −18', () => {
    expect(monthIndexOf(S, { year: 2028, month: 7 })).toBe(1);
    expect(monthIndexOf(S, { year: 2026, month: 12 })).toBe(-18);
  });

  it('照計畫存的人，領先落後為 0，預估月份 = N', () => {
    const today = { year: 2030, month: 3 }; // 第 21 個月
    const total = row(21).cum;
    expect(leadOrLag(S, schedule, total, today)).toBe(0);
    expect(forecastTargetMonth(S, schedule, total, today)).toEqual({ year: 2034, month: 8 });
  });

  it('還沒上班時，目標累計是起始存款', () => {
    expect(leadOrLag(S, schedule, 190_000, { year: 2026, month: 12 })).toBe(0);
  });

  it('還沒上班時，前面的月份不加存款，預估月份仍是 N', () => {
    expect(forecastTargetMonth(S, schedule, 190_000, { year: 2026, month: 12 })).toEqual({ year: 2034, month: 8 });
  });

  it('已經超過 need 就是這個月', () => {
    expect(forecastTargetMonth(S, schedule, 3_400_000, { year: 2033, month: 1 })).toEqual({ year: 2033, month: 1 });
  });

  it('超過 N 之後沿用最後一個月的存款', () => {
    // 在第 74 個月只有 3,000,000，之後每月加 row(74).save
    const r = forecastTargetMonth(S, schedule, 3_000_000, { year: 2034, month: 8 })!;
    const months = Math.ceil(300_000 / row(74).save);
    expect(monthIndexOf(S, r)).toBe(74 + months);
  });

  it('240 個月內達不到回傳 null', () => {
    const tiny = { ...S, monthlySave: 100, bonusMonths: 0 };
    const sc = buildSchedule(tiny);
    expect(sc.targetIndex).toBeNull();
    expect(forecastTargetMonth(tiny, sc, 0, { year: 2028, month: 7 })).toBeNull();
  });
});

describe('第 5.7 節：願望清單預算', () => {
  it('只算未買到的項目，沒填價格當 0', () => {
    const r = calcWishBudget(S, [
      { price: 35_000, bought: false },
      { price: null, bought: false },
      { price: 9_000, bought: true },
      { price: 400_000, bought: false },
    ]);
    expect(r).toEqual({ total: 435_000, budget: 400_000, ratio: 435_000 / 400_000, boughtCount: 1 });
  });
});

describe('目前所在的待辦階段', () => {
  it('依計畫月份決定', () => {
    expect(currentPhaseId(-18, 74)).toBe('grad');
    expect(currentPhaseId(5, 74)).toBe('y1');
    expect(currentPhaseId(21, 74)).toBe('y23');
    expect(currentPhaseId(50, 74)).toBe('y45');
    expect(currentPhaseId(63, 74)).toBe('pre');
    // 清單排序：往上／往下，超出範圍不動
    expect(moveItem(['a', 'b', 'c'], 1, -1)).toEqual(['b', 'a', 'c']);
    expect(moveItem(['a', 'b', 'c'], 2, 1)).toEqual(['a', 'b', 'c']);
    expect(moveItem(['a', 'b', 'c'], -1, 1)).toEqual(['a', 'b', 'c']);
  });
});

describe('首頁摘要', () => {
  const txs: Transaction[] = [
    { date: '2030-03-05', type: 'deposit', account: 'etf', amount: 20_000 },
    { date: '2030-03-06', type: 'deposit', account: 'cash', amount: 6_000 },
  ];

  it('上班中：本月目標、還差多少、領先落後', () => {
    const h = homeSummary(S, txs, { year: 2030, month: 3 });
    expect(h).toMatchObject({ index: 21, started: true, monthsUntilStart: 0, monthSaved: 26_000, monthGoal: 36_000, monthBonus: 0, monthRemaining: 10_000 });
    expect(h.balances.total).toBe(26_000);
    expect(h.lead).toBe(26_000 - row(21).cum);
    expect(h.etfRatio).toBeCloseTo(20_000 / 26_000);
    expect(h.suggestedEtf).toBe(55);
  });

  it('年終月份有年終目標', () => {
    const h = homeSummary(S, [], { year: 2030, month: 2 });
    expect(h.monthBonus).toBe(row(20).bonus);
    expect(h.monthGoal).toBe(row(20).save + row(20).bonus);
  });

  it('還沒上班：倒數月數、沒有領先落後', () => {
    const now: Transaction[] = [{ date: '2026-12-02', type: 'balance_adjust', account: 'cash', amount: 190_000 }];
    const h = homeSummary(S, now, { year: 2026, month: 12 });
    expect(h).toMatchObject({ started: false, monthsUntilStart: 19, monthGoal: 0, lead: null });
    expect(h.ratio).toBeCloseTo(190_000 / 3_300_000);
    expect(h.forecast).toEqual({ year: 2034, month: 8 });
  });
});

describe('里程碑', () => {
  it('跨過的里程碑', () => {
    expect(crossedMilestones(0.09, 0.3)).toEqual([0.1, 0.25]);
    expect(crossedMilestones(0.3, 0.2)).toEqual([]);
    expect(crossedMilestones(0.99, 1)).toEqual([1]);
    expect(reachedMilestones(0.5)).toEqual([0.1, 0.25, 0.5]);
  });
});

describe('紀錄依月份分組', () => {
  const txs: Transaction[] = [
    { date: '2029-02-05', type: 'deposit', account: 'cash', amount: 35_000 },
    { date: '2029-02-20', type: 'deposit', account: 'cash', amount: 30_500 },
    { date: '2029-03-05', type: 'deposit', account: 'etf', amount: 20_000 },
    { date: '2029-03-31', type: 'etf_adjust', account: 'etf', amount: -1_000 },
    { date: '2026-12-02', type: 'balance_adjust', account: 'cash', amount: 190_000 },
  ];

  it('新的月份在前，月內新的在前，算出已存與目標', () => {
    const g = groupByMonth(S, txs);
    expect(g.map((x) => x.key)).toEqual(['2029-03', '2029-02', '2026-12']);
    expect(g[0]).toMatchObject({ index: 9, saved: 20_000, goal: 35_000 });
    expect(g[0].items.map((t) => t.date)).toEqual(['2029-03-31', '2029-03-05']);
    expect(g[1]).toMatchObject({ index: 8, saved: 65_500, goal: 65_500 });
    expect(g[2]).toMatchObject({ saved: 0, goal: null });
  });

  it('篩選後只顯示部分紀錄，但已存仍用全部紀錄計算', () => {
    const g = groupByMonth(S, txs, txs.filter((t) => t.type === 'etf_adjust'));
    expect(g).toHaveLength(1);
    expect(g[0]).toMatchObject({ key: '2029-03', saved: 20_000 });
  });
});

describe('計畫設定', () => {
  it('預設值沒有錯誤，達標月份 2034/08', () => {
    expect(validateSettings(S)).toEqual({});
    expect(planTargetMonth(S)).toEqual({ year: 2034, month: 8 });
  });

  it('改房價會改變達標月份', () => {
    const later = planTargetMonth({ ...S, housePrice: 1300 })!;
    expect(later.year * 12 + later.month).toBeGreaterThan(2034 * 12 + 8);
  });

  it('檢查不合理的值', () => {
    const e = validateSettings({ ...S, startMonth: '2028-13', raiseMonth: 0, downPct: 120, salary: 1.5, monthlySave: NaN });
    expect(Object.keys(e).sort()).toEqual(['downPct', 'monthlySave', 'raiseMonth', 'salary', 'startMonth']);
    expect(e.downPct).toContain('0 到 100');
  });
});

describe('願望清單分組', () => {
  const rooms = ['living', 'bedroom', 'kitchen'] as const;
  const items = [
    { name: 'A', room: 'living', priority: 'want', price: 35_000, bought: false, createdAt: '2026-12-01' },
    { name: 'B', room: 'living', priority: 'must', price: 8_000, bought: true, createdAt: '2026-11-01' },
    { name: 'C', room: 'living', priority: 'dream', price: null, bought: false, createdAt: '2026-12-02' },
    { name: 'D', room: 'kitchen', priority: 'must', price: 32_000, bought: false, createdAt: '2026-12-03' },
  ];

  it('依房間順序分組，空房間不列，已買到排最後，小計不含已買到', () => {
    const g = groupWishes(items, rooms);
    expect(g.map((x) => x.room)).toEqual(['living', 'kitchen']);
    expect(g[0].items.map((w) => w.name)).toEqual(['A', 'C', 'B']);
    expect(g[0].subtotal).toBe(35_000);
  });

  it('依優先度篩選', () => {
    const g = groupWishes(items, rooms, 'must');
    expect(g.map((x) => [x.room, x.items.length])).toEqual([['living', 1], ['kitchen', 1]]);
  });
});

describe('看屋筆記排序與單價', () => {
  const h = (priceWan: number | null, ping: number | null, score: number | null, createdAt: string) => ({ priceWan, ping, score, createdAt });
  const a = h(1080, 30, 4, '2030-01-01');
  const b = h(1200, 40, 5, '2030-02-01');
  const c = h(null, null, null, '2030-03-01');
  const d = h(900, 25, 4, '2030-04-01');

  it('每坪單價：沒填就是 null', () => {
    expect(pricePerPing(a)).toBe(36);
    expect(pricePerPing(c)).toBeNull();
    expect(pricePerPing(h(1000, 0, null, ''))).toBeNull();
  });

  it('四種排序，缺資料排最後', () => {
    expect(sortHouses([a, b, c, d], 'latest')).toEqual([d, c, b, a]);
    expect(sortHouses([a, b, c, d], 'score')).toEqual([b, d, a, c]);
    expect(sortHouses([a, b, c, d], 'unitPrice')).toEqual([b, d, a, c]);
    expect(sortHouses([a, b, c, d], 'price')).toEqual([d, a, b, c]);
  });
});

describe('房貸壓力等級', () => {
  it('三分之一以內合理，超過一半壓力很大', () => {
    expect(mortgageLevel(0.3)).toBe('ok');
    expect(mortgageLevel(0.45)).toBe('tight');
    expect(mortgageLevel(0.51)).toBe('heavy');
  });
});

describe('備份提醒', () => {
  const now = '2030-03-31T12:00:00Z';
  it('沒資料不提醒', () => {
    expect(needsBackup(null, null, false, now)).toBe(false);
  });
  it('超過 30 天才提醒；從沒備份過就從開始使用那天算', () => {
    expect(needsBackup('2030-03-05T00:00:00Z', null, true, now)).toBe(false);
    expect(needsBackup('2030-02-01T00:00:00Z', null, true, now)).toBe(true);
    expect(needsBackup(null, '2030-03-20T00:00:00Z', true, now)).toBe(false);
    expect(needsBackup(null, '2030-01-20T00:00:00Z', true, now)).toBe(true);
  });
  it('天數', () => {
    expect(daysBetween('2030-03-01T00:00:00Z', now)).toBe(30);
  });
});

describe('上班前的人生時程', () => {
  const events = [
    { id: 'military', name: '當兵', month: '2027-07' },
    { id: 'internship', name: '實習', month: '2027-02' },
    { id: 'late', name: '太晚', month: '2029-01' },
  ];

  it('依日期排序、算位置，晚於上班的不顯示，最後是上班', () => {
    const t = lifeTimeline('2028-07', '2026-12-01', '2026-12-01', events);
    expect(t.markers.map((m) => m.name)).toEqual(['實習', '當兵', '上班']);
    expect(t.progress).toBe(0);
    const work = t.markers.at(-1)!;
    expect(work).toMatchObject({ pos: 1, row: 0, align: 'end', isWork: true, passed: false });
    // 2026-12-01 → 2028-07-01 共 578 天；2027-02-01 是第 62 天
    expect(t.markers[0].pos).toBeCloseTo(62 / 578);
  });

  it('今天走到一半；已開始的事件標記 passed', () => {
    const t = lifeTimeline('2028-07', '2026-12-01', '2027-09-15', events);
    expect(t.progress).toBeCloseTo((dayDiff('2026-12-01', '2027-09-15')) / 578);
    expect(t.markers.map((m) => m.passed)).toEqual([true, true, false]);
    expect(t.markers.map((m) => m.monthsLeft)).toEqual([0, 0, 10]);
    expect(t.next).toMatchObject({ name: '上班', monthsLeft: 10 });
  });

  it('倒數用最近一個還沒開始的事件', () => {
    const t = lifeTimeline('2028-07', '2026-12-01', '2027-03-10', events);
    expect(t.next).toMatchObject({ name: '當兵', monthsLeft: 4 });
  });

  it('早於起點的事件放在最左邊；太近的標籤換一排', () => {
    const t = lifeTimeline('2028-07', '2027-03-01', '2027-03-01', [
      { id: 'a', name: '實習', month: '2027-02' },
      { id: 'b', name: '畢業', month: '2027-08' },
      { id: 'c', name: '當兵', month: '2027-09' },
    ]);
    expect(t.markers[0]).toMatchObject({ pos: 0, align: 'start', row: 0 });
    // 畢業和當兵只差一個月，當兵要換到第 2 排
    expect(t.markers[1].row).toBe(0);
    expect(t.markers[2].row).toBe(1);
    expect(t.rows).toBe(2);
  });

  it('上班節點可以改名稱，空白時用預設', () => {
    expect(lifeTimeline('2028-07', '2026-12-01', '2026-12-01', [], '開始工作').next.name).toBe('開始工作');
    expect(lifeTimeline('2028-07', '2026-12-01', '2026-12-01', [], '  ').next.name).toBe('上班');
  });

  it('起點已經晚於上班時，進度條是滿的', () => {
    const t = lifeTimeline('2028-07', '2028-08-01', '2028-08-01', []);
    expect(t.progress).toBe(1);
    expect(t.markers).toHaveLength(1);
  });
});

function dayDiff(a: string, b: string) {
  return (Date.parse(b) - Date.parse(a)) / 86_400_000;
}

describe('需要的現金明細、想要的買房月份', () => {
  it('明細加總等於需要的現金', () => {
    const rows = needBreakdown(S);
    expect(rows.map((r) => r.amount)).toEqual([2_200_000, 440_000, 400_000, 260_000]);
    expect(rows.reduce((a, r) => a + r.amount, 0)).toBe(calcNeed(S));
  });

  it('照計畫比想要的月份晚／早幾個月', () => {
    const plan = { year: 2034, month: 8 };
    expect(goalGap(plan, '2033-08')).toBe(12);
    expect(goalGap(plan, '2034-10')).toBe(-2);
    expect(goalGap(plan, '2034-08')).toBe(0);
    expect(goalGap(plan, '')).toBeNull();
    expect(goalGap(null, '2034-08')).toBeNull();
  });
});

describe('我的 ETF', () => {
  const prices = { '0050': { close: 97.3 }, '00878': { close: 29.54 } };

  it('股數 × 收盤價，四捨五入到元', () => {
    const r = holdingsValue([{ code: '0050', shares: 1000 }, { code: '00878', shares: 333 }], prices);
    expect(r.rows.map((x) => x.value)).toEqual([97_300, 9_837]);
    expect(r.value).toBe(107_137);
    expect(r.missing).toEqual([]);
  });

  it('查不到價格時不算總市值', () => {
    const r = holdingsValue([{ code: '0050', shares: 10 }, { code: '00999', shares: 5 }], prices);
    expect(r.value).toBeNull();
    expect(r.missing).toEqual(['00999']);
  });

  it('每天只保留一筆自動調整', () => {
    // 帳上 100,000，市值 103,000 → 記 +3,000
    expect(etfAutoAdjustAmount(100_000, 0, 103_000)).toBe(3_000);
    // 同一天再更新：帳上已含今天的 +3,000，市值變 102,000 → 那一筆改成 +2,000
    expect(etfAutoAdjustAmount(103_000, 3_000, 102_000)).toBe(2_000);
    expect(etfAutoAdjustAmount(100_000, 0, 100_000)).toBe(0);
  });
});
