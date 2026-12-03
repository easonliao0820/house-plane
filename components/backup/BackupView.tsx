'use client';
// 匯出／匯入資料（CLAUDE.md 4.5）：檔案只在這台裝置上產生與讀取，不會上傳到任何地方
import { useRef, useState } from 'react';
import { useFx } from '@/components/fx/FxProvider';
import SubPageHead from '@/components/ui/SubPage';
import page from '@/components/ui/Page.module.scss';
import form from '@/components/record/RecordSheet.module.scss';
import { useBackupStatus, useHouses, useTransactions, useWishlist } from '@/lib/hooks';
import { daysBetween } from '@/lib/plan';
import { ValidationError, exportAll, exportTransactionsCsv, importAll, parseBackup, type ParsedBackup } from '@/lib/repo';
import { useToday } from '@/lib/useToday';
import styles from './Backup.module.scss';

/** 讓瀏覽器下載一個檔案 */
function download(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const agoText = (days: number) => (days <= 0 ? '今天' : `${days} 天前`);

export default function BackupView() {
  const fx = useFx();
  const today = useToday();
  const status = useBackupStatus();
  const txs = useTransactions();
  const wishes = useWishlist();
  const houses = useHouses();
  const fileInput = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<ParsedBackup | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const exportJson = async () => {
    const file = await exportAll();
    download(`首購存錢-備份-${today}.json`, JSON.stringify(file, null, 2), 'application/json');
    fx.toast('已匯出備份檔');
  };
  const exportCsv = async () => {
    download(`首購存錢-紀錄-${today}.csv`, await exportTransactionsCsv(), 'text/csv;charset=utf-8');
    fx.toast('已匯出 CSV');
  };

  const pickFile = async (f: File | undefined) => {
    setError('');
    setPending(null);
    if (!f) return;
    try {
      setPending(parseBackup(await f.text()));
    } catch (e) {
      setError(e instanceof ValidationError ? e.message : '讀不到這個檔案');
    } finally {
      // 清掉選擇，下次選同一個檔案也會觸發
      if (fileInput.current) fileInput.current.value = '';
    }
  };

  const confirmImport = async () => {
    if (!pending) return;
    setBusy(true);
    try {
      await importAll(pending.file);
      setPending(null);
      fx.toast('匯入完成');
      fx.confetti(30);
    } catch {
      setError('匯入失敗，原本的資料沒有改變');
    } finally {
      setBusy(false);
    }
  };

  const last = status?.lastBackupAt ?? null;
  const days = last && status ? daysBetween(last, status.nowIso) : null;

  return (
    <div>
      <SubPageHead title="匯出／匯入資料" eyebrow="備份、換手機時用" />

      <div className={styles.stack}>
        <section className={`${page.card} ${page.reveal} ${status?.remind ? styles.warn : ''}`} style={{ '--i': 1 } as React.CSSProperties}>
          <p className={page.caption}>上次備份</p>
          <p className={styles.big}>{!status ? '—' : days != null ? agoText(days) : '還沒備份過'}</p>
          <p className={styles.desc}>
            {status?.remind
              ? '已經超過 30 天沒備份了，建議現在匯出一份。'
              : '資料只存在這台裝置的瀏覽器裡。換手機、清除瀏覽器資料前，記得先匯出備份。'}
          </p>
        </section>

        <section className={`${page.card} ${page.reveal} ${styles.block}`} style={{ '--i': 2 } as React.CSSProperties}>
          <h2 className={styles.title}>匯出</h2>
          <p className={styles.desc}>把所有資料（紀錄、設定、待辦、願望清單、看屋筆記）下載成一個 JSON 檔。</p>
          <button type="button" className={form.save} onClick={exportJson} disabled={!today}>
            匯出備份檔（JSON）
          </button>
          <button type="button" className={styles.secondary} onClick={exportCsv} disabled={!today}>
            紀錄匯出成 CSV（用試算表看）
          </button>
        </section>

        <section className={`${page.card} ${page.reveal} ${styles.block}`} style={{ '--i': 3 } as React.CSSProperties}>
          <h2 className={styles.title}>匯入</h2>
          <p className={styles.desc}>選擇之前匯出的 JSON 檔。匯入會取代這台裝置上目前所有的資料。</p>
          <input
            ref={fileInput}
            type="file"
            accept=".json,application/json"
            className={styles.hiddenInput}
            onChange={(e) => pickFile(e.target.files?.[0])}
            aria-label="選擇備份檔"
          />
          <button type="button" className={styles.secondary} onClick={() => fileInput.current?.click()}>
            選擇備份檔
          </button>
          {error && (
            <p className={form.error} role="alert">
              {error}
            </p>
          )}

          {pending && (
            <div className={form.confirm} role="alertdialog" aria-label="確認匯入">
              <p>
                會取代目前所有資料（目前有 {txs?.length ?? 0} 筆紀錄、{wishes?.length ?? 0} 件願望清單、{houses?.length ?? 0} 間看屋筆記）。
              </p>
              <p className={styles.fileInfo}>
                備份檔{pending.summary.exportedAt ? `（${pending.summary.exportedAt.slice(0, 10)} 匯出）` : ''}有 {pending.summary.transactions} 筆紀錄、
                {pending.summary.wishlistItems} 件願望清單、{pending.summary.houses} 間看屋筆記、{pending.summary.taskDone} 項已完成待辦。確定要匯入嗎？
              </p>
              <div>
                <button type="button" onClick={() => setPending(null)}>
                  取消
                </button>
                <button type="button" className={form.danger} onClick={confirmImport} disabled={busy}>
                  取代並匯入
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
