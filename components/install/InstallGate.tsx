'use client';
// 手機用瀏覽器打開時，先教使用者把 app 加到主畫面（電腦不限制）。
// 原因：資料只存在手機裡；iPhone 的 Safari 和主畫面 App 的資料是分開的，先加好再開始，資料才不會留在瀏覽器裡。
import Image from 'next/image';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { IconShare } from '@/components/icons';
import { useOnboarded } from '@/lib/hooks';
import { bypassInstallGate, promptInstall, useInstallGate } from '@/lib/install';
import form from '@/components/record/RecordSheet.module.scss';
import styles from './InstallGate.module.scss';

export default function InstallGate() {
  const mode = useInstallGate();
  const onboarded = useOnboarded();
  const [copied, setCopied] = useState(false);
  if (mode === 'open') return null;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(location.origin);
      setCopied(true);
    } catch {
      // 不能複製就讓使用者自己長按網址
    }
  };

  let steps: React.ReactNode;
  if (mode === 'ios') {
    steps = (
      <ol className={styles.steps}>
        <li>
          點<b>分享</b>按鈕 <IconShare className={styles.share} aria-label="分享" />
          <small>Safari 在下方工具列；Chrome 在網址列右邊</small>
        </li>
        <li>
          往下滑，點<b>「加入主畫面」</b>
        </li>
        <li>
          按<b>「新增」</b>，再從主畫面的<b>「首購存錢」</b>圖示打開
        </li>
      </ol>
    );
  } else if (mode === 'android-prompt') {
    steps = (
      <>
        <button type="button" className={form.save} onClick={() => promptInstall()}>
          加到主畫面
        </button>
        <p className={styles.small}>裝好後，從主畫面的「首購存錢」圖示打開。</p>
      </>
    );
  } else if (mode === 'android') {
    steps = (
      <ol className={styles.steps}>
        <li>
          點瀏覽器右上角的 <b>⋮</b>
        </li>
        <li>
          點<b>「加到主畫面」</b>或<b>「安裝應用程式」</b>
        </li>
        <li>
          從主畫面的<b>「首購存錢」</b>圖示打開
        </li>
      </ol>
    );
  } else if (mode === 'installed') {
    steps = <p className={styles.done}>加好了！請回到主畫面，點「首購存錢」圖示打開。</p>;
  } else {
    steps = (
      <>
        <p className={styles.text}>LINE、Facebook 等 App 裡的瀏覽器不能加到主畫面。請複製網址，用 Safari（iPhone）或 Chrome（Android）打開。</p>
        <button type="button" className={form.save} onClick={copy}>
          {copied ? '已複製網址' : '複製網址'}
        </button>
      </>
    );
  }

  return createPortal(
    <div className={styles.gate} role="dialog" aria-modal="true" aria-label="先加到主畫面">
      <div className={styles.inner}>
        <Image src="/icons/icon-192.png" alt="" width={72} height={72} className={styles.icon} priority />
        <h1 className={styles.title}>先把「首購存錢」加到主畫面</h1>
        <p className={styles.text}>
          你的資料只存在這支手機裡。從主畫面打開，資料才不會被瀏覽器自動清掉，用起來也和一般 App 一樣（沒有網址列）。
        </p>
        <div className={styles.box}>{steps}</div>

        {/* 已經在這個瀏覽器裡記過資料：讓他先進去匯出，加到主畫面後再匯入 */}
        {onboarded && (
          <div className={styles.escape}>
            <p>已經在這個瀏覽器裡記過資料？先進去「更多 → 匯出／匯入資料」匯出，加到主畫面後再匯入。</p>
            <button type="button" className={form.ghost} onClick={bypassInstallGate}>
              先進去匯出資料
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
