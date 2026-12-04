'use client';
// 清單頁（CLAUDE.md 4.4）：上方切換「待辦｜願望清單」
import { useState, useSyncExternalStore } from 'react';
import { IconPlus } from '@/components/icons';
import Segmented from '@/components/ui/Segmented';
import page from '@/components/ui/Page.module.scss';
import type { WishlistItemRow } from '@/lib/db';
import TodoList from './TodoList';
import WishList from './WishList';
import WishSheet from './WishSheet';
import styles from './List.module.scss';

type Tab = 'todo' | 'wish';
const TAB_KEY = 'list-tab';

// 記住上次看的是哪一個（存在 sessionStorage；伺服器端一律先顯示待辦，避免畫面不一致）
const subscribeTab = (cb: () => void) => {
  window.addEventListener(TAB_KEY, cb);
  return () => window.removeEventListener(TAB_KEY, cb);
};
const readTab = (): Tab => (sessionStorage.getItem(TAB_KEY) === 'wish' ? 'wish' : 'todo');

export default function ListView() {
  const tab = useSyncExternalStore(subscribeTab, readTab, () => 'todo' as Tab);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<WishlistItemRow | null>(null);
  const [formKey, setFormKey] = useState(0);
  // 待辦的編輯模式（切換到願望清單時關掉）
  const [editingTodo, setEditingTodo] = useState(false);

  const switchTab = (t: Tab) => {
    setEditingTodo(false);
    sessionStorage.setItem(TAB_KEY, t);
    window.dispatchEvent(new Event(TAB_KEY));
  };
  const openWish = (w: WishlistItemRow | null) => {
    setEditing(w);
    setFormKey((k) => k + 1);
    setSheetOpen(true);
  };

  return (
    <div>
      <header className={page.head}>
        <div>
          <p className={page.eyebrow}>{tab === 'todo' ? '一步一步來' : '未來的家裡要放什麼'}</p>
          <h1 className={page.title}>清單</h1>
        </div>
        {tab === 'todo' && (
          <button
            type="button"
            className={editingTodo ? page.addBtn : `${page.addBtn} ${styles.editBtn}`}
            aria-pressed={editingTodo}
            onClick={() => setEditingTodo((v) => !v)}
          >
            {editingTodo ? '完成' : '編輯'}
          </button>
        )}
        {tab === 'wish' && (
          <button type="button" className={`${page.addBtn} ${styles.popIn}`} onClick={() => openWish(null)}>
            <IconPlus />
            新增
          </button>
        )}
      </header>

      <Segmented
        label="清單類型"
        value={tab}
        options={[
          { value: 'todo', label: '待辦' },
          { value: 'wish', label: '願望清單' },
        ]}
        onChange={switchTab}
        className={styles.tabs}
      />

      {/* key 讓切換時重新播放進場動畫 */}
      <div key={tab}>{tab === 'todo' ? <TodoList editing={editingTodo} /> : <WishList onEdit={openWish} />}</div>

      <WishSheet item={editing} open={sheetOpen} onClose={() => setSheetOpen(false)} formKey={formKey} />
    </div>
  );
}
