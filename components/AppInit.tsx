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
    // 我的 ETF：每天用收盤價自動更新市值（沒網路就下次再說）
    autoRefreshEtf().catch((err) => console.warn('自動更新 ETF 市值失敗', err));
    requestPersistentStorage().catch(() => {
      // 瀏覽器不支援或拒絕時不影響使用
    });
  }, []);
  return null;
}
