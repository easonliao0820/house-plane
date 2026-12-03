'use client';
// 看屋筆記（CLAUDE.md 4.5）：記下看過的物件，可以依最新／最喜歡／單價／總價排序
import { useMemo, useState } from 'react';
import { IconPlus } from '@/components/icons';
import SubPageHead from '@/components/ui/SubPage';
import page from '@/components/ui/Page.module.scss';
import type { HouseRow } from '@/lib/db';
import { fmtDec, shortDate } from '@/lib/format';
import { useHouses } from '@/lib/hooks';
import { pricePerPing, sortHouses, type HouseSort } from '@/lib/plan';
import { useToday } from '@/lib/useToday';
import HouseSheet from './HouseSheet';
import styles from './Houses.module.scss';

const SORTS: { value: HouseSort; label: string }[] = [
  { value: 'latest', label: '最新' },
  { value: 'score', label: '最喜歡' },
  { value: 'unitPrice', label: '單價最低' },
  { value: 'price', label: '總價最低' },
];

export default function HousesView() {
  const houses = useHouses();
  const today = useToday();
  const [sort, setSort] = useState<HouseSort>('latest');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<HouseRow | null>(null);
  const [formKey, setFormKey] = useState(0);

  const sorted = useMemo(() => (houses ? sortHouses(houses, sort) : []), [houses, sort]);

  const openSheet = (h: HouseRow | null) => {
    setEditing(h);
    setFormKey((k) => k + 1);
    setSheetOpen(true);
  };

  return (
    <div>
      <SubPageHead
        title="看屋筆記"
        eyebrow={houses ? `看過 ${houses.length} 間` : '記下看過的物件'}
        action={
          <button type="button" className={page.addBtn} onClick={() => openSheet(null)}>
            <IconPlus />
            新增
          </button>
        }
      />

      {!houses ? (
        <div className={page.skeleton} aria-busy="true" aria-label="讀取中" />
      ) : houses.length === 0 ? (
        <section className={page.empty}>
          <button type="button" className={page.emptyMark} aria-label="新增看屋筆記" onClick={() => openSheet(null)}>
            ＋
          </button>
          看過房子後，按「新增」記下價格、坪數和優缺點，之後比較才不會忘
        </section>
      ) : (
        <div className={styles.stack}>
          <div className={`${styles.chips} ${page.reveal}`} style={{ '--i': 1 } as React.CSSProperties} role="radiogroup" aria-label="排序">
            {SORTS.map((s) => (
              <button key={s.value} type="button" role="radio" aria-checked={sort === s.value} className={sort === s.value ? styles.chipOn : undefined} onClick={() => setSort(s.value)}>
                {s.label}
              </button>
            ))}
          </div>

          {/* key 讓換排序時重新播放進場動畫 */}
          <div key={sort} className={styles.stack}>
            {sorted.map((h, i) => (
              <HouseCard key={h.id} house={h} index={i} onOpen={() => openSheet(h)} />
            ))}
          </div>
        </div>
      )}

      {today && <HouseSheet item={editing} open={sheetOpen} onClose={() => setSheetOpen(false)} formKey={formKey} today={today} />}
    </div>
  );
}

function HouseCard({ house: h, index, onOpen }: { house: HouseRow; index: number; onOpen: () => void }) {
  const unit = pricePerPing(h);
  const meta = [h.area, h.visitDate && `${shortDate(h.visitDate)} 看屋`].filter(Boolean).join('・');
  const facts = [h.ping != null && `${fmtDec(h.ping)} 坪`, h.age != null && `屋齡 ${fmtDec(h.age)} 年`, h.floor].filter(Boolean) as string[];

  return (
    <button
      type="button"
      className={`${page.card} ${page.reveal} ${styles.house}`}
      style={{ '--i': Math.min(index, 8) + 2 } as React.CSSProperties}
      onClick={onOpen}
    >
      <div className={styles.houseTop}>
        <div className={styles.houseName}>
          <b>{h.name}</b>
          {meta && <small>{meta}</small>}
        </div>
        {h.score != null && (
          <span className={styles.score} aria-label={`喜歡程度 ${h.score} 分`}>
            {[1, 2, 3, 4, 5].map((n) => (
              <i key={n} className={n <= h.score! ? styles.on : undefined} />
            ))}
          </span>
        )}
      </div>

      <div className={styles.prices}>
        <div>
          <small>總價</small>
          <b>{h.priceWan != null ? `${fmtDec(h.priceWan)} 萬` : '—'}</b>
        </div>
        <div>
          <small>每坪</small>
          <b>{unit != null ? `${fmtDec(unit)} 萬` : '—'}</b>
        </div>
      </div>

      {facts.length > 0 && <p className={styles.facts}>{facts.join('・')}</p>}
      {(h.pros || h.cons) && (
        <div className={styles.notes}>
          {h.pros && (
            <p>
              <span className={styles.plus}>優</span>
              {h.pros}
            </p>
          )}
          {h.cons && (
            <p>
              <span className={styles.minus}>缺</span>
              {h.cons}
            </p>
          )}
        </div>
      )}
    </button>
  );
}
