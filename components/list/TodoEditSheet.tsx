'use client';
// 編輯待辦清單：新增／改名／刪除「階段」或「項目」共用這個面板
import { useState } from 'react';
import { useFx } from '@/components/fx/FxProvider';
import Sheet from '@/components/ui/Sheet';
import form from '@/components/record/RecordSheet.module.scss';
import type { TaskPhaseRow } from '@/lib/db';
import {
  ValidationError,
  addTask,
  addTaskPhase,
  deleteTask,
  deleteTaskPhase,
  renameTaskPhase,
  updateTask,
} from '@/lib/repo';
import { PHASE_TITLE_MAX, TASK_TEXT_MAX, type TaskItem } from '@/lib/tasks';

/** 要編輯什麼：phase / task 為 null 代表新增 */
export type TodoEditTarget =
  | { kind: 'phase'; phase: TaskPhaseRow | null }
  | { kind: 'task'; phase: TaskPhaseRow; task: TaskItem | null };

interface Props {
  target: TodoEditTarget | null;
  open: boolean;
  onClose: () => void;
  /** 每次打開都換一個值，讓表單重新建立 */
  formKey: number;
}

export default function TodoEditSheet({ target, open, onClose, formKey }: Props) {
  const title = !target
    ? ''
    : target.kind === 'phase'
      ? target.phase ? '編輯階段' : '新增階段'
      : target.task ? '編輯待辦' : `新增待辦到「${target.phase.title}」`;
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      {target && <TodoForm key={formKey} target={target} onClose={onClose} />}
    </Sheet>
  );
}

function TodoForm({ target, onClose }: { target: TodoEditTarget; onClose: () => void }) {
  const fx = useFx();
  const isPhase = target.kind === 'phase';
  const existing = isPhase ? target.phase : target.task;
  const [text, setText] = useState(isPhase ? (target.phase?.title ?? '') : (target.task?.text ?? ''));
  const [error, setError] = useState('');
  const [confirming, setConfirming] = useState(false);
  const max = isPhase ? PHASE_TITLE_MAX : TASK_TEXT_MAX;

  const save = async () => {
    try {
      if (target.kind === 'phase') {
        if (target.phase) await renameTaskPhase(target.phase.id, text);
        else await addTaskPhase(text);
      } else if (target.task) await updateTask(target.phase.id, target.task.id, text);
      else await addTask(target.phase.id, text);
      onClose();
      fx.toast(existing ? '已更新' : '已新增');
    } catch (e) {
      setError(e instanceof ValidationError ? e.message : '儲存失敗，請再試一次');
    }
  };

  const remove = async () => {
    if (target.kind === 'phase') await deleteTaskPhase(target.phase!.id);
    else await deleteTask(target.phase.id, target.task!.id);
    onClose();
    fx.toast('已刪除');
  };

  const taskCount = target.kind === 'phase' ? (target.phase?.tasks.length ?? 0) : 0;

  return (
    <form
      className={form.form}
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <div className={form.field}>
        <label htmlFor="todo-text" className={form.label}>
          {isPhase ? `階段名稱（最多 ${max} 個字）` : '要做的事'}
        </label>
        <input
          id="todo-text"
          className={form.input}
          placeholder={isPhase ? '例如：上班第 6 年' : '例如：每月檢查一次信用分數'}
          maxLength={max}
          autoComplete="off"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setError('');
          }}
        />
        {error && <p className={form.error} role="alert">{error}</p>}
      </div>

      <button type="submit" className={form.save}>
        儲存
      </button>

      {existing &&
        (confirming ? (
          <div className={form.confirm} role="alertdialog" aria-label="確認刪除">
            <p>
              {isPhase
                ? `確定要刪除「${target.phase!.title}」嗎？${taskCount > 0 ? `裡面的 ${taskCount} 項待辦也會一起刪除。` : ''}`
                : '確定要刪除這一項嗎？'}
            </p>
            <div>
              <button type="button" onClick={() => setConfirming(false)}>
                取消
              </button>
              <button type="button" className={form.danger} onClick={remove}>
                刪除
              </button>
            </div>
          </div>
        ) : (
          <button type="button" className={`${form.ghost} ${form.negText}`} onClick={() => setConfirming(true)}>
            {isPhase ? '刪除這個階段' : '刪除這一項'}
          </button>
        ))}
    </form>
  );
}
