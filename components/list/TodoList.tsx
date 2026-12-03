'use client';
// 待辦（CLAUDE.md 4.4、第 7 節）：分階段、可打勾，目前所在的階段預設展開
import { useMemo, useState } from 'react';
import { useFx } from '@/components/fx/FxProvider';
import { IconCaret, IconCheck } from '@/components/icons';
import page from '@/components/ui/Page.module.scss';
import { ymOf } from '@/lib/format';
import { useSettings, useTaskDone } from '@/lib/hooks';
import { buildSchedule, monthIndexOf } from '@/lib/plan';
import { setTaskDone } from '@/lib/repo';
import { TASK_PHASES, currentPhaseId } from '@/lib/tasks';
import { useToday } from '@/lib/useToday';
import styles from './List.module.scss';

export default function TodoList() {
  const fx = useFx();
  const settings = useSettings();
  const done = useTaskDone();
  const today = useToday();
  // null = 還沒手動切換過，用「目前階段」；'' = 全部收合
  const [openId, setOpenId] = useState<string | null>(null);
  const [popId, setPopId] = useState<string | null>(null);

  const current = useMemo(() => {
    if (!settings || !today) return null;
    return currentPhaseId(monthIndexOf(settings, ymOf(today)), buildSchedule(settings).targetIndex);
  }, [settings, today]);

  if (!done || !current) return <div className={page.skeleton} aria-busy="true" aria-label="讀取中" />;
  const opened = openId ?? current;

  const toggle = async (taskId: string, el: HTMLElement, phaseTasks: { id: string }[]) => {
    const next = !done.has(taskId);
    setPopId(taskId);
    await setTaskDone(taskId, next);
    // 這一勾讓整個階段完成 → 慶祝
    if (next && phaseTasks.every((t) => t.id === taskId || done.has(t.id))) {
      fx.confetti(45, el);
      fx.toast('這個階段完成了！');
    }
  };

  return (
    <div className={styles.stack}>
      {TASK_PHASES.map((phase, i) => {
        const count = phase.tasks.filter((t) => done.has(t.id)).length;
        const isOpen = opened === phase.id;
        return (
          <section
            key={phase.id}
            className={`${page.card} ${page.reveal} ${styles.phase} ${isOpen ? styles.open : ''}`}
            style={{ '--i': i + 2 } as React.CSSProperties}
          >
            <button
              type="button"
              className={styles.phaseHead}
              aria-expanded={isOpen}
              onClick={() => setOpenId(isOpen ? '' : phase.id)}
            >
              <h2>{phase.title}</h2>
              {phase.id === current && <span className={styles.nowTag}>目前</span>}
              <span key={count} className={`${styles.count} ${count === phase.tasks.length ? styles.countDone : ''}`}>
                {count}/{phase.tasks.length}
              </span>
              <IconCaret className={styles.caret} />
            </button>
            <div className={styles.phaseBody}>
              <div inert={!isOpen}>
                {phase.tasks.map((t) => {
                  const checked = done.has(t.id);
                  return (
                    <button
                      key={t.id}
                      type="button"
                      role="checkbox"
                      aria-checked={checked}
                      className={`${styles.checkRow} ${checked ? styles.done : ''} ${popId === t.id ? styles.pop : ''}`}
                      onClick={(e) => toggle(t.id, e.currentTarget, phase.tasks)}
                      onAnimationEnd={() => setPopId(null)}
                    >
                      <span className={styles.check}>
                        <IconCheck />
                      </span>
                      <span className={styles.checkText}>{t.text}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>
        );
      })}
    </div>
  );
}
