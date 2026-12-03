// 原型用的計算邏輯（對應 CLAUDE.md 第 5 節），之後會移植到 lib/plan.ts
(function (root) {
  const DEFAULTS = {
    startMonth: '2028-07', startBalance: 190000, salary: 50000, raisePct: 3, raiseMonth: 7,
    monthlySave: 35000, bonusMonths: 1.5, bonusSavePct: 70, bonusMonth: 2,
    housePrice: 1100, downPct: 20, feesPct: 4, renovation: 40, emergency: 26,
  };

  const round500 = (x) => Math.round(x / 500) * 500;

  // 'YYYY-MM' 往後加 k 個月，回傳 { y, m }
  function addMonths(ym, k) {
    const [y, m] = ym.split('-').map(Number);
    const t = y * 12 + (m - 1) + k;
    return { y: Math.floor(t / 12), m: (t % 12) + 1 };
  }

  // 日曆月份轉成第幾個月（startMonth 為第 1 個月）
  function monthIndex(p, y, m) {
    const [sy, sm] = p.startMonth.split('-').map(Number);
    return (y * 12 + m) - (sy * 12 + sm) + 1;
  }

  function need(p) {
    return p.housePrice * 10000 * (p.downPct + p.feesPct) / 100 + p.renovation * 10000 + p.emergency * 10000;
  }

  // 每月目標表；extra = true 時不在達標時停止，一直算到 240 個月
  function schedule(p, extra) {
    const goal = need(p);
    const rows = [];
    let raises = 0, cum = p.startBalance, N = null;
    for (let i = 1; i <= 240; i++) {
      const { y, m } = addMonths(p.startMonth, i - 1);
      if (i > 1 && m === p.raiseMonth) raises++;
      const factor = Math.pow(1 + p.raisePct / 100, raises);
      const salary = p.salary * factor;
      const save = round500(p.monthlySave * factor);
      const bonus = (m === p.bonusMonth && i > 1)
        ? round500(salary * p.bonusMonths * p.bonusSavePct / 100 * Math.min(1, (i - 1) / 12)) : 0;
      cum += save + bonus;
      rows.push({ i, y, m, salary, save, bonus, cum });
      if (N === null && cum >= goal) { N = i; if (!extra) break; }
    }
    return { rows, N, need: goal };
  }

  // 預估達標月份（第 5.4 節）：從今天所在月份開始，以實際總額為起點
  function forecast(p, actualTotal, y, m) {
    const { rows, N, need: goal } = schedule(p);
    if (actualTotal >= goal) return { y, m };
    const cur = monthIndex(p, y, m);
    let total = actualTotal;
    for (let k = 1; k <= 240; k++) {
      const i = cur + k;
      const r = rows[Math.min(Math.max(i, 1), rows.length) - 1];
      // 超過 N 之後沿用最後一個月的存款金額（不含年終）
      const add = i <= rows.length ? r.save + r.bonus : rows[rows.length - 1].save;
      total += add;
      if (total >= goal) {
        const d = addMonths(p.startMonth, i - 1);
        return d;
      }
    }
    return null;
  }

  // 建議 ETF 比例（第 5.5 節）
  function etfPct(N, i) {
    const cashFrom = N - 12;
    const drawFrom = Math.min(49, Math.max(1, N - 24));
    if (i >= cashFrom) return 0;
    if (i >= drawFrom) return 30 * (cashFrom - i) / (cashFrom - drawFrom);
    return 55;
  }

  function mortgage(priceWan, ratio, ratePct, years, graceYears) {
    const loan = priceWan * 10000 * ratio / 100;
    const r = ratePct / 100 / 12;
    const n = (years - graceYears) * 12;
    const monthly = r > 0 ? loan * r / (1 - Math.pow(1 + r, -n)) : loan / n;
    return { loan, monthly, grace: loan * r };
  }

  root.Plan = { DEFAULTS, round500, addMonths, monthIndex, need, schedule, forecast, etfPct, mortgage };
  if (typeof module !== 'undefined') module.exports = root.Plan;
})(typeof window !== 'undefined' ? window : globalThis);
