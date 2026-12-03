'use client';
// 首頁：上班前的倒數進度條。上方是人生事件（實習、當兵…），火柴人站在最左邊的起點原地走路
import { useMemo } from 'react';
import { useFx } from '@/components/fx/FxProvider';
import { lifeTimeline, type LifeEvent } from '@/lib/plan';
import { easeOutExpo, useAnimatedNumber } from '@/lib/useAnimatedNumber';
import styles from './LifeTimeline.module.scss';

interface Props {
  startMonth: string;
  /** 進度條起點 'YYYY-MM-DD' */
  start: string;
  today: string;
  events: LifeEvent[];
  /** 「上班」節點的名稱 */
  workName?: string;
}

export default function LifeTimeline({ startMonth, start, today, events, workName }: Props) {
  const fx = useFx();
  const t = useMemo(() => lifeTimeline(startMonth, start, today, events, workName), [startMonth, start, today, events, workName]);
  const fill = useAnimatedNumber(t.progress * 100, { easing: easeOutExpo, duration: 1400, initialDelay: 250, holdUntil: fx.holdUntil });

  return (
    <div className={styles.timeline}>
      <div
        className={styles.stage}
        style={{ '--rows': t.rows } as React.CSSProperties}
        role="img"
        aria-label={`規劃：${t.markers.map((m) => `${m.month.year} 年 ${m.month.month} 月${m.name}`).join('、')}，從 ${t.start} 起算，目前走了 ${Math.round(t.progress * 100)}%`}
      >
        {t.markers.map((m, i) => (
          <div
            key={m.id}
            className={`${styles.marker} ${styles[m.align]} ${m.passed ? styles.passed : ''} ${m.isWork ? styles.work : ''}`}
            style={{ '--pos': m.pos, '--row': m.row, '--i': i } as React.CSSProperties}
          >
            <span className={styles.label}>
              <b>{m.name}</b>
              <small>
                {m.month.year}/{m.month.month}
              </small>
            </span>
            <i className={styles.tick} />
          </div>
        ))}

        <div className={styles.track}>
          <i className={styles.fill} style={{ width: `${Math.max(0, Math.min(100, fill))}%` }} />
          {t.markers.map((m) => (
            <i key={m.id} className={`${styles.dot} ${m.passed ? styles.dotPassed : ''}`} style={{ '--pos': m.pos } as React.CSSProperties} />
          ))}
        </div>

        <Stickman />
      </div>

      {/* 進度條下方：每個還沒到的事件還有幾個月 */}
      <div className={styles.below} style={{ '--rows': t.rows } as React.CSSProperties} aria-hidden="true">
        {t.markers
          .filter((m) => !m.passed)
          .map((m) => (
            <span
              key={m.id}
              className={`${styles.left} ${styles[m.align]}`}
              style={{ '--pos': m.pos, '--row': m.row } as React.CSSProperties}
            >
              {m.monthsLeft} 個月
            </span>
          ))}
      </div>

      <p className={styles.countdown}>
        距離<b>{t.next.name}</b>還有 <b className={styles.num}>{t.next.monthsLeft}</b> 個月（{t.next.month.year} 年 {t.next.month.month} 月）
      </p>
    </div>
  );
}

/** 在原地走路的火柴人（面向右邊） */
function Stickman() {
  return (
    <svg className={styles.man} viewBox="0 0 24 36" aria-hidden="true">
      <g className={styles.body}>
        <circle cx="12" cy="5" r="4" />
        <line x1="12" y1="9" x2="12" y2="21" />
        <line className={`${styles.limb} ${styles.armA}`} x1="12" y1="12" x2="12" y2="19" />
        <line className={`${styles.limb} ${styles.armB}`} x1="12" y1="12" x2="12" y2="19" />
        <line className={`${styles.limb} ${styles.legA}`} x1="12" y1="21" x2="12" y2="34" />
        <line className={`${styles.limb} ${styles.legB}`} x1="12" y1="21" x2="12" y2="34" />
      </g>
    </svg>
  );
}
