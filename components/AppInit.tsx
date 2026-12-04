'use client';
// 開啟 app 時執行一次：建立預設設定、請瀏覽器持久保存資料、準備加到主畫面與離線支援
import { useEffect } from 'react';
import { listenForInstall, registerServiceWorker } from '@/lib/install';
import { ensureSettings, requestPersistentStorage } from '@/lib/repo';
import { autoRefreshEtf } from '@/lib/etfSync';

export default function AppInit() {
  useEffect(() => {
    listenForInstall();
    registerServiceWorker();
    ensureSettings().catch((err) => console.error('建立預設設定失敗', err));
    // 我的股票：打開或切回 app 時用即時股價更新市值（最多 5 分鐘一次；沒網路就下次再說）
    const refresh = () => autoRefreshEtf().catch((err) => console.warn('自動更新股票市值失敗', err));
    refresh();
    const onVisible = () => document.visibilityState === 'visible' && refresh();
    document.addEventListener('visibilitychange', onVisible);
    requestPersistentStorage().catch(() => {
      // 瀏覽器不支援或拒絕時不影響使用
    });
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, []);
  return null;
}
