'use client';
// 紀錄頁（CLAUDE.md 4.3）：依月份分組、篩選、點一筆編輯或刪除
import { useCallback, useMemo, useState } from 'react';
import { useFx } from '@/components/fx/FxProvider';
import TxRow, { flashTxRow } from '@/components/record/TxRow';
import { useOpenRecordSheet } from '@/components/shell/RecordSheetContext';
import Segmented from '@/components/ui/Segmented';
import type { TransactionRow } from '@/lib/db';
import { fmt, prefersReducedMotion } from '@/lib/format';
import { useSettings, useTransactions } from '@/lib/hooks';
import { groupByMonth, isAdjustment } from '@/lib/plan';
import { deleteTransaction } from '@/lib/repo';
import EditTxSheet from './EditTxSheet';
import styles from './Records.module.scss';

type Filter = 'all' | 'deposit' | 'adjust' | 'manual';
const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: '全部' },
  { value: 'deposit', label: '存入' },
  { value: 'adjust', label: '調整' },
  // 隱藏「我的股票」自動更新市值產生的調整
  { value: 'manual', label: '隱藏自動' },
];

export default function RecordsView() {
  const fx = useFx();
  const openRecordSheet = useOpenRecordSheet();
  const settings = useSettings();
  const txs = useTransactions();
  const [filter, setFilter] = useState<Filter>('all');
  const [editing, setEditing] = useState<TransactionRow | null>(null);
  const [open, setOpen] = useState(false);

  const groups = useMemo(() => {
    if (!settings || !txs) return null;
    const shown = txs.filter((t) =>
      filter === 'all' ? true : filter === 'deposit' ? t.type === 'deposit' : filter === 'adjust' ? isAdjustment(t.type) : !t.auto,
    );
    return groupByMonth(settings, txs, shown);
  }, [settings, txs, filter]);

  const edit = useCallback((tx: TransactionRow) => {
    setEditing(tx);
    setOpen(true);
  }, []);
  const close = useCallback(() => setOpen(false), []);

  // 刪除：那一列先收起來，再真的刪掉
  const remove = useCallback(
    async (id: string) => {
      const el = document.querySelector<HTMLElement>(`[data-tx-id="${CSS.escape(id)}"]`);
      if (el && !prefersReducedMotion()) {
        await new Promise((r) => setTimeout(r, 250)); // 等面板開始滑下
        await el.animate(
          [
            { opacity: 1, transform: 'translateX(0)', height: `${el.offsetHeight}px` },
            { opacity: 0, transform: 'translateX(-40px)', height: `${el.offsetHeight}px`, offset: 0.5 },
            { opacity: 0, transform: 'translateX(-40px)', height: '0px', paddingTop: '0px', paddingBottom: '0px' },
          ],
          { duration: 520, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'forwards' },
        ).finished;
      }
      await deleteTransaction(id);
      fx.toast('已刪除');
    },
    [fx],
  );

  const saved = useCallback((id: string) => setTimeout(() => flashTxRow(id), 350), []);

  if (!groups || !txs) return <div className={styles.skeleton} aria-busy="true" aria-label="讀取中" />;

  return (
    <div>
      <header className={styles.head}>
        <p className={styles.eyebrow}>全部 {txs.length} 筆</p>
        <h1 className={styles.title}>紀錄</h1>
      </header>

      {txs.length > 0 && <Segmented label="篩選" value={filter} options={FILTERS} onChange={setFilter} className={styles.filter} />}

      {groups.length === 0 ? (
        <section className={styles.empty}>
          {txs.length === 0 ? (
            <button type="button" className={styles.emptyMark} aria-label="記一筆" onClick={openRecordSheet}>
              ＋
            </button>
          ) : (
            <div className={styles.emptyMark}>＋</div>
          )}
          {txs.length === 0 ? '還沒有紀錄，按 ＋ 記下第一筆存款' : '這個篩選沒有紀錄'}
        </section>
      ) : (
        // key 跟著篩選換，切換時重新播放進場動畫
        <div key={filter}>
          {groups.map((g, i) => (
            <section key={g.key} className={styles.group} style={{ '--i': Math.min(i, 8) } as React.CSSProperties}>
              <h2 className={styles.groupHead}>
                <span>
                  {g.year} 年 {g.month} 月
                </span>
                <span className={styles.groupStat}>
                  已存 <b className={g.goal !== null && g.saved >= g.goal && g.goal > 0 ? styles.pos : ''}>{fmt(g.saved)}</b>
                  {g.goal !== null && ` / 目標 ${fmt(g.goal)}`}
                </span>
              </h2>
              <div className={styles.card}>
                {g.items.map((t) => (
                  <TxRow key={t.id} tx={t} onClick={edit} />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      <EditTxSheet tx={editing} open={open} onClose={close} onSaved={saved} onDelete={remove} />
    </div>
  );
}
