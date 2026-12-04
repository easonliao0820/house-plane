'use client';
// 記一筆（CLAUDE.md 4.2）
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import Segmented from '@/components/ui/Segmented';
import Sheet from '@/components/ui/Sheet';
import { useFx } from '@/components/fx/FxProvider';
import { fmt, fmtSigned, parseAmount, todayString, ymOf } from '@/lib/format';
import { fetchStockPrices } from '@/lib/etfSync';
import { useEtf, useSettings, useTransactions } from '@/lib/hooks';
import { homeSummary } from '@/lib/plan';
import { effectivePrices } from '@/lib/twse';
import { ValidationError, addCashCorrection, addTransaction, buyEtf } from '@/lib/repo';
import styles from './RecordSheet.module.scss';

interface Props {
  open: boolean;
  onClose: () => void;
  /** 由外層傳入，讓 ＋ 按鈕按下時能立刻 focus（iPhone 才會跳出鍵盤） */
  inputRef: RefObject<HTMLInputElement | null>;
}

// 存入、提領固定是現金；股票用「買股票」記（會同時加股數）。市值由「我的股票」每天自動更新
type Kind = 'deposit' | 'buy_etf' | 'withdraw' | 'balance_adjust';
const TYPE_OPTIONS: { value: Kind; label: string }[] = [
  { value: 'deposit', label: '存入' },
  { value: 'buy_etf', label: '買股票' },
  { value: 'withdraw', label: '提領' },
  { value: 'balance_adjust', label: '校正存款' },
];

export default function RecordSheet({ open, onClose, inputRef }: Props) {
  const fx = useFx();
  const settings = useSettings();
  const txs = useTransactions();
  const etf = useEtf();
  const [type, setType] = useState<Kind>('deposit');
  const [amountText, setAmountText] = useState('');
  // 買股票：代號、股數；金額沒手動改過時，自動用「股數 × 股價」帶入
  const [code, setCode] = useState('');
  const [sharesText, setSharesText] = useState('');
  const [amountTouched, setAmountTouched] = useState(false);
  const codeRef = useRef<HTMLInputElement>(null);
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
    setAmountText('');
    setCode('');
    setSharesText('');
    setAmountTouched(false);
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
  const isBuy = type === 'buy_etf';
  // 校正存款：輸入實際的現金存款，自動算出和帳上的差額
  const isAdjust = type === 'balance_adjust';
  const booked = summary ? summary.balances.cash : 0;
  const adjustDiff = summary && isAdjust && amountText ? amount - booked : null;

  const shares = parseAmount(sharesText);
  const priceMap = useMemo(() => effectivePrices(etf?.prices), [etf?.prices]);
  const quote = code ? priceMap[code] : undefined;
  const estimate = quote && shares > 0 ? Math.round(quote.close * shares) : null;
  // 股價比使用者打字晚到時，價格一到就補帶入金額（使用者自己改過金額就不動）
  useEffect(() => {
    /* eslint-disable-next-line react-hooks/set-state-in-effect -- 價格非同步載入後補上預估金額 */
    if (isBuy && !amountTouched && !amountText && estimate !== null) setAmountText(fmt(estimate));
  }, [isBuy, amountTouched, amountText, estimate]);

  const autoAmount = (c: string, n: number) => {
    const q = priceMap[c];
    if (!amountTouched) setAmountText(q && n > 0 ? fmt(Math.round(q.close * n)) : '');
  };

  // 快速金額按鈕
  const quick: { label: string; apply: (v: number) => number }[] = [];
  if (type === 'deposit' && summary?.started) {
    if (summary.monthRemaining > 0) quick.push({ label: `本月目標剩下 ${fmt(summary.monthRemaining)}`, apply: () => summary.monthRemaining });
    if (summary.monthBonus > 0) quick.push({ label: `本月年終目標 ${fmt(summary.monthBonus)}`, apply: () => summary.monthBonus });
  }
  if (type === 'deposit' || type === 'withdraw') quick.push({ label: '+1,000', apply: (v) => v + 1000 }, { label: '+5,000', apply: (v) => v + 5000 });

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
    if (isBuy && !code) return fail('請選擇或輸入股票代號');
    if (isBuy && shares <= 0) return fail('請輸入買了幾股');
    if (!isAdjust && amount <= 0) return fail(isBuy ? '請輸入花了多少錢' : '請輸入金額');
    if (isAdjust && !amountText) return fail('請輸入目前的現金存款');
    if (isAdjust && adjustDiff === 0) return fail('存款和帳上一樣，不需要校正');
    const signed = isAdjust ? (adjustDiff ?? 0) : type === 'withdraw' ? -amount : amount;
    const rect = amountBox.current!.getBoundingClientRect();

    setSaving(true);
    try {
      const day = date || todayString();
      // 先開始飛行動畫，資料寫入後首頁數字會等動畫結束才開始跑
      fx.flyToRing(rect, fmtSigned(signed));
      if (isBuy) await buyEtf({ code, shares, amount, date: day, note, name: quote?.name });
      else if (isAdjust) await addCashCorrection(amount, day, note);
      else await addTransaction({ date: day, type, account: 'cash', amount, note });
      onClose();
      fx.toast(isBuy ? `買進 ${code} ${fmt(shares)} 股，股數已更新` : isAdjust ? '存款已校正' : signed >= 0 ? '存進去了！' : '已記下提領');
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
            if (v === 'buy_etf') {
              // 價格太舊（或沒有）就在背景抓一次，金額才能自動帶入
              if (!etf?.prices) fetchStockPrices().catch(() => {});
              setAmountTouched(false);
              setAmountText('');
              codeRef.current?.focus();
            }
          }}
        />

        {isBuy && (
          <div className={styles.field}>
            <span className={styles.label}>哪一檔</span>
            {etf && etf.holdings.length > 0 && (
              <div className={styles.quick}>
                {etf.holdings.map((h) => (
                  <button
                    key={h.code}
                    type="button"
                    className={code === h.code ? styles.quickOn : undefined}
                    aria-pressed={code === h.code}
                    onClick={() => {
                      setCode(h.code);
                      autoAmount(h.code, shares);
                    }}
                  >
                    {h.code} {h.name !== h.code ? h.name : ''}
                  </button>
                ))}
              </div>
            )}
            <div className={styles.row2}>
              <input
                ref={codeRef}
                className={styles.input}
                aria-label="股票代號"
                placeholder="代號，例如 2330"
                autoCapitalize="characters"
                autoComplete="off"
                value={code}
                onChange={(e) => {
                  const c = e.target.value.toUpperCase().replace(/[^0-9A-Z]/g, '');
                  setCode(c);
                  setError('');
                  autoAmount(c, shares);
                }}
              />
              <input
                className={styles.input}
                aria-label="買了幾股"
                placeholder="幾股"
                inputMode="numeric"
                autoComplete="off"
                value={sharesText}
                onChange={(e) => {
                  const n = parseAmount(e.target.value);
                  setSharesText(n ? fmt(n) : '');
                  setError('');
                  autoAmount(code, n);
                }}
              />
            </div>
            {code && (
              <p className={styles.hint}>
                {quote ? (
                  <>
                    {quote.name}・股價 {quote.close} 元{estimate !== null && <>，約 <b>{fmt(estimate)}</b> 元</>}
                  </>
                ) : (
                  '還沒有這一檔的股價，金額請自己填'
                )}
              </p>
            )}
          </div>
        )}

        <div className={styles.field}>
          <label htmlFor="amount" className={styles.label}>
            {isAdjust ? '目前的現金存款（實際有多少）' : isBuy ? '花了多少（實際扣款，含手續費）' : '金額'}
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
                setAmountTouched(true);
                setError('');
              }}
            />
          </div>
          {isAdjust && summary && (
            <p className={styles.hint}>
              帳上現金是 <b>{fmt(booked)}</b>
              {adjustDiff !== null && adjustDiff !== 0 && (
                <>
                  ，會記一筆 <b className={adjustDiff > 0 ? styles.pos : styles.neg}>{fmtSigned(adjustDiff)}</b> 的校正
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
