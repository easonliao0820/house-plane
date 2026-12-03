// 一筆紀錄（首頁最近紀錄、紀錄頁共用）
import { IconDown, IconTrend, IconUp } from '@/components/icons';
import type { TransactionRow } from '@/lib/db';
import { fmtSigned, shortDate } from '@/lib/format';
import { isAdjustment, signedAmount } from '@/lib/plan';
import styles from './TxRow.module.scss';

const TYPE_LABEL = { deposit: '存入', withdraw: '提領', etf_adjust: '股票市值調整', balance_adjust: '校正存款' } as const;

interface Props {
  tx: TransactionRow;
  /** 有給的話整列可以點（紀錄頁用來編輯） */
  onClick?: (tx: TransactionRow) => void;
}

export default function TxRow({ tx, onClick }: Props) {
  const v = signedAmount(tx);
  const isAdjust = isAdjustment(tx.type);
  const tone = isAdjust ? '' : v >= 0 ? styles.pos : styles.neg;
  const Icon = isAdjust ? IconTrend : v >= 0 ? IconUp : IconDown;

  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      className={`${styles.row} ${onClick ? styles.clickable : ''}`}
      data-tx-id={tx.id}
      {...(onClick && { type: 'button' as const, onClick: () => onClick(tx), 'aria-label': `編輯：${TYPE_LABEL[tx.type]} ${fmtSigned(v)}` })}
    >
      <div className={`${styles.icon} ${tone}`}>
        <Icon />
      </div>
      <div className={styles.main}>
        <div className={styles.title}>
          {TYPE_LABEL[tx.type]}
          {!isAdjust && `・${tx.account === 'etf' ? '股票' : '現金'}`}
        </div>
        <div className={styles.sub}>
          {shortDate(tx.date)}
          {tx.note && `・${tx.note}`}
        </div>
      </div>
      <div className={`${styles.amount} ${tone}`}>{fmtSigned(v)}</div>
    </Tag>
  );
}

/** 讓某一列閃一下（編輯後提示是哪一筆），並捲到看得到的位置 */
export function flashTxRow(id: string) {
  const el = document.querySelector<HTMLElement>(`[data-tx-id="${CSS.escape(id)}"]`);
  if (!el) return;
  const r = el.getBoundingClientRect();
  // 頁面是在 app 外框裡捲動（不是整個視窗），用 scrollIntoView 才捲得到
  if (r.top < 80 || r.bottom > innerHeight - 120) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  el.classList.remove(styles.flash);
  void el.offsetWidth;
  el.classList.add(styles.flash);
}
