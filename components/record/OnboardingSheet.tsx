'use client';
// 第一次開啟：問目前有多少存款（現金＋ETF），存成「校正存款」與「ETF 市值調整」
import { useState } from 'react';
import Sheet from '@/components/ui/Sheet';
import { useFx } from '@/components/fx/FxProvider';
import { fmt, parseAmount, todayString } from '@/lib/format';
import { useOnboarded } from '@/lib/hooks';
import { completeOnboarding } from '@/lib/repo';
import styles from './RecordSheet.module.scss';

export default function OnboardingSheet() {
  const fx = useFx();
  const onboarded = useOnboarded();
  const [hidden, setHidden] = useState(false); // 這次先關掉，下次開啟再問
  const [cash, setCash] = useState('');
  const [etf, setEtf] = useState('');
  const [saving, setSaving] = useState(false);

  const open = onboarded === false && !hidden;

  const finish = async (withAmounts: boolean) => {
    if (saving) return;
    setSaving(true);
    try {
      await completeOnboarding(withAmounts ? parseAmount(cash) : 0, withAmounts ? parseAmount(etf) : 0, todayString());
      if (withAmounts && (parseAmount(cash) || parseAmount(etf))) {
        fx.toast('設定好了，開始存錢吧！');
        fx.confetti(60);
      }
    } finally {
      setSaving(false);
    }
  };

  const money = (value: string, set: (v: string) => void) => ({
    inputMode: 'numeric' as const,
    autoComplete: 'off',
    placeholder: '0',
    value,
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
      const v = parseAmount(e.target.value);
      set(v ? fmt(v) : e.target.value.replace(/[^\d]/g, ''));
    },
  });

  return (
    <Sheet open={open} onClose={() => setHidden(true)} title="歡迎！先設定目前存款">
      <form
        className={styles.form}
        onSubmit={(e) => {
          e.preventDefault();
          finish(true);
        }}
      >
        <p className={styles.hint}>
          填你現在實際有多少錢，進度會從這裡開始算。之後隨時可以在「＋ 記一筆 → 校正存款」更新。
        </p>

        <div className={styles.field}>
          <label htmlFor="ob-cash" className={styles.label}>目前的現金存款</label>
          <div className={styles.amountBox}>
            <span>NT$</span>
            <input id="ob-cash" {...money(cash, setCash)} />
          </div>
        </div>

        <div className={styles.field}>
          <label htmlFor="ob-etf" className={styles.label}>目前的 ETF 市值（沒有就留空）</label>
          <div className={styles.amountBox}>
            <span>NT$</span>
            <input id="ob-etf" {...money(etf, setEtf)} />
          </div>
        </div>

        <button type="submit" className={styles.save} disabled={saving}>
          開始使用
        </button>
        <button type="button" className={styles.ghost} onClick={() => finish(false)} disabled={saving}>
          先跳過，之後再設定
        </button>
      </form>
    </Sheet>
  );
}
