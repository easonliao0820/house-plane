// 本機資料層測試（用 fake-indexeddb 模擬瀏覽器的 IndexedDB）
import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { beforeEach, describe, expect, it } from 'vitest';
import { AppDB, getDb, resetDbForTest } from './db';
import { DEFAULT_SETTINGS } from './plan';
import {
  ValidationError,
  addCashCorrection,
  completeOnboarding,
  isOnboarded,
  addEtfMarketValue,
  addHouse,
  addTransaction,
  addWish,
  deleteTransaction,
  ensureSettings,
  exportAll,
  exportTransactionsCsv,
  getLastBackupAt,
  importAll,
  parseBackup,
  resetSettings,
  setTaskDone,
  setWishBought,
  updateSettings,
  updateTransaction,
  addLifeEvent,
  updateLifeEvent,
  deleteLifeEvent,
  getTimelineStart,
  setHolding,
  deleteHolding,
  syncEtfMarketValue,
  buyEtf,
  addTaskPhase,
  renameTaskPhase,
  deleteTaskPhase,
  moveTaskPhase,
  addTask,
  updateTask,
  deleteTask,
  moveTask,
  getTaskPhases,
} from './repo';
import { TASK_PHASES } from './tasks';

beforeEach(async () => {
  await resetDbForTest();
});

describe('計畫設定', () => {
  it('第一次開啟時用預設值建立', async () => {
    const s = await ensureSettings();
    expect(s).toMatchObject({ id: 'main', ...DEFAULT_SETTINGS });
    expect(await getDb().settings.count()).toBe(1);
  });

  it('修改後保留其他欄位，恢復預設可以還原', async () => {
    await updateSettings({ housePrice: 1300 });
    expect((await ensureSettings()).housePrice).toBe(1300);
    expect((await ensureSettings()).salary).toBe(DEFAULT_SETTINGS.salary);
    await resetSettings();
    expect((await ensureSettings()).housePrice).toBe(1100);
  });
});

describe('紀錄', () => {
  it('新增、修改、刪除', async () => {
    const t = await addTransaction({ date: '2030-03-05', type: 'deposit', account: 'cash', amount: 36000, note: ' 薪水 ' });
    expect(t.note).toBe('薪水');
    await updateTransaction(t.id, { amount: 30000 });
    expect((await getDb().transactions.get(t.id))?.amount).toBe(30000);
    await deleteTransaction(t.id);
    expect(await getDb().transactions.count()).toBe(0);
  });

  it('金額必須是正整數', async () => {
    await expect(addTransaction({ date: '2030-03-05', type: 'deposit', account: 'cash', amount: 0 })).rejects.toThrow(ValidationError);
    await expect(addTransaction({ date: '2030-03-05', type: 'withdraw', account: 'cash', amount: 10.5 })).rejects.toThrow(ValidationError);
    await expect(addTransaction({ date: '2030/03/05', type: 'deposit', account: 'cash', amount: 1 })).rejects.toThrow(ValidationError);
  });

  it('ETF 市值調整：自動算差額', async () => {
    await addTransaction({ date: '2030-03-05', type: 'deposit', account: 'etf', amount: 20000 });
    const up = await addEtfMarketValue(23000, '2030-03-31');
    expect(up?.amount).toBe(3000);
    const down = await addEtfMarketValue(21000, '2030-04-30');
    expect(down?.amount).toBe(-2000);
    expect(await addEtfMarketValue(21000, '2030-05-31')).toBeNull();
  });
});

describe('待辦與願望清單', () => {
  it('勾選與取消待辦', async () => {
    await setTaskDone('y1-1', true);
    expect(await getDb().taskDone.get('y1-1')).toBeTruthy();
    await setTaskDone('y1-1', false);
    expect(await getDb().taskDone.count()).toBe(0);
  });

  it('願望清單：名稱必填，已買到會記時間', async () => {
    await expect(addWish({ name: '  ', room: 'living', priority: 'want' })).rejects.toThrow('請輸入名稱');
    const w = await addWish({ name: '沙發', room: 'living', priority: 'want', price: 35000 });
    expect(w).toMatchObject({ bought: false, boughtAt: null, url: '', note: '' });
    await setWishBought(w.id, true);
    const after = await getDb().wishlistItems.get(w.id);
    expect(after?.bought).toBe(true);
    expect(after?.boughtAt).toBeTruthy();
  });
});

describe('匯出／匯入', () => {
  async function seed() {
    await updateSettings({ housePrice: 1200 });
    await addTransaction({ date: '2030-03-05', type: 'deposit', account: 'cash', amount: 36000, note: '薪水, 三月' });
    await addTransaction({ date: '2030-03-10', type: 'withdraw', account: 'cash', amount: 1000 });
    await setTaskDone('y1-1', true);
    await addWish({ name: '冰箱', room: 'kitchen', priority: 'must', price: 32000 });
    await addHouse({ name: '汐止某社區', area: '汐止', visitDate: null, priceWan: 1080, ping: 30, age: 12, floor: '8F', score: 4, pros: '', cons: '' });
  }

  it('匯出再匯入，資料完全一樣', async () => {
    await seed();
    const file = await exportAll();
    expect(await getLastBackupAt()).toBe(file.exportedAt);

    await resetDbForTest();
    const parsed = parseBackup(JSON.stringify(file));
    expect(parsed.summary).toMatchObject({ transactions: 2, wishlistItems: 1, houses: 1, taskDone: 1 });
    await importAll(parsed.file);

    const again = await exportAll();
    expect(again.data).toEqual(file.data);
  });

  it('匯入會取代原本的資料', async () => {
    await seed();
    const file = await exportAll();
    await addTransaction({ date: '2030-04-05', type: 'deposit', account: 'cash', amount: 5000 });
    await importAll(parseBackup(JSON.stringify(file)).file);
    expect(await getDb().transactions.count()).toBe(2);
  });

  it('格式不對的檔案會被擋下，不動到資料', async () => {
    await seed();
    expect(() => parseBackup('not json')).toThrow('這不是有效的 JSON 檔');
    expect(() => parseBackup('{"app":"other"}')).toThrow('這不是首購存錢的備份檔');
    expect(() => parseBackup(JSON.stringify({ app: 'first-home-savings', version: 99, data: {} }))).toThrow('版本');
    const bad = { app: 'first-home-savings', version: 1, data: { transactions: [{ id: 'x', date: '2030-01-01', type: 'deposit', account: 'cash', amount: 'abc' }] } };
    expect(() => parseBackup(JSON.stringify(bad))).toThrow('第 1 筆');
    expect(await getDb().transactions.count()).toBe(2);
  });

  it('CSV：提領為負數、含逗號的備註加引號', async () => {
    await seed();
    const csv = await exportTransactionsCsv();
    expect(csv.startsWith('﻿日期,類型,帳戶,金額,備註')).toBe(true);
    expect(csv).toContain('2030-03-05,存入,現金,36000,"薪水, 三月"');
    expect(csv).toContain('2030-03-10,提領,現金,-1000,');
  });
});

describe('校正存款與第一次開啟', () => {
  it('校正存款：輸入實際現金，自動記差額', async () => {
    const first = await addCashCorrection(190_000, '2026-12-02');
    expect(first).toMatchObject({ type: 'balance_adjust', account: 'cash', amount: 190_000 });
    await addTransaction({ date: '2026-12-10', type: 'deposit', account: 'cash', amount: 5_000 });
    const fix = await addCashCorrection(193_000, '2026-12-31');
    expect(fix?.amount).toBe(-2_000);
    expect(await addCashCorrection(193_000, '2027-01-01')).toBeNull();
  });

  it('完成引導：記下現金與 ETF，之後不再顯示', async () => {
    expect(await isOnboarded()).toBe(false);
    await completeOnboarding(150_000, 40_000, '2026-12-02');
    expect(await isOnboarded()).toBe(true);
    const rows = await getDb().transactions.toArray();
    expect(rows.map((r) => [r.type, r.amount]).sort()).toEqual([['balance_adjust', 150_000], ['etf_adjust', 40_000]]);
  });

  it('跳過引導（都填 0）不會新增紀錄', async () => {
    await completeOnboarding(0, 0, '2026-12-02');
    expect(await isOnboarded()).toBe(true);
    expect(await getDb().transactions.count()).toBe(0);
  });

  it('匯入備份後視為已完成引導', async () => {
    await addTransaction({ date: '2030-03-05', type: 'deposit', account: 'cash', amount: 1 });
    const file = await exportAll();
    await resetDbForTest();
    await importAll(parseBackup(JSON.stringify(file)).file);
    expect(await isOnboarded()).toBe(true);
  });
});

describe('資料庫從第 1 版升級', () => {
  async function makeV1(name: string, withTx: boolean) {
    const old = new Dexie(name);
    old.version(1).stores({ settings: 'id', transactions: 'id, date, type', taskDone: 'taskId', houses: 'id, createdAt', wishlistItems: 'id, room, priority, createdAt', meta: 'key' });
    await old.open();
    await old.table('settings').put({ id: 'main', ...DEFAULT_SETTINGS, updatedAt: '2026-12-01T00:00:00Z' });
    if (withTx) await old.table('transactions').put({ id: 'a', date: '2026-12-05', type: 'deposit', account: 'cash', amount: 3_000, note: '', createdAt: '2026-12-05T00:00:00Z' });
    old.close();
  }

  it('有舊紀錄：補一筆起始存款，總額不變', async () => {
    await makeV1('upgrade-test-1', true);
    const db = new AppDB('upgrade-test-1');
    // 補的那筆和舊紀錄同一天，排序順序不固定，所以用類型找
    const rows = await db.transactions.toArray();
    expect(rows).toHaveLength(2);
    expect(rows.find((r) => r.type === 'balance_adjust')).toMatchObject({ type: 'balance_adjust', account: 'cash', amount: 190_000, date: '2026-12-05' });
    expect(await db.meta.get('onboarded')).toBeTruthy();
    // 第 3 版：補上預設的人生事件
    expect((await db.lifeEvents.toArray()).map((e) => e.name).sort()).toEqual(['實習', '當兵'].sort());
    await db.delete();
  });

  it('沒有舊紀錄：不補，之後走引導', async () => {
    await makeV1('upgrade-test-2', false);
    const db = new AppDB('upgrade-test-2');
    expect(await db.transactions.count()).toBe(0);
    expect(await db.meta.get('onboarded')).toBeUndefined();
    await db.delete();
  });
});

describe('人生事件', () => {
  it('全新資料庫有預設的實習、當兵', async () => {
    const rows = await getDb().lifeEvents.orderBy('month').toArray();
    expect(rows.map((r) => [r.name, r.month])).toEqual([
      ['實習', '2027-02'],
      ['當兵', '2027-07'],
    ]);
  });

  it('新增、修改、刪除，名稱和月份要檢查', async () => {
    const e = await addLifeEvent({ name: ' 碩士 ', month: '2027-09' });
    expect(e.name).toBe('碩士');
    await updateLifeEvent(e.id, { month: '2027-08' });
    expect((await getDb().lifeEvents.get(e.id))?.month).toBe('2027-08');
    await expect(addLifeEvent({ name: '', month: '2027-09' })).rejects.toThrow(ValidationError);
    await expect(addLifeEvent({ name: '碩士', month: '2027-13' })).rejects.toThrow(ValidationError);
    await deleteLifeEvent(e.id);
    expect(await getDb().lifeEvents.count()).toBe(2);
  });

  it('匯出包含人生事件；匯入舊備份（沒有人生事件）改用預設值', async () => {
    await addLifeEvent({ name: '碩士', month: '2027-09' });
    const file = await exportAll();
    expect(file.data.lifeEvents).toHaveLength(3);

    await importAll(parseBackup(JSON.stringify(file)).file);
    expect(await getDb().lifeEvents.count()).toBe(3);

    const oldData = { ...file.data };
    delete oldData.lifeEvents;
    await importAll(parseBackup(JSON.stringify({ ...file, data: oldData })).file);
    expect(await getDb().lifeEvents.count()).toBe(2);
  });

  it('進度條起點：完成引導那天，或更早的紀錄日期', async () => {
    expect(await getTimelineStart()).toBeNull();
    await getDb().meta.put({ key: 'onboarded', value: '2026-12-03T08:00:00.000Z' });
    expect(await getTimelineStart()).toBe('2026-12-03');
    await addTransaction({ date: '2026-11-20', type: 'deposit', account: 'cash', amount: 1000 });
    expect(await getTimelineStart()).toBe('2026-11-20');
  });
});

describe('我的 ETF：每天自動更新市值', () => {
  const prices = (close: number, date = '2026-12-02') => ({ date, prices: { '0050': { name: '元大台灣50', close } } });
  const etfBalance = async () => (await getDb().transactions.toArray()).reduce((a, t) => a + (t.account === 'etf' ? (t.type === 'withdraw' ? -t.amount : t.amount) : 0), 0);

  it('股數、代號要檢查', async () => {
    await expect(setHolding('030123', 10)).rejects.toThrow(ValidationError);
    await expect(setHolding('0050', 0)).rejects.toThrow(ValidationError);
    const h = await setHolding(' 0050 ', 1000);
    expect(h.code).toBe('0050');
  });

  it('沒有持股時不動帳', async () => {
    expect(await syncEtfMarketValue(prices(100), '2026-12-03')).toEqual({ status: 'no-holdings' });
    expect(await getDb().transactions.count()).toBe(0);
  });

  it('自動調整不洗版：最新一筆是自動調整就改它，同一天只保留一筆', async () => {
    await addTransaction({ date: '2026-12-01', type: 'deposit', account: 'etf', amount: 95_000 });
    await setHolding('0050', 1000);

    expect(await syncEtfMarketValue(prices(97.3), '2026-12-03')).toMatchObject({ status: 'ok', value: 97_300, amount: 2_300 });
    expect(await etfBalance()).toBe(97_300);
    expect((await getDb().holdings.get('0050'))?.name).toBe('元大台灣50');

    // 同一天價格又變：改同一筆
    await syncEtfMarketValue(prices(96), '2026-12-03');
    const autos = (await getDb().transactions.toArray()).filter((t) => t.auto);
    expect(autos).toHaveLength(1);
    expect(autos[0].amount).toBe(1_000);
    expect(await etfBalance()).toBe(96_000);

    // 隔天：最新一筆就是自動調整 → 改那一筆（日期改成今天），不新增
    await syncEtfMarketValue(prices(98, '2026-12-03'), '2026-12-04');
    let autos2 = (await getDb().transactions.toArray()).filter((t) => t.auto);
    expect(autos2).toHaveLength(1);
    expect(autos2[0]).toMatchObject({ date: '2026-12-04', amount: 3_000 });
    expect(await etfBalance()).toBe(98_000);

    // 中間記了別的：新增一筆
    await addTransaction({ date: '2026-12-05', type: 'deposit', account: 'cash', amount: 5_000 });
    await syncEtfMarketValue(prices(99, '2026-12-05'), '2026-12-06');
    autos2 = (await getDb().transactions.toArray()).filter((t) => t.auto);
    expect(autos2).toHaveLength(2);
    expect(autos2.find((t) => t.date === '2026-12-06')?.amount).toBe(1_000);
    expect(await etfBalance()).toBe(99_000);

    // 同一天先自動調整、後來又記了別的：還是改今天那一筆（同一天只保留一筆）
    await addTransaction({ date: '2026-12-06', type: 'deposit', account: 'cash', amount: 1_000 });
    await syncEtfMarketValue(prices(100, '2026-12-05'), '2026-12-06');
    autos2 = (await getDb().transactions.toArray()).filter((t) => t.auto);
    expect(autos2).toHaveLength(2);
    expect(await etfBalance()).toBe(100_000);
  });

  it('查不到價格時不動帳；持股會跟著匯出匯入', async () => {
    await setHolding('00999', 10);
    expect(await syncEtfMarketValue(prices(100), '2026-12-03')).toEqual({ status: 'missing', codes: ['00999'] });
    expect(await getDb().transactions.count()).toBe(0);

    const file = await exportAll();
    expect(file.data.holdings).toHaveLength(1);
    await deleteHolding('00999');
    await importAll(parseBackup(JSON.stringify(file)).file);
    expect(await getDb().holdings.count()).toBe(1);
  });
});

describe('記一筆：買 ETF', () => {
  it('記一筆存入 ETF，股數加到持股；刪掉這筆會扣回股數', async () => {
    await setHolding('0050', 100);
    const t = await buyEtf({ code: '0050', shares: 50, amount: 4_900, date: '2026-12-03', note: '定期定額' });
    expect(t).toMatchObject({ type: 'deposit', account: 'etf', amount: 4_900, etfCode: '0050', etfShares: 50, note: '買 0050 50 股・定期定額' });
    expect((await getDb().holdings.get('0050'))?.shares).toBe(150);

    // 編輯不能改掉類型
    await updateTransaction(t.id, { type: 'withdraw', account: 'cash', amount: 5_000 });
    expect(await getDb().transactions.get(t.id)).toMatchObject({ type: 'deposit', account: 'etf', amount: 5_000 });

    await deleteTransaction(t.id);
    expect((await getDb().holdings.get('0050'))?.shares).toBe(100);
  });

  it('第一次買新的一檔：建立持股；刪掉後持股也移除', async () => {
    const t = await buyEtf({ code: '00878', shares: 10, amount: 300, date: '2026-12-03', name: '國泰永續高股息' });
    expect(await getDb().holdings.get('00878')).toMatchObject({ shares: 10, name: '國泰永續高股息' });
    await deleteTransaction(t.id);
    expect(await getDb().holdings.get('00878')).toBeUndefined();
  });

  it('代號、股數、金額要檢查，失敗時持股不變', async () => {
    await expect(buyEtf({ code: '030123', shares: 1, amount: 100, date: '2026-12-03' })).rejects.toThrow(ValidationError);
    await expect(buyEtf({ code: '0050', shares: 0, amount: 100, date: '2026-12-03' })).rejects.toThrow(ValidationError);
    await expect(buyEtf({ code: '0050', shares: 1, amount: 0, date: '2026-12-03' })).rejects.toThrow(ValidationError);
    expect(await getDb().holdings.count()).toBe(0);
  });
});

describe('待辦清單可以編輯（第 5 版）', () => {
  it('全新的資料庫放入預設清單（通用版文字）', async () => {
    const phases = await getTaskPhases();
    expect(phases.map((p) => p.id)).toEqual(TASK_PHASES.map((p) => p.id));
    const texts = phases.flatMap((p) => p.tasks.map((t) => t.text)).join('');
    expect(texts).not.toMatch(/三重|汐止/);
  });

  it('從第 4 版升級：搬入預設清單，已勾選的狀態還在', async () => {
    const name = 'upgrade-test-v4';
    const old = new Dexie(name);
    old.version(4).stores({ settings: 'id', transactions: 'id, date, type', taskDone: 'taskId', houses: 'id, createdAt', wishlistItems: 'id, room, priority, createdAt', meta: 'key', lifeEvents: 'id, month', holdings: 'code' });
    await old.open();
    await old.table('taskDone').put({ taskId: 'y1-2', doneAt: '2026-12-01T00:00:00Z' });
    old.close();
    const db = new AppDB(name);
    expect(await db.taskPhases.count()).toBe(TASK_PHASES.length);
    expect((await db.taskPhases.get('y1'))?.tasks[1].id).toBe('y1-2');
    expect(await db.taskDone.get('y1-2')).toBeTruthy();
    await db.delete();
  });

  it('階段：新增放最後、改名、檢查字數', async () => {
    const p = await addTaskPhase('  上班第 6 年 ');
    expect(p.title).toBe('上班第 6 年');
    expect((await getTaskPhases()).at(-1)?.id).toBe(p.id);
    await renameTaskPhase(p.id, '第六年');
    expect((await getDb().taskPhases.get(p.id))?.title).toBe('第六年');
    await expect(addTaskPhase(' ')).rejects.toThrow('請輸入階段名稱');
    await expect(addTaskPhase('一二三四五六七八九十一二三')).rejects.toBeInstanceOf(ValidationError);
  });

  it('階段：上下移動，第一個不能再往上', async () => {
    await moveTaskPhase('army', -1);
    expect((await getTaskPhases()).slice(0, 2).map((p) => p.id)).toEqual(['army', 'grad']);
    await moveTaskPhase('army', -1);
    expect((await getTaskPhases())[0].id).toBe('army');
    expect((await getTaskPhases()).map((p) => p.order)).toEqual(TASK_PHASES.map((_, i) => i));
  });

  it('刪除階段：裡面項目的勾選狀態一起刪掉', async () => {
    await setTaskDone('grad-1', true);
    await setTaskDone('y1-1', true);
    await deleteTaskPhase('grad');
    expect(await getDb().taskPhases.get('grad')).toBeUndefined();
    expect(await getDb().taskDone.get('grad-1')).toBeUndefined();
    expect(await getDb().taskDone.get('y1-1')).toBeTruthy();
  });

  it('項目：新增、改字、移動、刪除', async () => {
    const after = await addTask('grad', '學會記帳');
    const id = after.tasks.at(-1)!.id;
    expect(after.tasks).toHaveLength(4);
    await updateTask('grad', id, '每月看一次信用報告');
    await moveTask('grad', id, -1);
    let grad = await getDb().taskPhases.get('grad');
    expect(grad?.tasks.map((t) => t.text)[2]).toBe('每月看一次信用報告');
    await setTaskDone(id, true);
    await deleteTask('grad', id);
    grad = await getDb().taskPhases.get('grad');
    expect(grad?.tasks).toHaveLength(3);
    expect(await getDb().taskDone.get(id)).toBeUndefined();
    await expect(addTask('grad', '')).rejects.toThrow('請輸入待辦內容');
    await expect(updateTask('grad', 'nope', '文字')).rejects.toThrow('找不到這個項目');
  });

  it('匯出／匯入包含待辦清單；舊備份檔沒有時用預設清單', async () => {
    await addTask('grad', '自己加的');
    const file = await exportAll();
    expect(file.data.taskPhases?.[0].tasks).toHaveLength(4);
    await deleteTaskPhase('grad');
    await importAll(parseBackup(JSON.stringify(file)).file);
    expect((await getDb().taskPhases.get('grad'))?.tasks.at(-1)?.text).toBe('自己加的');

    const oldData = { ...file.data } as Record<string, unknown>;
    delete oldData.taskPhases;
    await addTaskPhase('多的');
    await importAll(parseBackup(JSON.stringify({ ...file, data: oldData })).file);
    expect(await getDb().taskPhases.count()).toBe(TASK_PHASES.length);
    expect((await getDb().taskPhases.get('grad'))?.tasks).toHaveLength(3);

    const bad = { ...file, data: { ...file.data, taskPhases: [{ id: 'x', title: 1 }] } };
    expect(() => parseBackup(JSON.stringify(bad))).toThrow('待辦清單');
  });
});

describe('問卷', () => {
  it('套用問卷：覆蓋設定、規劃、待辦（清掉勾選），完成引導並標記存款待填', async () => {
    const { buildSurveyPlan, DEFAULT_ANSWERS } = await import('./survey');
    const { applySurvey, getSurveyAnswers, saveStartingSavings } = await import('./repo');
    await setTaskDone('y1-1', true);
    const answers = { ...DEFAULT_ANSWERS, status: 'working' as const, salary: 60000, buyYears: 5 };
    const plan = buildSurveyPlan(answers, { year: 2026, month: 12 });
    await applySurvey(answers, plan, { firstRunDate: '2026-12-04' });
    const s = await ensureSettings();
    expect(s).toMatchObject({ startMonth: '2026-12', startBalance: 0, salary: 60000, monthlySave: 42000, goalMonth: '2031-12', raisePct: 3 });
    expect(await getDb().lifeEvents.count()).toBe(0);
    expect((await getTaskPhases())[0].id).toBe('now');
    expect(await getDb().taskDone.count()).toBe(0);
    expect(await getDb().transactions.count()).toBe(0);
    expect(await isOnboarded()).toBe(true);
    expect(await getDb().meta.get('savingsPending')).toBeTruthy();
    expect((await getSurveyAnswers())?.salary).toBe(60000);

    // 進入後填存款：記兩筆，已上班的起始存款＝目前存款，不再提醒
    await saveStartingSavings(200000, 50000, '2026-12-04');
    expect(await getDb().transactions.count()).toBe(2);
    expect((await ensureSettings()).startBalance).toBe(250000);
    expect(await getDb().meta.get('savingsPending')).toBeUndefined();

    // 重新填問卷：紀錄不變、不標記；沒選買房年限就清掉 goalMonth
    const again = { ...answers, buyYears: null };
    await applySurvey(again, buildSurveyPlan(again, { year: 2026, month: 12 }));
    expect((await ensureSettings()).goalMonth).toBeUndefined();
    expect(await getDb().transactions.count()).toBe(2);
    expect(await getDb().meta.get('savingsPending')).toBeUndefined();
  });

  it('還沒上班：填了存款會重新估算上班時的存款', async () => {
    const { buildSurveyPlan, DEFAULT_ANSWERS } = await import('./survey');
    const { applySurvey, saveStartingSavings } = await import('./repo');
    const answers = { ...DEFAULT_ANSWERS, age: 22, status: 'college' as const, military: true };
    await applySurvey(answers, buildSurveyPlan(answers, { year: 2026, month: 12 }), { firstRunDate: '2026-12-04' });
    expect((await ensureSettings()).startBalance).toBe(140000);
    await saveStartingSavings(50000, 0, '2026-12-04');
    expect((await ensureSettings()).startBalance).toBe(190000);
  });
});
