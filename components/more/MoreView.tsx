'use client';
// 更多（CLAUDE.md 4.5）：外觀＋各種工具的選單
import Link from 'next/link';
import { IconChevron } from '@/components/icons';
import Segmented from '@/components/ui/Segmented';
import page from '@/components/ui/Page.module.scss';
import { useBackupStatus } from '@/lib/hooks';
import { daysBetween } from '@/lib/plan';
import { setThemeMode, useThemeMode, type ThemeMode } from '@/lib/theme';
import styles from './More.module.scss';

const MENU = [
  { href: '/more/settings', label: '計畫設定', desc: '薪水、存款、目標房價' },
  { href: '/more/stocks', label: '我的股票', desc: '持有幾股，每天自動更新市值' },
  { href: '/more/houses', label: '看屋筆記', desc: '記下看過的物件' },
  { href: '/more/mortgage', label: '房貸試算', desc: '每月要繳多少' },
  { href: '/more/schedule', label: '每月目標表', desc: '完整的每月目標' },
  { href: '/more/backup', label: '匯出／匯入資料', desc: '備份、換手機' },
  { href: '/more/help', label: '使用說明', desc: '每個畫面怎麼用' },
];

const THEMES: { value: ThemeMode; label: string }[] = [
  { value: 'auto', label: '跟隨系統' },
  { value: 'light', label: '淺色' },
  { value: 'dark', label: '深色' },
];

export default function MoreView() {
  const theme = useThemeMode();
  const backup = useBackupStatus();
  const backupDays = backup?.lastBackupAt ? daysBetween(backup.lastBackupAt, backup.nowIso) : null;
  const backupDesc = !backup ? undefined : backupDays == null ? '還沒備份過' : `上次備份：${backupDays <= 0 ? '今天' : `${backupDays} 天前`}`;

  return (
    <div>
      <header className={page.head}>
        <div>
          <p className={page.eyebrow}>設定與工具</p>
          <h1 className={page.title}>更多</h1>
        </div>
      </header>

      <div className={styles.stack}>
        <section className={`${page.card} ${page.reveal}`} style={{ '--i': 1 } as React.CSSProperties}>
          <h2 className={styles.cardTitle}>外觀</h2>
          <p className={page.caption}>淺色或深色畫面，選過會記住</p>
          <Segmented label="外觀" value={theme} options={THEMES} onChange={setThemeMode} className={styles.themeSeg} />
        </section>

        <nav className={`${page.card} ${page.reveal} ${styles.menu}`} style={{ '--i': 2 } as React.CSSProperties} aria-label="工具">
          {MENU.map((m) => {
            const isBackup = m.href === '/more/backup';
            const remind = isBackup && backup?.remind;
            return (
              <Link key={m.href} href={m.href} className={styles.item}>
                <span>
                  <b>{m.label}</b>
                  <small className={remind ? styles.remind : undefined}>{(isBackup && backupDesc) || m.desc}</small>
                </span>
                {remind && <i className={styles.dot} aria-label="該備份了" />}
                <IconChevron className={styles.chev} />
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
