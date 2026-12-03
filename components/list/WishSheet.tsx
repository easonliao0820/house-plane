'use client';
// 新增／編輯願望清單項目
import { useState } from 'react';
import { useFx } from '@/components/fx/FxProvider';
import { IconLink } from '@/components/icons';
import Segmented from '@/components/ui/Segmented';
import Sheet from '@/components/ui/Sheet';
import form from '@/components/record/RecordSheet.module.scss';
import { PRIORITIES, PRIORITY_LABELS, ROOMS, ROOM_LABELS, type Priority, type Room, type WishlistItemRow } from '@/lib/db';
import { fmt, parseAmount } from '@/lib/format';
import { ValidationError, addWish, deleteWish, updateWish } from '@/lib/repo';
import styles from './List.module.scss';

interface Props {
  /** null = 新增 */
  item: WishlistItemRow | null;
  open: boolean;
  onClose: () => void;
  /** 每次打開都換一個值，讓表單重新建立（新增時清空、編輯時帶入原本的值） */
  formKey: number;
}

export default function WishSheet({ item, open, onClose, formKey }: Props) {
  return (
    <Sheet open={open} onClose={onClose} title={item ? '編輯' : '新增想放的東西'}>
      <WishForm key={formKey} item={item} onClose={onClose} />
    </Sheet>
  );
}

function WishForm({ item, onClose }: Pick<Props, 'item' | 'onClose'>) {
  const fx = useFx();
  const [name, setName] = useState(item?.name ?? '');
  const [room, setRoom] = useState<Room>(item?.room ?? 'living');
  const [priceText, setPriceText] = useState(item?.price != null ? fmt(item.price) : '');
  const [priority, setPriority] = useState<Priority>(item?.priority ?? 'want');
  const [url, setUrl] = useState(item?.url ?? '');
  const [note, setNote] = useState(item?.note ?? '');
  const [error, setError] = useState('');
  const [confirming, setConfirming] = useState(false);

  const save = async () => {
    const data = { name, room, priority, price: priceText ? parseAmount(priceText) : null, url, note };
    try {
      if (item) await updateWish(item.id, data);
      else await addWish(data);
      onClose();
      fx.toast(item ? '已更新' : `「${name.trim()}」放進願望清單了`);
    } catch (e) {
      setError(e instanceof ValidationError ? e.message : '儲存失敗，請再試一次');
    }
  };

  const safeUrl = /^https?:\/\//i.test(url.trim()) ? url.trim() : null;

  return (
    <form
      className={form.form}
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <div className={form.field}>
        <label htmlFor="w-name" className={form.label}>名稱（必填）</label>
        <input
          id="w-name"
          className={form.input}
          placeholder="例如：三人座沙發"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setError('');
          }}
        />
        {error && <p className={form.error} role="alert">{error}</p>}
      </div>

      <div className={form.row2}>
        <div className={form.field}>
          <label htmlFor="w-room" className={form.label}>房間</label>
          <select id="w-room" className={form.input} value={room} onChange={(e) => setRoom(e.target.value as Room)}>
            {ROOMS.map((r) => (
              <option key={r} value={r}>
                {ROOM_LABELS[r]}
              </option>
            ))}
          </select>
        </div>
        <div className={form.field}>
          <label htmlFor="w-price" className={form.label}>預估價格（元）</label>
          <input
            id="w-price"
            className={`${form.input} ${styles.num}`}
            inputMode="numeric"
            placeholder="選填"
            value={priceText}
            onChange={(e) => {
              const v = parseAmount(e.target.value);
              setPriceText(v ? fmt(v) : e.target.value.replace(/[^\d]/g, ''));
            }}
          />
        </div>
      </div>

      <div className={form.field}>
        <span className={form.label}>優先度</span>
        <Segmented
          label="優先度"
          value={priority}
          options={PRIORITIES.map((p) => ({ value: p, label: PRIORITY_LABELS[p] }))}
          onChange={setPriority}
        />
      </div>

      <div className={form.field}>
        <label htmlFor="w-url" className={form.label}>參考連結（選填）</label>
        <input id="w-url" className={form.input} inputMode="url" placeholder="https://" value={url} onChange={(e) => setUrl(e.target.value)} />
        {safeUrl && (
          <a className={styles.openLink} href={safeUrl} target="_blank" rel="noopener noreferrer">
            <IconLink /> 打開連結
          </a>
        )}
      </div>

      <div className={form.field}>
        <label htmlFor="w-note" className={form.label}>備註（選填）</label>
        <input id="w-note" className={form.input} placeholder="尺寸、顏色…" value={note} onChange={(e) => setNote(e.target.value)} />
      </div>

      <button type="submit" className={form.save}>
        儲存
      </button>

      {item &&
        (confirming ? (
          <div className={form.confirm} role="alertdialog" aria-label="確認刪除">
            <p>確定要刪除「{item.name}」嗎？</p>
            <div>
              <button type="button" onClick={() => setConfirming(false)}>
                取消
              </button>
              <button
                type="button"
                className={form.danger}
                onClick={async () => {
                  await deleteWish(item.id);
                  onClose();
                  fx.toast('已刪除');
                }}
              >
                刪除
              </button>
            </div>
          </div>
        ) : (
          <button type="button" className={`${form.ghost} ${form.negText}`} onClick={() => setConfirming(true)}>
            刪除
          </button>
        ))}
    </form>
  );
}
