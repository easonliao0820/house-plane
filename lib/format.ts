// 顯示用的格式化小工具
import type { YearMonth } from './plan';

/** 千分位，例如 1234567 → '1,234,567' */
export const fmt = (n: number): string => Math.round(n).toLocaleString('zh-TW');

/** 帶正負號的金額，例如 +1,000 / −2,000（用真正的減號） */
export const fmtSigned = (n: number): string => `${n >= 0 ? '+' : '−'}${fmt(Math.abs(n))}`;

/** 把使用者輸入的金額字串轉成整數（去掉逗號等非數字） */
export const parseAmount = (s: string): number => Number(s.replace(/[^\d]/g, '')) || 0;

/** 'YYYY-MM-DD' → { year, month } */
export const ymOf = (date: string): YearMonth => {
  const [year, month] = date.split('-').map(Number);
  return { year, month };
};

/** 本機時區的今天 'YYYY-MM-DD'。開發模式可以用網址 ?today=2030-03-15 模擬日期 */
export function todayString(): string {
  if (process.env.NODE_ENV !== 'production' && typeof window !== 'undefined') {
    const fake = new URLSearchParams(window.location.search).get('today');
    if (fake && /^\d{4}-\d{2}-\d{2}$/.test(fake)) return fake;
  }
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** 'YYYY-MM-DD' → '3/15' */
export const shortDate = (date: string): string => {
  const [, m, d] = date.split('-').map(Number);
  return `${m}/${d}`;
};

/** 是否開啟「減少動態效果」 */
export const prefersReducedMotion = (): boolean =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** 最多 d 位小數的千分位，例如 36.25 → '36.3' */
export const fmtDec = (n: number, d = 1): string => n.toLocaleString('zh-TW', { maximumFractionDigits: d });
