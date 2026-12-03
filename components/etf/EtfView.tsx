'use client';
// 我的股票：記下持有幾股（股票、ETF 都可以），用證交所收盤價算市值，每天自動記一筆「股票市值」調整
import { useState } from 'react';
import { useFx } from '@/components/fx/FxProvider';
import SubPageHead from '@/components/ui/SubPage';
import page from '@/components/ui/Page.module.scss';
import form from '@/components/record/RecordSheet.module.scss';
import type { HoldingRow } from '@/lib/db';
import { refreshEtf } from '@/lib/etfSync';
import { fmt, fmtSigned, parseAmount } from '@/lib/format';
import { useEtf } from '@/lib/hooks';
import { holdingsValue } from '@/lib/plan';
import { ValidationError, deleteHolding, setHolding, type EtfSyncResult } from '@/lib/repo';
import styles from './Etf.module.scss';

const errText = (e: unknown) => (e instanceof ValidationError || e instanceof Error ? e.message : '發生錯誤，請再試一次');

const resultText = (r: EtfSyncResult) =>
  r.status === 'missing'
    ? `查不到 ${r.codes.join('、')} 的收盤價（只支援台股上市、上櫃），這次沒有更新`
    : r.status === 'ok'
      ? r.amount === 0
        ? '市值和帳上一樣，不用調整'
        : `已更新市值，今天的調整是 ${fmtSigned(r.amount)}`
      : '';

const timeText = (iso: string) => {
  const d = new Date(iso);
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

export default function EtfView() {
  const fx = useFx();
  const etf = useEtf();
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState('');
  const [shares, setShares] = useState('');

  /** 抓最新收盤價並更新市值 */
  const refresh = async (quiet = false) => {
    setBusy(true);
    try {
      const r = await refreshEtf();
      if (!quiet || r.status === 'missing') fx.toast(resultText(r));
    } catch (e) {
      fx.toast(errText(e));
    } finally {
      setBusy(false);
    }
  };

  const add = async () => {
    try {
      const c = code.trim().toUpperCase();
      await setHolding(c, parseAmount(shares), etf?.prices?.prices[c]?.name);
      setCode('');
      setShares('');
      await refresh(true);
    } catch (e) {
      fx.toast(errText(e));
    }
  };

  if (!etf) return <div className={page.skeleton} aria-busy="true" aria-label="讀取中" />;

  const { holdings, prices, syncedAt } = etf;
  const calc = holdingsValue(holdings, prices?.prices ?? {});
  const [, pm, pd] = (prices?.date ?? '').split('-').map(Number);

  return (
    <div>
      <SubPageHead title="我的股票" eyebrow="股數 × 收盤價，每天自動更新市值" />

      <div className={styles.stack}>
        <section className={`${page.card} ${page.reveal} ${styles.block}`} style={{ '--i': 1 } as React.CSSProperties}>
          <p className={page.caption}>目前市值</p>
          <p className={styles.big}>{holdings.length === 0 ? '—' : calc.value === null ? '查不到價格' : `NT$ ${fmt(calc.value)}`}</p>
          <p className={styles.desc}>
            {prices?.date ? `${pm}/${pd} 收盤價` : '還沒抓過收盤價'}
            {syncedAt && `・上次更新 ${timeText(syncedAt)}`}
          </p>
          <button type="button" className={styles.secondary} onClick={() => refresh()} disabled={busy || holdings.length === 0}>
            {busy ? '更新中…' : '立即更新'}
          </button>
        </section>

        <section className={`${page.card} ${page.reveal} ${styles.block}`} style={{ '--i': 2 } as React.CSSProperties}>
          <h2 className={styles.title}>持有的股票</h2>
          {holdings.length === 0 ? (
            <p className={styles.desc}>還沒有持股。在下面輸入代號和股數，之後每天打開 app 會自動用收盤價更新股票市值。</p>
          ) : (
            <div>
              {calc.rows.map((r) => (
                <HoldingItem key={r.code} holding={holdings.find((h) => h.code === r.code)!} close={r.close} value={r.value} onSaved={() => refresh(true)} />
              ))}
            </div>
          )}

          <div className={styles.addRow}>
            <input
              className={form.input}
              aria-label="股票代號"
              placeholder="代號，例如 2330"
              autoCapitalize="characters"
              autoComplete="off"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^0-9A-Z]/g, ''))}
            />
            <input
              className={form.input}
              aria-label="股數"
              placeholder="股數"
              inputMode="numeric"
              value={shares}
              onChange={(e) => setShares(e.target.value.replace(/[^\d]/g, ''))}
            />
            <button type="button" className={styles.addBtn} onClick={add} disabled={!code || !shares || busy}>
              新增
            </button>
          </div>
        </section>

        <p className={`${styles.note} ${page.reveal}`} style={{ '--i': 3 } as React.CSSProperties}>
          買股票時用 ＋「記一筆 → 買股票」記，股數會自動加上去。賣掉或股數對不上時，直接在這裡改成目前的總股數。
          收盤價來自臺灣證券交易所（上市）與櫃買中心（上櫃）的公開資料，股票和 ETF 都可以；市值僅供參考。你的代號和股數只存在這台裝置。
        </p>
      </div>
    </div>
  );
}

function HoldingItem({ holding, close, value, onSaved }: { holding: HoldingRow; close: number | null; value: number | null; onSaved: () => void }) {
  const fx = useFx();
  const [shares, setShares] = useState(fmt(holding.shares));
  const [confirm, setConfirm] = useState(false);

  const save = async () => {
    const n = parseAmount(shares);
    if (n === holding.shares) return;
    try {
      await setHolding(holding.code, n);
      onSaved();
    } catch (e) {
      setShares(fmt(holding.shares));
      fx.toast(errText(e));
    }
  };

  if (confirm) {
    return (
      <div className={form.confirm} role="alertdialog" aria-label={`確認刪除 ${holding.code}`}>
        <p>
          刪除 {holding.code} {holding.name !== holding.code ? holding.name : ''}？已經記下的市值紀錄不會刪掉。
        </p>
        <div>
          <button type="button" onClick={() => setConfirm(false)}>
            取消
          </button>
          <button
            type="button"
            className={form.danger}
            onClick={async () => {
              await deleteHolding(holding.code);
              fx.toast('已刪除');
            }}
          >
            刪除
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.item}>
      <div className={styles.itemName}>
        <b>{holding.code}</b>
        <small>{holding.name !== holding.code ? holding.name : '還沒抓到名稱'}</small>
      </div>
      <div className={styles.withUnit}>
        <input
          className={form.input}
          aria-label={`${holding.code} 股數`}
          inputMode="numeric"
          value={shares}
          onChange={(e) => {
            const d = e.target.value.replace(/[^\d]/g, '');
            setShares(d ? fmt(Number(d)) : '');
          }}
          onBlur={save}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        />
        <span>股</span>
      </div>
      <button type="button" className={styles.del} aria-label={`刪除 ${holding.code}`} onClick={() => setConfirm(true)}>
        ✕
      </button>
      <p className={styles.itemValue}>
        {close === null ? '查不到收盤價' : `收盤 ${close} 元・市值 ${fmt(value ?? 0)}`}
      </p>
    </div>
  );
}
