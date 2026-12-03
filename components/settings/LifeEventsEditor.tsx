'use client';
// 計畫設定：規劃（實習、當兵、碩士…），顯示在首頁的倒數進度條上。
// 事件的修改會直接儲存；最後的「上班」節點（名稱、月份）屬於計畫設定，要按下方的「儲存」。
import { useState } from 'react';
import { useFx } from '@/components/fx/FxProvider';
import page from '@/components/ui/Page.module.scss';
import form from '@/components/record/RecordSheet.module.scss';
import { useLifeEvents } from '@/lib/hooks';
import { addLifeEvent, deleteLifeEvent, updateLifeEvent, ValidationError } from '@/lib/repo';
import type { LifeEventRow } from '@/lib/db';
import styles from './Settings.module.scss';

interface Props {
  /** 表單草稿裡的開始上班月份 'YYYY-MM'（和上方「開始上班的月份」是同一個欄位） */
  startMonth: string;
  onStartMonthChange: (v: string) => void;
  startMonthError?: string;
  /** 表單草稿裡「上班」節點的名稱 */
  workName: string;
  onWorkNameChange: (v: string) => void;
  /** 今天 'YYYY-MM-DD'，新增事件時預設這個月 */
  today: string;
  /** 進場動畫順序 */
  index: number;
}

export default function LifeEventsEditor({ startMonth, onStartMonthChange, startMonthError, workName, onWorkNameChange, today, index }: Props) {
  const fx = useFx();
  const events = useLifeEvents();
  const [newId, setNewId] = useState<string | null>(null);

  const add = async () => {
    const row = await addLifeEvent({ name: '新事件', month: today.slice(0, 7) });
    setNewId(row.id);
  };

  const fail = (e: unknown) => fx.toast(e instanceof ValidationError ? e.message : '儲存失敗，請再試一次');

  return (
    <section className={`${page.card} ${page.reveal} ${styles.section}`} style={{ '--i': index } as React.CSSProperties}>
      <h2 className={styles.sectionTitle}>規劃</h2>
      <p className={styles.hint}>顯示在首頁的倒數進度條上。事件改完會直接儲存。</p>

      {events?.length === 0 && <p className={styles.eventEmpty}>還沒有事件，按下方「新增事件」放進實習、當兵或碩士</p>}

      {events?.map((e) => (
        <EventRow key={e.id} event={e} autoFocus={e.id === newId} late={e.month >= startMonth} onError={fail} />
      ))}

      <div className={styles.eventRow}>
        <input
          className={`${form.input} ${styles.eventName} ${styles.workName}`}
          aria-label="上班節點的名稱"
          maxLength={8}
          placeholder="上班"
          value={workName}
          onChange={(e) => onWorkNameChange(e.target.value)}
        />
        <input
          type="month"
          className={`${form.input} ${styles.input}`}
          aria-label="開始上班的月份"
          aria-invalid={Boolean(startMonthError)}
          value={startMonth}
          onChange={(e) => onStartMonthChange(e.target.value)}
        />
        <span />
      </div>
      <p className={styles.hint}>最後一個節點是開始上班（就是上方的開始上班月份），名稱和月份都可以改，改了要按下方的「儲存」。晚於它的事件不會顯示在首頁。</p>

      <button type="button" className={`${form.ghost} ${styles.addEvent}`} onClick={() => add().catch(fail)}>
        ＋ 新增事件
      </button>
    </section>
  );
}

function EventRow({
  event,
  autoFocus,
  late,
  onError,
}: {
  event: LifeEventRow;
  autoFocus: boolean;
  late: boolean;
  onError: (e: unknown) => void;
}) {
  const [name, setName] = useState(event.name);
  const [confirm, setConfirm] = useState(false);

  const saveName = () => {
    if (name.trim() === event.name) return;
    updateLifeEvent(event.id, { name }).catch((e) => {
      setName(event.name); // 不合法就還原
      onError(e);
    });
  };

  if (confirm) {
    return (
      <div className={form.confirm} role="alertdialog" aria-label={`確認刪除${event.name}`}>
        <p>刪除「{event.name}」？</p>
        <div>
          <button type="button" onClick={() => setConfirm(false)}>
            取消
          </button>
          <button type="button" className={form.danger} onClick={() => deleteLifeEvent(event.id).catch(onError)}>
            刪除
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.eventRow}>
      <input
        className={`${form.input} ${styles.eventName}`}
        aria-label="事件名稱"
        maxLength={8}
        value={name}
        autoFocus={autoFocus}
        onFocus={(e) => autoFocus && e.target.select()}
        onChange={(e) => setName(e.target.value)}
        onBlur={saveName}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      />
      <input
        type="month"
        className={`${form.input} ${styles.input}`}
        aria-label={`${event.name}的開始月份`}
        aria-invalid={late}
        value={event.month}
        onChange={(e) => e.target.value && updateLifeEvent(event.id, { month: e.target.value }).catch(onError)}
      />
      <button type="button" className={styles.eventDelete} aria-label={`刪除${event.name}`} onClick={() => setConfirm(true)}>
        ✕
      </button>
    </div>
  );
}
