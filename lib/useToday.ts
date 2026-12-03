'use client';
// 今天的日期 'YYYY-MM-DD'。只在瀏覽器端取得（伺服器預先產生頁面時回傳 null）。
// 從背景切回 app 時重新取得，跨過午夜也會更新。
import { useSyncExternalStore } from 'react';
import { todayString } from './format';

function subscribe(onChange: () => void) {
  document.addEventListener('visibilitychange', onChange);
  window.addEventListener('focus', onChange);
  const timer = setInterval(onChange, 60_000);
  return () => {
    document.removeEventListener('visibilitychange', onChange);
    window.removeEventListener('focus', onChange);
    clearInterval(timer);
  };
}

export function useToday(): string | null {
  return useSyncExternalStore(subscribe, todayString, () => null);
}
