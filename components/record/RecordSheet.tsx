'use client';
// 記一筆（CLAUDE.md 4.2）
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import Segmented from '@/components/ui/Segmented';
import Sheet from '@/components/ui/Sheet';
import { useFx } from '@/components/fx/FxProvider';
import { fmt, fmtSigned, parseAmount, todayString, ymOf } from '@/lib/format';
import { useSettings, useTransactions } from '@/lib/hooks';
import { homeSummary, type Account, type TransactionType } from '@/lib/plan';
import { ValidationError, addCashCorrection, addEtfMarketValue, addTransaction } from '@/lib/repo';
import styles from './RecordSheet.module.scss';

interface Props {
  open: boolean;
  onClose: () => void;
  /** 由外層傳入，讓 ＋ 按鈕按下時能立刻 focus（iPhone 才會跳出鍵盤） */
  inputRef: RefObject<HTMLInputElement | null>;
}

const TYPE_OPTIONS: { value: TransactionType; label: string }[] = [
  { value: 'deposit', label: '存入' },
  { value: 'withdraw', label: '提領' },
  { value: 'etf_adjust', label: 'ETF 市值' },
  { value: 'balance_adjust', label: '校正存款' },
];
const ACCOUNT_OPTIONS: { value: Account; label: string }[] = [
  { value: 'cash', label: '現金' },
  { value: 'etf', label: 'ETF' },
];

export default function RecordSheet({ open, onClose, inputRef }: Props) {
  const fx = useFx();
  const settings = useSettings();
  const txs = useTransactions();
  const [type, setType] = useState<TransactionType>('deposit');
  const [account, setAccount] = useState<Account>('cash');
  const [amountText, setAmountText] = useState('');
  const [date, setDate] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const amountBox = useRef<HTMLDivElement>(null);

  // 每次打開都重設表單
  useEffect(() => {
    if (!open) return;
    /* eslint-disable react-hooks/set-state-in-effect -- 打開面板時重設表單是刻意的 */
    setType('deposit');
    setAccount('cash');
    setAmountText('');
    setDate(todayString());
    setNote('');
    setError('');
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [open]);

  const summary = useMemo(
    // 依面板上選的日期計算（打開面板時才會設定日期，不在畫面產生時讀取時間）
    () => (settings && txs && date ? homeSummary(settings, txs, ymOf(date)) : null),
    [settings, txs, date],
  );

  const amount = parseAmount(amountText);
  const isEtf = type === 'etf_adjust';
  const isFix = type === 'balance_adjust';
  // 兩種「調整」：輸入實際金額，自動算出和帳上的差額
  const isAdjust = isEtf || isFix;
  const booked = summary ? (isEtf ? summary.balances.etf : summary.balances.cash) : 0;
  const adjustDiff = summary && isAdjust && amountText ? amount - booked : null;

  // 快速金額按鈕
  const quick: { label: string; apply: (v: number) => number }[] = [];
  if (!isAdjust && summary?.started) {
    if (summary.monthRemaining > 0) quick.push({ label: `本月目標剩下 ${fmt(summary.monthRemaining)}`, apply: () => summary.monthRemaining });
    if (summary.monthBonus > 0) quick.push({ label: `本月年終目標 ${fmt(summary.monthBonus)}`, apply: () => summary.monthBonus });
  }
  if (!isAdjust) quick.push({ label: '+1,000', apply: (v) => v + 1000 }, { label: '+5,000', apply: (v) => v + 5000 });

  const fail = (msg: string) => {
    setError(msg);
    // 左右搖一下提示（不能用 key 重新掛載，會讓輸入框失去 focus）
    amountBox.current?.animate(
      [0, -8, 8, -8, 8, 0].map((x) => ({ transform: `translateX(${x}px)` })),
      { duration: 450 },
    );
    inputRef.current?.focus();
  };

  const save = async () => {
    if (saving) return;
    if (!isAdjust && amount <= 0) return fail('請輸入金額');
    if (isAdjust && !amountText) return fail(isEtf ? '請輸入目前 ETF 市值' : '請輸入目前的現金存款');
    if (isAdjust && adjustDiff === 0) return fail(isEtf ? '市值和帳上一樣，不需要調整' : '存款和帳上一樣，不需要校正');
    const signed = isAdjust ? (adjustDiff ?? 0) : type === 'withdraw' ? -amount : amount;
    const rect = amountBox.current!.getBoundingClientRect();

    setSaving(true);
    try {
      const day = date || todayString();
      // 先開始飛行動畫，資料寫入後首頁數字會等動畫結束才開始跑
      fx.flyToRing(rect, fmtSigned(signed));
      if (isEtf) await addEtfMarketValue(amount, day, note);
      else if (isFix) await addCashCorrection(amount, day, note);
      else await addTransaction({ date: day, type, account, amount, note });
      onClose();
      fx.toast(isEtf ? 'ETF 市值已更新' : isFix ? '存款已校正' : signed >= 0 ? '存進去了！' : '已記下提領');
    } catch (e) {
      fx.cancelFly();
      fail(e instanceof ValidationError ? e.message : '儲存失敗，請再試一次');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet open={open} onClose={onClose} title="記一筆">
      <form
        className={styles.form}
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <Segmented
          label="類型"
          value={type}
          options={TYPE_OPTIONS}
          onChange={(v) => {
            setType(v);
            setError('');
            if (v === 'etf_adjust') setAccount('etf');
            if (v === 'balance_adjust') setAccount('cash');
          }}
        />

        <div className={styles.field}>
          <label htmlFor="amount" className={styles.label}>
            {isEtf ? '目前 ETF 市值' : isFix ? '目前的現金存款（實際有多少）' : '金額'}
          </label>
          <div ref={amountBox} className={styles.amountBox}>
            <span>NT$</span>
            <input
              ref={inputRef}
              id="amount"
              inputMode="numeric"
              autoComplete="off"
              enterKeyHint="done"
              placeholder="0"
              value={amountText}
              onChange={(e) => {
                const v = parseAmount(e.target.value);
                setAmountText(v ? fmt(v) : e.target.value.replace(/[^\d]/g, ''));
                setError('');
              }}
            />
          </div>
          {isAdjust && summary && (
            <p className={styles.hint}>
              帳上{isEtf ? ' ETF ' : '現金'}是 <b>{fmt(booked)}</b>
              {adjustDiff !== null && adjustDiff !== 0 && (
                <>
                  ，會記一筆 <b className={adjustDiff > 0 ? styles.pos : styles.neg}>{fmtSigned(adjustDiff)}</b> 的{isEtf ? '調整' : '校正'}
                </>
              )}
            </p>
          )}
          {error && <p className={styles.error} role="alert">{error}</p>}
        </div>

        {quick.length > 0 && (
          <div className={styles.quick}>
            {quick.map((q) => (
              <button key={q.label} type="button" onClick={() => setAmountText(fmt(q.apply(amount)))}>
                {q.label}
              </button>
            ))}
          </div>
        )}

        {!isAdjust && (
          <div className={styles.field}>
            <span className={styles.label}>帳戶</span>
            <Segmented label="帳戶" value={account} options={ACCOUNT_OPTIONS} onChange={setAccount} />
            {account === 'etf' && (
              <p className={styles.hint}>有買賣 ETF 的話，記得到「更多 → 我的 ETF」把股數改成新的總數。</p>
            )}
          </div>
        )}

        <div className={styles.row2}>
          <div className={styles.field}>
            <label htmlFor="tx-date" className={styles.label}>日期</label>
            <input id="tx-date" type="date" className={styles.input} value={date} onChange={(e) => setDate(e.target.value)} required />
          </div>
          <div className={styles.field}>
            <label htmlFor="tx-note" className={styles.label}>備註（選填）</label>
            <input id="tx-note" className={styles.input} placeholder="例如：薪水" value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
        </div>

        <button type="submit" className={styles.save} disabled={saving}>
          儲存
        </button>
      </form>
    </Sheet>
  );
}
