'use client';
// 數字動畫：目標值改變時，從目前顯示的值補間到新值。
// holdUntil：在這個時間點（performance.now()）之前先不要開始，用來等「金額飛進圓環」的動畫。
import { useEffect, useRef, useState } from 'react';
import { prefersReducedMotion } from './format';

export const easeOutExpo = (t: number) => (t === 1 ? 1 : 1 - Math.pow(2, -10 * t));
export const easeOutBack = (t: number) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};

interface Options {
  duration?: number;
  easing?: (t: number) => number;
  /** 第一次出現時從哪個值開始（預設 0，做進場動畫） */
  from?: number;
  /** 第一次出現時延遲多久（毫秒） */
  initialDelay?: number;
  holdUntil?: { current: number };
}

export function useAnimatedNumber(target: number, opts: Options = {}): number {
  const { duration = 1100, easing = easeOutExpo, from = 0, initialDelay = 0, holdUntil } = opts;
  const [value, setValue] = useState(from);
  const valueRef = useRef(from);
  const firstRef = useRef(true);

  useEffect(() => {
    const start = valueRef.current;
    const set = (v: number) => {
      valueRef.current = v;
      setValue(v);
    };
    if (prefersReducedMotion() || start === target) {
      const id = requestAnimationFrame(() => set(target));
      firstRef.current = false;
      return () => cancelAnimationFrame(id);
    }
    const delay = firstRef.current ? initialDelay : Math.max(0, (holdUntil?.current ?? 0) - performance.now());
    firstRef.current = false;
    let raf = 0;
    let t0 = 0;
    const step = (now: number) => {
      if (!t0) t0 = now;
      const t = Math.min(1, (now - t0) / duration);
      set(start + (target - start) * easing(t));
      if (t < 1) raf = requestAnimationFrame(step);
    };
    const timer = setTimeout(() => (raf = requestAnimationFrame(step)), delay);
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(raf);
    };
    // 只在目標值改變時重新開始
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target]);

  return value;
}
