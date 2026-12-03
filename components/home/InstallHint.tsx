'use client';
// 首頁的「加到主畫面」提醒（CLAUDE.md 2）：還沒加到主畫面時才出現，可以按「稍後」7 天內不再顯示
import Image from 'next/image';
import { useFx } from '@/components/fx/FxProvider';
import { IconClose, IconShare } from '@/components/icons';
import { promptInstall, snoozeInstallHint, useInstallMode } from '@/lib/install';
import styles from './InstallHint.module.scss';

export default function InstallHint() {
  const fx = useFx();
  const mode = useInstallMode();
  if (mode !== 'ios' && mode !== 'prompt') return null;

  return (
    <section className={styles.hint} aria-label="加到主畫面">
      <Image src="/icons/icon-192.png" alt="" width={44} height={44} className={styles.icon} />
      <div className={styles.body}>
        <b>加到主畫面，當 app 用</b>
        {mode === 'ios' ? (
          <p>
            點 Safari 的分享 <IconShare className={styles.share} aria-label="分享" /> →「加入主畫面」。這樣打開不會有網址列，資料也比較不會被自動清掉。
          </p>
        ) : (
          <p>打開不會有網址列，資料也比較不會被瀏覽器自動清掉。</p>
        )}
        {mode === 'prompt' && (
          <button
            type="button"
            className={styles.install}
            onClick={async () => {
              if (await promptInstall()) fx.toast('已加到主畫面');
            }}
          >
            加到主畫面
          </button>
        )}
      </div>
      <button type="button" className={styles.close} onClick={snoozeInstallHint} aria-label="稍後再提醒">
        <IconClose />
      </button>
    </section>
  );
}
