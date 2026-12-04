'use client';
// 首頁：問卷做完後，請使用者先記下目前的存款（現金、股票市值）。填完或按「目前沒有存款」就不再顯示
import { useState } from 'react';
import { useFx } from '@/components/fx/FxProvider';
import form from '@/components/record/RecordSheet.module.scss';
import { fmt, parseAmount, todayString } from '@/lib/format';
import { useSavingsPending } from '@/lib/hooks';
import { ValidationError, dismissSavingsPrompt, saveStartingSavings } from '@/lib/repo';
import styles from './SavingsPrompt.module.scss';

export default function SavingsPrompt() {
  const fx = useFx();
  const pending = useSavingsPending();
  const [cash, setCash] = useState('');
  const [stock, setStock] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  if (!pending) return null;

  const money = (value: string, set: (v: string) => void, id: string) => ({
    id,
    inputMode: 'numeric' as const,
    autoComplete: 'off',
    placeholder: '0',
    value,
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
      const v = parseAmount(e.target.value);
      set(v ? fmt(v) : e.target.value.replace(/[^\d]/g, ''));
      setError('');
    },
  });

  const save = async () => {
    if (saving) return;
    const c = parseAmount(cash);
    const s = parseAmount(stock);
    if (!c && !s) return setError('請輸入金額；沒有存款就按「目前沒有存款」');
    setSaving(true);
    try {
      await saveStartingSavings(c, s, todayString());
      fx.toast('記下來了，進度從這裡開始算！');
      fx.confetti(50);
    } catch (e) {
      setError(e instanceof ValidationError ? e.message : '儲存失敗，請再試一次');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className={styles.card} aria-label="記下目前存款">
      <h2>先記下目前的存款</h2>
      <p className={styles.lead}>進度和「上班時的存款目標」會從這裡開始算。只存在這支手機裡，之後可以用「＋ 記一筆 → 校正存款」更新。</p>
      <form
        className={styles.form}
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <div className={form.field}>
          <label htmlFor="sp-cash" className={form.label}>現金存款</label>
          <div className={form.amountBox}>
            <span>NT$</span>
            <input {...money(cash, setCash, 'sp-cash')} />
          </div>
        </div>
        <div className={form.field}>
          <label htmlFor="sp-stock" className={form.label}>股票市值（沒有就留空）</label>
          <div className={form.amountBox}>
            <span>NT$</span>
            <input {...money(stock, setStock, 'sp-stock')} />
          </div>
        </div>
        {error && <p className={form.error} role="alert">{error}</p>}
        <button type="submit" className={form.save} disabled={saving}>
          儲存
        </button>
        <button type="button" className={form.ghost} onClick={() => dismissSavingsPrompt()} disabled={saving}>
          目前沒有存款
        </button>
      </form>
    </section>
  );
}
