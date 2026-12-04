'use client';
// 加到主畫面（CLAUDE.md 2、第 7 步）
// - 判斷是不是已經從主畫面開啟（standalone）
// - Android／電腦版 Chrome：接住 beforeinstallprompt，之後可以用按鈕叫出安裝視窗
// - iPhone／iPad：沒有安裝視窗，只能教使用者按「分享 → 加入主畫面」
import { useSyncExternalStore } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const EVENT = 'install-state';
const DISMISS_KEY = 'install-hint-dismissed-at';
/** 按「稍後」之後幾天再提醒 */
const SNOOZE_DAYS = 7;

let deferred: BeforeInstallPromptEvent | null = null;
let installed = false;
const notify = () => window.dispatchEvent(new Event(EVENT));

/** 越早開始聽越好（事件可能在首頁出現前就觸發），由 <AppInit> 呼叫 */
export function listenForInstall() {
  // 開發模式：網址加 ?noinstall=1 可以略過「先加到主畫面」（用手機模擬器測試時用）
  if (process.env.NODE_ENV !== 'production' && new URLSearchParams(location.search).has('noinstall')) bypassInstallGate();
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); // 先不要跳出瀏覽器預設的提示，改用我們自己的卡片
    deferred = e as BeforeInstallPromptEvent;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    installed = true;
    deferred = null;
    notify();
  });
}

export type InstallMode = 'standalone' | 'ios' | 'prompt' | 'none';

/** 真的是從主畫面的圖示打開 */
function openedFromHomeScreen() {
  return window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
}

function isStandalone() {
  return installed || openedFromHomeScreen();
}

function isIOS() {
  const ua = navigator.userAgent;
  // iPadOS 13 以後會假裝成 Mac，用觸控點數判斷
  return /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}

function snoozed() {
  try {
    const at = Number(localStorage.getItem(DISMISS_KEY));
    return at > 0 && Date.now() - at < SNOOZE_DAYS * 86_400_000;
  } catch {
    return false;
  }
}

function read(): InstallMode {
  if (isStandalone()) return 'standalone';
  if (snoozed()) return 'none';
  if (isIOS()) return 'ios';
  if (deferred) return 'prompt';
  return 'none';
}

function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb);
  return () => window.removeEventListener(EVENT, cb);
}

/** 首頁要顯示哪一種提醒；伺服器端一律不顯示 */
export function useInstallMode(): InstallMode {
  return useSyncExternalStore(subscribe, read, () => 'none');
}

/** 叫出 Chrome 的安裝視窗；回傳是否安裝 */
export async function promptInstall(): Promise<boolean> {
  if (!deferred) return false;
  const e = deferred;
  deferred = null;
  await e.prompt();
  const { outcome } = await e.userChoice;
  notify();
  return outcome === 'accepted';
}

/** 「稍後再說」：7 天內不再提醒 */
export function snoozeInstallHint() {
  try {
    localStorage.setItem(DISMISS_KEY, String(Date.now()));
  } catch {
    // 無痕模式等情況存不了，就只在這次隱藏
  }
  notify();
}

/** 只在正式版註冊離線用的 service worker（開發模式會干擾熱更新） */
export function registerServiceWorker() {
  if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
  // 已經有舊版在控制頁面時，新版接手後自動重新整理一次，才會用到新功能
  // （加到主畫面的 app 切到背景不會重新載入，不這樣做會一直停在舊版）
  const hadController = Boolean(navigator.serviceWorker.controller);
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloaded) return;
    reloaded = true;
    window.location.reload();
  });
  navigator.serviceWorker
    .register('/sw.js', { scope: '/', updateViaCache: 'none' })
    .then((reg) => {
      // 每次回到 app 都檢查有沒有新版本
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') reg.update().catch(() => {});
      });
    })
    .catch(() => {
      // 不支援（例如非 https 的網址）就算了，不影響使用
    });
}

/* ===== 手機一定要先加到主畫面（電腦不限制） ===== */

const GATE_KEY = 'install-gate-bypass';

/**
 * - open：可以使用（從主畫面打開、電腦、或這次選擇先在瀏覽器裡用）
 * - ios：iPhone／iPad，教「分享 → 加入主畫面」
 * - android-prompt：Android，可以直接按按鈕安裝；android：沒有安裝視窗，教「⋮ → 加到主畫面」
 * - installed：剛裝好，請從主畫面的圖示打開
 * - inapp：LINE、Facebook 等 App 裡的瀏覽器，不能加到主畫面，請改用 Safari／Chrome
 */
export type GateMode = 'open' | 'ios' | 'android' | 'android-prompt' | 'installed' | 'inapp';

function bypassed() {
  try {
    return sessionStorage.getItem(GATE_KEY) === '1';
  } catch {
    return false;
  }
}

function readGate(): GateMode {
  if (openedFromHomeScreen() || bypassed()) return 'open';
  const ua = navigator.userAgent;
  const ios = isIOS();
  if (!ios && !/Android/i.test(ua)) return 'open';
  if (/Line\/|FBAN|FBAV|Instagram|MicroMessenger/i.test(ua)) return 'inapp';
  if (installed) return 'installed';
  if (ios) return 'ios';
  return deferred ? 'android-prompt' : 'android';
}

/** 要不要擋住 app、顯示加到主畫面的教學；伺服器端先不擋 */
export function useInstallGate(): GateMode {
  return useSyncExternalStore(subscribe, readGate, () => 'open');
}

/** 這次先在瀏覽器裡使用（只限這個分頁；例如要先把瀏覽器裡的資料匯出） */
export function bypassInstallGate() {
  try {
    sessionStorage.setItem(GATE_KEY, '1');
  } catch {
    // 存不了就算了
  }
  notify();
}
