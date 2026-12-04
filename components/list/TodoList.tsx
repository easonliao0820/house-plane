'use client';
// 待辦（CLAUDE.md 4.4、第 7 節）：分階段、可打勾，目前所在的階段預設展開。
// 按右上角「編輯」後，可以新增／改名／刪除／排序階段與項目。
import { useMemo, useState } from 'react';
import { useFx } from '@/components/fx/FxProvider';
import { IconCaret, IconCheck, IconDown, IconPlus, IconUp } from '@/components/icons';
import page from '@/components/ui/Page.module.scss';
import home from '@/components/home/Home.module.scss';
import type { TaskPhaseRow } from '@/lib/db';
import { ymOf } from '@/lib/format';
import { useSettings, useTaskDone, useTaskPhases } from '@/lib/hooks';
import { buildSchedule, monthIndexOf } from '@/lib/plan';
import { moveTask, moveTaskPhase, setTaskDone } from '@/lib/repo';
import { currentPhaseId } from '@/lib/tasks';
import { useToday } from '@/lib/useToday';
import TodoEditSheet, { type TodoEditTarget } from './TodoEditSheet';
import styles from './List.module.scss';

export default function TodoList({ editing }: { editing: boolean }) {
  const fx = useFx();
  const settings = useSettings();
  const phases = useTaskPhases();
  const done = useTaskDone();
  const today = useToday();
  // null = 還沒手動切換過，用「目前階段」；'' = 全部收合
  const [openId, setOpenId] = useState<string | null>(null);
  const [popId, setPopId] = useState<string | null>(null);
  const [target, setTarget] = useState<TodoEditTarget | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [formKey, setFormKey] = useState(0);

  const current = useMemo(() => {
    if (!settings || !today) return null;
    return currentPhaseId(monthIndexOf(settings, ymOf(today)), buildSchedule(settings).targetIndex);
  }, [settings, today]);

  if (!done || !phases || !current) return <div className={page.skeleton} aria-busy="true" aria-label="讀取中" />;
  // 「目前」的階段被刪掉了，就預設展開第一個
  const hasCurrent = phases.some((p) => p.id === current);
  const opened = openId ?? (hasCurrent ? current : (phases[0]?.id ?? ''));

  const edit = (t: TodoEditTarget) => {
    setTarget(t);
    setFormKey((k) => k + 1);
    setSheetOpen(true);
  };

  const toggle = async (taskId: string, el: HTMLElement, phase: TaskPhaseRow) => {
    const next = !done.has(taskId);
    setPopId(taskId);
    await setTaskDone(taskId, next);
    // 這一勾讓整個階段完成 → 慶祝
    if (next && phase.tasks.every((t) => t.id === taskId || done.has(t.id))) {
      fx.confetti(45, el);
      fx.toast('這個階段完成了！');
    }
  };

  const sheet = <TodoEditSheet target={target} open={sheetOpen} onClose={() => setSheetOpen(false)} formKey={formKey} />;

  if (phases.length === 0) {
    return (
      <>
        <div className={`${page.card} ${page.reveal} ${home.empty}`}>
          <button type="button" className={home.emptyMark} aria-label="新增階段" onClick={() => edit({ kind: 'phase', phase: null })}>
            ＋
          </button>
          還沒有任何待辦，按 ＋ 新增第一個階段
        </div>
        {sheet}
      </>
    );
  }

  return (
    <div className={styles.stack}>
      {editing && <p className={styles.editHint}>點文字可以改名或刪除，用箭頭調整順序。</p>}

      {phases.map((phase, i) => {
        const count = phase.tasks.filter((t) => done.has(t.id)).length;
        // 編輯時全部展開
        const isOpen = editing || opened === phase.id;
        return (
          <section
            key={phase.id}
            className={`${page.card} ${page.reveal} ${styles.phase} ${isOpen ? styles.open : ''}`}
            style={{ '--i': i + 2 } as React.CSSProperties}
          >
            {editing ? (
              <div className={styles.phaseHead}>
                <h2 className={styles.editTitle}>
                  <button type="button" onClick={() => edit({ kind: 'phase', phase })}>
                    {phase.title}
                  </button>
                </h2>
                <MoveButtons
                  label={phase.title}
                  first={i === 0}
                  last={i === phases.length - 1}
                  onMove={(dir) => moveTaskPhase(phase.id, dir)}
                />
              </div>
            ) : (
              <button
                type="button"
                className={styles.phaseHead}
                aria-expanded={isOpen}
                onClick={() => setOpenId(isOpen ? '' : phase.id)}
              >
                <h2>{phase.title}</h2>
                {phase.id === current && <span className={styles.nowTag}>目前</span>}
                <span key={count} className={`${styles.count} ${phase.tasks.length > 0 && count === phase.tasks.length ? styles.countDone : ''}`}>
                  {count}/{phase.tasks.length}
                </span>
                <IconCaret className={styles.caret} />
              </button>
            )}
            <div className={styles.phaseBody}>
              <div inert={!isOpen}>
                {editing ? (
                  <>
                    {phase.tasks.map((t, j) => (
                      <div key={t.id} className={styles.editRow}>
                        <button type="button" className={styles.editText} onClick={() => edit({ kind: 'task', phase, task: t })}>
                          {t.text}
                        </button>
                        <MoveButtons
                          label={t.text}
                          first={j === 0}
                          last={j === phase.tasks.length - 1}
                          onMove={(dir) => moveTask(phase.id, t.id, dir)}
                        />
                      </div>
                    ))}
                    <button type="button" className={styles.addRow} onClick={() => edit({ kind: 'task', phase, task: null })}>
                      <IconPlus /> 新增待辦
                    </button>
                  </>
                ) : phase.tasks.length === 0 ? (
                  <p className={styles.phaseEmpty}>這個階段還沒有待辦，按右上角「編輯」新增。</p>
                ) : (
                  phase.tasks.map((t) => {
                    const checked = done.has(t.id);
                    return (
                      <button
                        key={t.id}
                        type="button"
                        role="checkbox"
                        aria-checked={checked}
                        className={`${styles.checkRow} ${checked ? styles.done : ''} ${popId === t.id ? styles.pop : ''}`}
                        onClick={(e) => toggle(t.id, e.currentTarget, phase)}
                        onAnimationEnd={() => setPopId(null)}
                      >
                        <span className={styles.check}>
                          <IconCheck />
                        </span>
                        <span className={styles.checkText}>{t.text}</span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </section>
        );
      })}

      {editing && (
        <button type="button" className={`${styles.addPhase} ${styles.popIn}`} onClick={() => edit({ kind: 'phase', phase: null })}>
          <IconPlus /> 新增階段
        </button>
      )}

      {sheet}
    </div>
  );
}

/** 往上／往下移的兩個按鈕 */
function MoveButtons({ label, first, last, onMove }: { label: string; first: boolean; last: boolean; onMove: (dir: -1 | 1) => void }) {
  return (
    <span className={styles.moveBtns}>
      <button type="button" aria-label={`把「${label}」往上移`} disabled={first} onClick={() => onMove(-1)}>
        <IconUp />
      </button>
      <button type="button" aria-label={`把「${label}」往下移`} disabled={last} onClick={() => onMove(1)}>
        <IconDown />
      </button>
    </span>
  );
}
