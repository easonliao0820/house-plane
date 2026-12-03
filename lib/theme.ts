'use client';
// 外觀：跟隨系統／淺色／深色（CLAUDE.md 4.5），存在 localStorage，每台裝置各自記住
import { useSyncExternalStore } from 'react';

export type ThemeMode = 'auto' | 'light' | 'dark';
const KEY = 'theme';
const EVENT = 'theme-change';
// 和 styles/_tokens.scss 的 bg 一致，用來設定手機狀態列顏色
const THEME_COLOR = { light: '#f1ebe0', dark: '#1e1d1a' };

function read(): ThemeMode {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'light' || v === 'dark' ? v : 'auto';
  } catch {
    return 'auto';
  }
}

function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb);
  window.addEventListener('storage', cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener('storage', cb);
  };
}

export function useThemeMode(): ThemeMode {
  return useSyncExternalStore(subscribe, read, () => 'auto');
}

export function setThemeMode(mode: ThemeMode) {
  const root = document.documentElement;
  // 整個畫面 0.5 秒柔和換色
  root.classList.add('theme-fade');
  setTimeout(() => root.classList.remove('theme-fade'), 600);

  if (mode === 'auto') {
    localStorage.removeItem(KEY);
    delete root.dataset.theme;
  } else {
    localStorage.setItem(KEY, mode);
    root.dataset.theme = mode;
  }
  // 手機狀態列顏色：手動選的話兩個 media 都設成同一色
  document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((m) => {
    const media = m.getAttribute('media') ?? '';
    const auto = media.includes('dark') ? THEME_COLOR.dark : THEME_COLOR.light;
    m.content = mode === 'auto' ? auto : THEME_COLOR[mode];
  });
  window.dispatchEvent(new Event(EVENT));
}
