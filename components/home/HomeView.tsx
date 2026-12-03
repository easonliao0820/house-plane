'use client';
// 首頁（CLAUDE.md 4.1）
import Link from 'next/link';
import { useEffect, useMemo, useRef } from 'react';
import { useFx } from '@/components/fx/FxProvider';
import TxRow from '@/components/record/TxRow';
import { useOpenRecordSheet } from '@/components/shell/RecordSheetContext';
import { fmt, ymOf } from '@/lib/format';
import { useLifeEvents, useSettings, useTimelineStart, useTransactions } from '@/lib/hooks';
import { crossedMilestones, homeSummary, parseYearMonth, reachedMilestones, type HomeSummary } from '@/lib/plan';
import { easeOutBack, useAnimatedNumber } from '@/lib/useAnimatedNumber';
import { useToday } from '@/lib/useToday';
import InstallHint from './InstallHint';
import LifeTimeline from './LifeTimeline';
import ProgressRing from './ProgressRing';
import styles from './Home.module.scss';

/* ----- 已慶祝過的里程碑（每個只慶祝一次，記在 localStorage） ----- */
const MILESTONE_KEY = 'celebrated-milestones';
const loadCelebrated = (): Set<number> => {
  try {
    return new Set(JSON.parse(localStorage.getItem(MILESTONE_KEY) ?? '[]'));
  } catch {
    return new Set();
  }
};
const saveCelebrated = (s: Set<number>) => localStorage.setItem(MILESTONE_KEY, JSON.stringify([...s]));

export default function HomeView() {
  const fx = useFx();
  const openRecordSheet = useOpenRecordSheet();
  const settings = useSettings();
  const txs = useTransactions();
  const today = useToday();
  const lifeEvents = useLifeEvents();
  const timelineStart = useTimelineStart();

  const summary = useMemo(
    () => (settings && txs && today ? homeSummary(settings, txs, ymOf(today)) : null),
    [settings, txs, today],
  );

  /* ----- 里程碑：總進度往上跨過 10%、25%、50%、75%、100% ----- */
  const prevRatio = useRef<number | null>(null);
  useEffect(() => {
    if (!summary) return;
    const ratio = summary.ratio;
    const celebrated = loadCelebrated();
    if (prevRatio.current === null) {
      // 第一次載入：已經達到的里程碑直接標記，不慶祝
      reachedMilestones(ratio).forEach((m) => celebrated.add(m));
      saveCelebrated(celebrated);
    } else {
      const fresh = crossedMilestones(prevRatio.current, ratio).filter((m) => !celebrated.has(m));
      if (fresh.length) {
        fresh.forEach((m) => celebrated.add(m));
        saveCelebrated(celebrated);
        const top = Math.max(...fresh);
        // 等金額飛進圓環、圓環跑完再慶祝
        const delay = Math.max(0, fx.holdUntil.current - performance.now()) + 700;
        setTimeout(() => {
          if (top >= 1) fx.celebrate(summary.balances.total);
          else {
            fx.confetti(90);
            fx.toast(`達成 ${top * 100}%！離家又近一步`);
          }
        }, delay);
      }
    }
    prevRatio.current = ratio;
  }, [summary, fx]);

  if (!summary || !settings || !txs || !today) return <HomeSkeleton />;

  const start = parseYearMonth(settings.startMonth);

  return (
    <div className={styles.stack}>
      <header className={`${styles.head} ${styles.reveal}`} style={{ '--i': 0 } as React.CSSProperties}>
        <div>
          <p className={styles.eyebrow}>{today.replace(/^(\d+)-0?(\d+)-0?(\d+)$/, '$1 年 $2 月 $3 日')}</p>
          <h1 className={styles.title}>首購存錢</h1>
        </div>
        <span className={styles.chip}>{summary.started ? `上班第 ${summary.index} 個月` : '準備中'}</span>
      </header>

      <InstallHint />

      <section className={`${styles.card} ${styles.ringCard} ${styles.reveal}`} style={{ '--i': 1 } as React.CSSProperties}>
        <ProgressRing ratio={summary.ratio} total={summary.balances.total} need={summary.need} />
        <p className={styles.eta}>
          {summary.ratio >= 1 ? (
            '已經存到買房的錢了！'
          ) : summary.forecast ? (
            <>
              預計 <strong>{summary.forecast.year} 年 {summary.forecast.month} 月</strong> 可以買房
            </>
          ) : (
            '照目前進度還達不到，請調整計畫'
          )}
        </p>
      </section>

      {summary.started ? (
        <MonthCard summary={summary} />
      ) : (
        <section className={`${styles.card} ${styles.countdown} ${styles.reveal}`} style={{ '--i': 2 } as React.CSSProperties}>
          {lifeEvents && timelineStart !== undefined && (
            <LifeTimeline startMonth={settings.startMonth} start={timelineStart ?? today} today={today} events={lifeEvents} />
          )}
          <p className={styles.muted}>距離開始上班還有</p>
          <p className={styles.countdownNum}>{summary.monthsUntilStart}</p>
          <p className={styles.muted}>
            個月（{start.year} 年 {start.month} 月）
          </p>
          <p className={styles.countdownStart}>
            目前存款 <strong>NT$ {fmt(summary.balances.total)}</strong>
            <span className={styles.caption}> / 上班時的目標 {fmt(settings.startBalance)}</span>
          </p>
        </section>
      )}

      <div className={styles.grid2}>
        {summary.lead !== null && <LeadCard lead={summary.lead} />}
        <AllocationCard summary={summary} wide={summary.lead === null} />
      </div>

      <section className={`${styles.card} ${styles.reveal}`} style={{ '--i': 5 } as React.CSSProperties}>
        <h2 className={styles.cardTitle}>最近紀錄</h2>
        {txs.length ? (
          <>
            <div className={styles.recent}>
              {txs.slice(0, 5).map((t) => (
                <TxRow key={t.id} tx={t} />
              ))}
            </div>
            <Link href="/records" className={styles.link}>
              看全部 ›
            </Link>
          </>
        ) : (
          <div className={styles.empty}>
            <button type="button" className={styles.emptyMark} aria-label="記一筆" onClick={openRecordSheet}>
              ＋
            </button>
            按 ＋ 記下第一筆存款
          </div>
        )}
      </section>
    </div>
  );
}

/* ----- 本月卡片 ----- */
function MonthCard({ summary }: { summary: HomeSummary }) {
  const fx = useFx();
  const card = useRef<HTMLElement>(null);
  const { monthSaved: saved, monthGoal: goal, today } = summary;
  const reached = goal > 0 && saved >= goal;
  const barPct = useAnimatedNumber(goal > 0 ? Math.min(1, saved / goal) * 100 : 0, {
    easing: easeOutBack,
    initialDelay: 250,
    holdUntil: fx.holdUntil,
  });

  // 這次操作讓本月目標「剛好」達成 → 卡片發光
  const prevSaved = useRef<number | null>(null);
  useEffect(() => {
    const prev = prevSaved.current;
    prevSaved.current = saved;
    if (prev === null || goal <= 0 || !(prev < goal && saved >= goal)) return;
    const delay = Math.max(0, fx.holdUntil.current - performance.now()) + 500;
    const timer = setTimeout(() => {
      const el = card.current;
      if (!el) return;
      el.classList.remove(styles.glow);
      void el.offsetWidth; // 重新觸發動畫
      el.classList.add(styles.glow);
    }, delay);
    return () => clearTimeout(timer);
  }, [saved, goal, fx]);

  return (
    <section ref={card} className={`${styles.card} ${styles.reveal}`} style={{ '--i': 2 } as React.CSSProperties}>
      <div className={styles.cardHead}>
        <h2 className={styles.cardTitle}>{today.month} 月</h2>
        <span className={styles.caption}>目標 {fmt(goal)}</span>
      </div>
      <div className={styles.monthRow}>
        <span className={styles.big}>{fmt(saved)}</span>
        <span className={styles.caption}>{reached ? '已達成' : `還差 ${fmt(summary.monthRemaining)}`}</span>
      </div>
      <div className={`${styles.bar} ${reached ? styles.barDone : ''}`}>
        <i style={{ width: `${Math.max(0, Math.min(100, barPct))}%` }} />
      </div>
      {reached && (
        <p key={String(reached)} className={styles.cheer}>
          本月目標達成{saved > goal ? <>，還多存了 <b>{fmt(saved - goal)}</b></> : ''}！
        </p>
      )}
    </section>
  );
}

/* ----- 領先／落後 ----- */
function LeadCard({ lead }: { lead: number }) {
  const fx = useFx();
  const shown = useAnimatedNumber(lead, { initialDelay: 300, holdUntil: fx.holdUntil });
  const ahead = lead >= 0;
  return (
    <section className={`${styles.card} ${styles.reveal}`} style={{ '--i': 3 } as React.CSSProperties}>
      <p className={styles.caption}>{ahead ? '領先計畫' : '落後計畫'}</p>
      <p className={`${styles.stat} ${ahead ? styles.pos : styles.neg}`}>
        {ahead ? '+' : '−'}
        {fmt(Math.abs(shown))}
      </p>
      <p className={styles.caption}>和本月目標累計相比</p>
    </section>
  );
}

/* ----- 資產配置 ----- */
function AllocationCard({ summary, wide }: { summary: HomeSummary; wide: boolean }) {
  const fx = useFx();
  const etfPct = useAnimatedNumber(summary.etfRatio * 100, { initialDelay: 300, holdUntil: fx.holdUntil });
  const { cash, etf } = summary.balances;
  return (
    <section
      className={`${styles.card} ${styles.reveal} ${wide ? styles.wide : ''}`}
      style={{ '--i': 4 } as React.CSSProperties}
    >
      <p className={styles.caption}>資產配置</p>
      <p className={styles.stat}>ETF {Math.round(etfPct)}%</p>
      <div className={styles.alloc}>
        <i style={{ width: `${etfPct}%`, background: 'var(--primary)' }} />
        <i style={{ flex: 1, background: 'var(--wood)' }} />
      </div>
      <div className={styles.legend}>
        <span>
          <i className={styles.dot} style={{ background: 'var(--primary)' }} />
          ETF {fmt(Math.max(0, etf))}
        </span>
        <span>
          <i className={styles.dot} style={{ background: 'var(--wood)' }} />
          現金 {fmt(cash)}
        </span>
      </div>
      {summary.suggestedEtf !== null && (
        <p className={styles.caption}>這個階段建議 ETF {Math.round(summary.suggestedEtf)}%（僅供參考）</p>
      )}
    </section>
  );
}

function HomeSkeleton() {
  return (
    <div className={styles.stack} aria-busy="true" aria-label="讀取中">
      <div className={styles.skeleton} style={{ height: 64 }} />
      <div className={styles.skeleton} style={{ height: 320 }} />
      <div className={styles.skeleton} style={{ height: 140 }} />
    </div>
  );
}
