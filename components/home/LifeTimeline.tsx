'use client';
// 首頁：上班前的倒數進度條。上方是人生事件（實習、當兵…），火柴人站在最右端的「上班」走路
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
}

const slashDate = (date: string) => date.replace(/^(\d+)-0?(\d+)-0?(\d+)$/, '$1/$2/$3');

export default function LifeTimeline({ startMonth, start, today, events }: Props) {
  const fx = useFx();
  const t = useMemo(() => lifeTimeline(startMonth, start, today, events), [startMonth, start, today, events]);
  const fill = useAnimatedNumber(t.progress * 100, { easing: easeOutExpo, duration: 1400, initialDelay: 250, holdUntil: fx.holdUntil });

  return (
    <div className={styles.timeline}>
      <div
        className={styles.stage}
        style={{ '--rows': t.rows } as React.CSSProperties}
        role="img"
        aria-label={`上班前的時程：${t.markers.map((m) => `${m.month.year} 年 ${m.month.month} 月${m.name}`).join('、')}，目前走了 ${Math.round(t.progress * 100)}%`}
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
            {!m.isWork && <i className={styles.tick} />}
          </div>
        ))}

        <div className={styles.track}>
          <i className={styles.fill} style={{ width: `${Math.max(0, Math.min(100, fill))}%` }} />
          {t.markers
            .filter((m) => !m.isWork)
            .map((m) => (
              <i key={m.id} className={`${styles.dot} ${m.passed ? styles.dotPassed : ''}`} style={{ '--pos': m.pos } as React.CSSProperties} />
            ))}
        </div>

        <Stickman />
      </div>
      <p className={styles.from}>從 {slashDate(t.start)} 開始</p>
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
