'use client';
// 首頁大圓環：目前總額 / 需要的現金
import { useEffect, useId, useRef } from 'react';
import { useFx } from '@/components/fx/FxProvider';
import { fmt } from '@/lib/format';
import { easeOutBack, easeOutExpo, useAnimatedNumber } from '@/lib/useAnimatedNumber';
import styles from './Home.module.scss';

const R = 92;
const C = 2 * Math.PI * R;

export default function ProgressRing({ ratio, total, need }: { ratio: number; total: number; need: number }) {
  const fx = useFx();
  const wrap = useRef<HTMLDivElement>(null);
  const gradId = useId();
  // 圓環用回彈曲線（會稍微超過再彈回），數字用減速曲線
  const shownRatio = useAnimatedNumber(ratio, { easing: easeOutBack, initialDelay: 220, holdUntil: fx.holdUntil });
  const shownTotal = useAnimatedNumber(total, { easing: easeOutExpo, initialDelay: 220, holdUntil: fx.holdUntil });
  const shownPct = useAnimatedNumber(ratio * 100, { easing: easeOutExpo, initialDelay: 220, holdUntil: fx.holdUntil });

  // 把圓環登記給飛行動畫當終點
  useEffect(() => {
    fx.registerRing(wrap.current);
    return () => fx.registerRing(null);
  }, [fx]);

  const offset = C * (1 - Math.max(0, Math.min(1.02, shownRatio)));

  return (
    <div ref={wrap} className={styles.ring} role="img" aria-label={`已存 ${fmt(total)} 元，目標 ${fmt(need)} 元，完成 ${(ratio * 100).toFixed(1)}%`}>
      <svg viewBox="0 0 220 220" aria-hidden="true">
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" style={{ stopColor: 'var(--ring-a)' }} />
            <stop offset="1" style={{ stopColor: 'var(--ring-b)' }} />
          </linearGradient>
        </defs>
        <circle className={styles.ringTrack} cx="110" cy="110" r={R} />
        <circle
          className={styles.ringBar}
          cx="110"
          cy="110"
          r={R}
          stroke={`url(#${gradId})`}
          strokeDasharray={C}
          strokeDashoffset={offset}
        />
      </svg>
      <div className={styles.ringCenter} aria-hidden="true">
        <div className={styles.ringPct}>
          {shownPct.toFixed(1)}
          <small>%</small>
        </div>
        <div className={styles.ringTotal}>NT$ {fmt(shownTotal)}</div>
        <div className={styles.ringNeed}>目標 {fmt(need)}</div>
      </div>
    </div>
  );
}
