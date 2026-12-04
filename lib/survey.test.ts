// 問卷產生計畫的測試
import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from './plan';
import { DEFAULT_ANSWERS, buildSurveyPlan, previewTarget, surveyPhases, surveyQuestions, type SurveyAnswers } from './survey';

const dec2026 = { year: 2026, month: 12 };
const ans = (p: Partial<SurveyAnswers>): SurveyAnswers => ({ ...DEFAULT_ANSWERS, ...p });
const ids = (a: SurveyAnswers) => surveyPhases(a).map((p) => p.id);
const allText = (a: SurveyAnswers) => surveyPhases(a).flatMap((p) => p.tasks.map((t) => t.text)).join('｜');

describe('要問哪些題目', () => {
  it('大學生：問研究所與兵役，不問上班多久', () => {
    expect(surveyQuestions(ans({ status: 'college' }))).toEqual(['age', 'status', 'master', 'military', 'salary', 'housePrice', 'buyYears', 'area', 'savings']);
  });
  it('已經上班：問上班多久，不問研究所與兵役', () => {
    expect(surveyQuestions(ans({ status: 'working' }))).toEqual(['age', 'status', 'workYears', 'salary', 'housePrice', 'buyYears', 'area', 'savings']);
  });
  it('服役中：不問兵役；重新填問卷可以不問存款', () => {
    const q = surveyQuestions(ans({ status: 'serving' }), { savings: false });
    expect(q).not.toContain('military');
    expect(q).not.toContain('savings');
  });
});

describe('產生計畫', () => {
  it('大四、要當兵（和預設計畫一樣）：2027/6 畢業、7 月當兵、2028/7 上班，上班時約 19 萬', () => {
    const plan = buildSurveyPlan(ans({ age: 22, status: 'college', military: true, cash: 50000 }), dec2026);
    expect(plan.events.map((e) => `${e.name} ${e.month}`)).toEqual(['畢業 2027-06', '當兵 2027-07']);
    expect(plan.settings.startMonth).toBe('2028-07');
    // 5 萬 ＋ 服役 12 個月 × 1 萬 ＋ 其他 7 個月 × 3 千 = 191,000 → 19 萬
    expect(plan.settings.startBalance).toBe(190000);
    expect(plan.settings.monthlySave).toBe(35000);
    expect(plan.settings.goalMonth).toBeUndefined();
  });

  it('大一、讀研究所、不用當兵：2030 畢業、2032 碩士畢業、7 月上班', () => {
    const plan = buildSurveyPlan(ans({ age: 18, status: 'college', master: true }), dec2026);
    expect(plan.events.map((e) => e.month)).toEqual(['2030-06', '2030-09', '2032-06']);
    expect(plan.settings.startMonth).toBe('2032-07');
  });

  it('7 月以後算下一學年', () => {
    const plan = buildSurveyPlan(ans({ age: 23, status: 'grad' }), { year: 2026, month: 8 });
    expect(plan.events).toEqual([{ id: 'master-grad', name: '碩士畢業', month: '2027-06' }]);
    expect(plan.settings.startMonth).toBe('2027-07');
  });

  it('已經上班：從這個月開始，上班時的存款就是目前存款；月薪決定每月存款', () => {
    const plan = buildSurveyPlan(ans({ status: 'working', salary: 42000, cash: 300000, stock: 123456, buyYears: 5, housePrice: 1500 }), dec2026);
    expect(plan.events).toEqual([]);
    expect(plan.settings).toMatchObject({ startMonth: '2026-12', startBalance: 423456, salary: 42000, monthlySave: 29500, housePrice: 1500, goalMonth: '2031-12' });
  });

  it('服役中：6 個月後上班；已畢業不用當兵：下個月上班', () => {
    expect(buildSurveyPlan(ans({ status: 'serving' }), dec2026).settings.startMonth).toBe('2027-06');
    expect(buildSurveyPlan(ans({ status: 'graduated' }), dec2026).settings.startMonth).toBe('2027-01');
  });

  it('預覽可以算出達標月份', () => {
    const plan = buildSurveyPlan(ans({ age: 22, status: 'college', military: true, cash: 50000 }), dec2026);
    expect(previewTarget(DEFAULT_SETTINGS, plan).target).toEqual({ year: 2034, month: 8 });
  });

  it('已經上班：預覽和首頁一樣，從目前存款往後推算', () => {
    const a = ans({ status: 'working', salary: 65000, housePrice: 1500, cash: 800000, stock: 300000 });
    const plan = buildSurveyPlan(a, dec2026);
    expect(previewTarget(DEFAULT_SETTINGS, plan, { total: 1_100_000, today: dec2026 }).target).toEqual({ year: 2031, month: 11 });
  });
});

describe('產生待辦清單', () => {
  it('大學生要當兵：從畢業前一路到看屋', () => {
    expect(ids(ans({ status: 'college', military: true }))).toEqual(['grad', 'army', 'y1', 'y23', 'y45', 'pre', 'check']);
    expect(ids(ans({ status: 'college' }))).not.toContain('army');
  });

  it('上班 5 年以上：只有「現在開始」、買房前、看屋檢查', () => {
    const phases = surveyPhases(ans({ status: 'working', workYears: 'gt5' }));
    expect(phases.map((p) => p.id)).toEqual(['now', 'pre', 'check']);
    expect(phases[0].tasks.map((t) => t.id)).toContain('y45-1');
  });

  it('3 年內就要買：提早看屋，不放「接下來 3–5 年」', () => {
    const p = ids(ans({ status: 'working', workYears: 'lt1', buyYears: 3 }));
    expect(p).toEqual(['now', 'y23', 'pre', 'check']);
  });

  it('年齡：未滿 18 歲不辦信用卡；30 歲以上提醒貸款年限', () => {
    expect(allText(ans({ age: 17 }))).not.toContain('信用卡');
    expect(allText(ans({ age: 31, status: 'working' }))).toContain('不超過 75');
    expect(allText(ans({ age: 25 }))).not.toContain('不超過 75');
  });

  it('填了區域就換進待辦文字；項目 id 不重複', () => {
    const a = ans({ area: '新北市板橋區', status: 'college', military: true, master: true });
    expect(allText(a)).toContain('每季看一次新北市板橋區的實價登錄');
    expect(allText(a)).toContain('查清楚新北市板橋區有沒有淹過水');
    for (const s of ['college', 'grad', 'graduated', 'serving', 'working'] as const) {
      const all = surveyPhases(ans({ status: s, military: true, master: true, workYears: 'gt5' })).flatMap((p) => p.tasks.map((t) => t.id));
      expect(new Set(all).size).toBe(all.length);
    }
  });
});
