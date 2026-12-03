'use client';
// 編輯／刪除一筆紀錄（CLAUDE.md 4.3）
import { useState } from 'react';
import Segmented from '@/components/ui/Segmented';
import Sheet from '@/components/ui/Sheet';
import { useFx } from '@/components/fx/FxProvider';
import type { TransactionRow } from '@/lib/db';
import { fmt, parseAmount } from '@/lib/format';
import { isAdjustment, type Account } from '@/lib/plan';
import { ValidationError, updateTransaction } from '@/lib/repo';
import styles from '@/components/record/RecordSheet.module.scss';

interface Props {
  /** 要編輯的紀錄；關閉中仍保留上一筆，讓面板滑下去時內容不會消失 */
  tx: TransactionRow | null;
  open: boolean;
  onClose: () => void;
  onSaved: (id: string) => void;
  onDelete: (id: string) => void;
}

export default function EditTxSheet({ tx, open, onClose, onSaved, onDelete }: Props) {
  return (
    <Sheet open={open} onClose={onClose} title="編輯紀錄">
      {/* 換一筆紀錄就重新建立表單，欄位初始值才會正確 */}
      {tx && <EditForm key={tx.id} tx={tx} onClose={onClose} onSaved={onSaved} onDelete={onDelete} />}
    </Sheet>
  );
}

type Kind = 'deposit' | 'withdraw';
type Direction = 'up' | 'down';

function EditForm({ tx, onClose, onSaved, onDelete }: Omit<Props, 'open' | 'tx'> & { tx: TransactionRow }) {
  const fx = useFx();
  const adjust = isAdjustment(tx.type);
  // 「買 ETF」的紀錄：股數已加到持股，只能改金額、日期、備註
  const isBuy = Boolean(tx.etfCode);
  const [kind, setKind] = useState<Kind>(tx.type === 'withdraw' ? 'withdraw' : 'deposit');
  const [account, setAccount] = useState<Account>(tx.account);
  const [direction, setDirection] = useState<Direction>(tx.amount < 0 ? 'down' : 'up');
  const [amountText, setAmountText] = useState(fmt(Math.abs(tx.amount)));
  const [date, setDate] = useState(tx.date);
  const [note, setNote] = useState(tx.note);
  const [error, setError] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);

  const amount = parseAmount(amountText);

  const save = async () => {
    if (saving) return;
    if (amount <= 0) return setError('請輸入金額');
    setSaving(true);
    try {
      await updateTransaction(
        tx.id,
        adjust
          ? { amount: direction === 'down' ? -amount : amount, date, note }
          : { type: kind, account, amount, date, note },
      );
      onClose();
      onSaved(tx.id);
      fx.toast('已更新');
    } catch (e) {
      setError(e instanceof ValidationError ? e.message : '儲存失敗，請再試一次');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      className={styles.form}
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      {adjust ? (
        <div className={styles.field}>
          <span className={styles.label}>{tx.type === 'etf_adjust' ? '股票市值調整' : '校正存款'}（差額）</span>
          <Segmented
            label="增加或減少"
            value={direction}
            options={[
              { value: 'up', label: '增加 +' },
              { value: 'down', label: '減少 −' },
            ]}
            onChange={setDirection}
          />
        </div>
      ) : isBuy ? (
        <p className={styles.hint}>
          買股票：{tx.etfCode} {fmt(tx.etfShares ?? 0)} 股（股數要改的話，刪掉這筆重記，或到「更多 → 我的股票」修改）
        </p>
      ) : (
        <Segmented
          label="類型"
          value={kind}
          options={[
            { value: 'deposit', label: '存入' },
            { value: 'withdraw', label: '提領' },
          ]}
          onChange={setKind}
        />
      )}

      <div className={styles.field}>
        <label htmlFor="edit-amount" className={styles.label}>金額</label>
        <div className={styles.amountBox}>
          <span>NT$</span>
          <input
            id="edit-amount"
            inputMode="numeric"
            autoComplete="off"
            value={amountText}
            onChange={(e) => {
              const v = parseAmount(e.target.value);
              setAmountText(v ? fmt(v) : e.target.value.replace(/[^\d]/g, ''));
              setError('');
            }}
          />
        </div>
        {error && <p className={styles.error} role="alert">{error}</p>}
      </div>

      {!adjust && !isBuy && (
        <div className={styles.field}>
          <span className={styles.label}>帳戶</span>
          <Segmented
            label="帳戶"
            value={account}
            options={[
              { value: 'cash', label: '現金' },
              { value: 'etf', label: '股票' },
            ]}
            onChange={setAccount}
          />
        </div>
      )}

      <div className={styles.row2}>
        <div className={styles.field}>
          <label htmlFor="edit-date" className={styles.label}>日期</label>
          <input id="edit-date" type="date" className={styles.input} value={date} onChange={(e) => setDate(e.target.value)} required />
        </div>
        <div className={styles.field}>
          <label htmlFor="edit-note" className={styles.label}>備註（選填）</label>
          <input id="edit-note" className={styles.input} value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
      </div>

      <button type="submit" className={styles.save} disabled={saving}>
        儲存
      </button>

      {confirming ? (
        <div className={styles.confirm} role="alertdialog" aria-label="確認刪除">
          <p>
            確定要刪除這筆紀錄嗎？刪除後無法復原。
            {isBuy && `「我的股票」的 ${tx.etfCode} 會一起扣掉 ${fmt(tx.etfShares ?? 0)} 股。`}
          </p>
          <div>
            <button type="button" onClick={() => setConfirming(false)}>
              取消
            </button>
            <button
              type="button"
              className={styles.danger}
              onClick={() => {
                onClose();
                onDelete(tx.id);
              }}
            >
              刪除
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className={`${styles.ghost} ${styles.negText}`} onClick={() => setConfirming(true)}>
          刪除這筆紀錄
        </button>
      )}
    </form>
  );
}
