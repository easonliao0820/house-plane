'use client';
// 分段切換：底下有一塊會彈過去的滑塊
import { useLayoutEffect, useRef, useState } from 'react';
import styles from './Segmented.module.scss';

interface Props<T extends string> {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  label: string;
  className?: string;
}

export default function Segmented<T extends string>({ value, options, onChange, label, className }: Props<T>) {
  const wrap = useRef<HTMLDivElement>(null);
  const [thumb, setThumb] = useState<{ left: number; width: number } | null>(null);

  useLayoutEffect(() => {
    const place = () => {
      const btn = wrap.current?.querySelector<HTMLButtonElement>(`[data-v="${value}"]`);
      if (btn) setThumb({ left: btn.offsetLeft, width: btn.offsetWidth });
    };
    place();
    // 字型載入或畫面寬度改變時重新定位
    const ro = new ResizeObserver(place);
    if (wrap.current) ro.observe(wrap.current);
    return () => ro.disconnect();
  }, [value, options.length]);

  return (
    <div ref={wrap} className={`${styles.seg} ${className ?? ''}`} role="radiogroup" aria-label={label}>
      {thumb && <span className={styles.thumb} style={{ left: thumb.left, width: thumb.width }} />}
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          data-v={o.value}
          className={o.value === value ? styles.on : undefined}
          onClick={() => o.value !== value && onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
