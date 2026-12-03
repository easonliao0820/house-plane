'use client';
// 新增／編輯看屋筆記
import { useState } from 'react';
import { useFx } from '@/components/fx/FxProvider';
import Sheet from '@/components/ui/Sheet';
import form from '@/components/record/RecordSheet.module.scss';
import type { HouseRow } from '@/lib/db';
import { fmtDec } from '@/lib/format';
import { pricePerPing } from '@/lib/plan';
import { ValidationError, addHouse, deleteHouse, updateHouse, type HouseInput } from '@/lib/repo';
import styles from './Houses.module.scss';

interface Props {
  /** null = 新增 */
  item: HouseRow | null;
  open: boolean;
  onClose: () => void;
  /** 每次打開都換一個值，讓表單重新建立 */
  formKey: number;
  today: string;
}

export default function HouseSheet({ item, open, onClose, formKey, today }: Props) {
  return (
    <Sheet open={open} onClose={onClose} title={item ? '編輯看屋筆記' : '新增看屋筆記'}>
      <HouseForm key={formKey} item={item} onClose={onClose} today={today} />
    </Sheet>
  );
}

/** 數字欄位：空字串＝沒填；可以有小數點 */
const toNum = (s: string): number | null => {
  const t = s.trim();
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : NaN;
};
const numText = (n: number | null) => (n == null ? '' : String(n));
const onlyDecimal = (s: string) => s.replace(/[^\d.]/g, '');

function HouseForm({ item, onClose, today }: Omit<Props, 'open' | 'formKey'>) {
  const fx = useFx();
  const [name, setName] = useState(item?.name ?? '');
  const [area, setArea] = useState(item?.area ?? '');
  const [visitDate, setVisitDate] = useState(item ? (item.visitDate ?? '') : today);
  const [price, setPrice] = useState(numText(item?.priceWan ?? null));
  const [ping, setPing] = useState(numText(item?.ping ?? null));
  const [age, setAge] = useState(numText(item?.age ?? null));
  const [floor, setFloor] = useState(item?.floor ?? '');
  const [score, setScore] = useState<number | null>(item?.score ?? null);
  const [pros, setPros] = useState(item?.pros ?? '');
  const [cons, setCons] = useState(item?.cons ?? '');
  const [error, setError] = useState('');
  const [confirming, setConfirming] = useState(false);

  const unit = pricePerPing({ priceWan: toNum(price), ping: toNum(ping) });

  const save = async () => {
    const data: HouseInput = {
      name,
      area: area.trim(),
      visitDate: visitDate || null,
      priceWan: toNum(price),
      ping: toNum(ping),
      age: toNum(age),
      floor: floor.trim(),
      score,
      pros: pros.trim(),
      cons: cons.trim(),
    };
    if ([data.priceWan, data.ping, data.age].some((n) => Number.isNaN(n))) return setError('總價、坪數、屋齡請填數字');
    try {
      if (item) await updateHouse(item.id, data);
      else await addHouse(data);
      onClose();
      fx.toast(item ? '已更新' : '記下來了');
    } catch (e) {
      setError(e instanceof ValidationError ? e.message : '儲存失敗，請再試一次');
    }
  };

  return (
    <form
      className={form.form}
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <div className={form.field}>
        <label htmlFor="h-name" className={form.label}>名稱或地址（必填）</label>
        <input
          id="h-name"
          className={form.input}
          placeholder="例如：汐止某社區 8F"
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
          <label htmlFor="h-area" className={form.label}>區域</label>
          <input id="h-area" className={form.input} placeholder="三重、汐止…" value={area} onChange={(e) => setArea(e.target.value)} />
        </div>
        <div className={form.field}>
          <label htmlFor="h-date" className={form.label}>看屋日期</label>
          <input id="h-date" type="date" className={form.input} value={visitDate} onChange={(e) => setVisitDate(e.target.value)} />
        </div>
      </div>

      <div className={form.row2}>
        <div className={form.field}>
          <label htmlFor="h-price" className={form.label}>總價（萬元）</label>
          <input id="h-price" className={`${form.input} ${styles.num}`} inputMode="decimal" value={price} onChange={(e) => setPrice(onlyDecimal(e.target.value))} />
        </div>
        <div className={form.field}>
          <label htmlFor="h-ping" className={form.label}>建坪</label>
          <input id="h-ping" className={`${form.input} ${styles.num}`} inputMode="decimal" value={ping} onChange={(e) => setPing(onlyDecimal(e.target.value))} />
        </div>
      </div>
      <p className={form.hint} aria-live="polite">
        每坪單價：<b>{unit != null && Number.isFinite(unit) ? `${fmtDec(unit)} 萬` : '—'}</b>
      </p>

      <div className={form.row2}>
        <div className={form.field}>
          <label htmlFor="h-age" className={form.label}>屋齡（年）</label>
          <input id="h-age" className={`${form.input} ${styles.num}`} inputMode="decimal" value={age} onChange={(e) => setAge(onlyDecimal(e.target.value))} />
        </div>
        <div className={form.field}>
          <label htmlFor="h-floor" className={form.label}>樓層</label>
          <input id="h-floor" className={form.input} placeholder="8F / 12F" value={floor} onChange={(e) => setFloor(e.target.value)} />
        </div>
      </div>

      <div className={form.field}>
        <span className={form.label} id="h-score">喜歡程度（再按一次可以清除）</span>
        <div className={styles.scorePick} role="radiogroup" aria-labelledby="h-score">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={score === n}
              aria-label={`${n} 分`}
              className={score != null && n <= score ? styles.on : undefined}
              style={{ '--d': `${n * 40}ms` } as React.CSSProperties}
              onClick={() => setScore(score === n ? null : n)}
            >
              {n}
            </button>
          ))}
        </div>
      </div>

      <div className={form.field}>
        <label htmlFor="h-pros" className={form.label}>優點</label>
        <textarea id="h-pros" className={`${form.input} ${styles.area}`} rows={2} placeholder="近捷運、採光好…" value={pros} onChange={(e) => setPros(e.target.value)} />
      </div>
      <div className={form.field}>
        <label htmlFor="h-cons" className={form.label}>缺點</label>
        <textarea id="h-cons" className={`${form.input} ${styles.area}`} rows={2} placeholder="西曬、沒有車位…" value={cons} onChange={(e) => setCons(e.target.value)} />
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
                  await deleteHouse(item.id);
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
