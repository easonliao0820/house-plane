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
} from './repo';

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

  it('同一天只保留一筆自動調整，隔天再記一筆', async () => {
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

    // 隔天：新的一筆
    await syncEtfMarketValue(prices(98, '2026-12-03'), '2026-12-04');
    expect((await getDb().transactions.toArray()).filter((t) => t.auto)).toHaveLength(2);
    expect(await etfBalance()).toBe(98_000);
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
