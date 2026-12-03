'use client';
// 願望清單（CLAUDE.md 4.4）：未來家裡想放的東西，依房間分組，和家具預算連動
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFx } from '@/components/fx/FxProvider';
import { IconCheck } from '@/components/icons';
import page from '@/components/ui/Page.module.scss';
import { PRIORITIES, PRIORITY_LABELS, ROOMS, ROOM_LABELS, type Priority, type WishlistItemRow } from '@/lib/db';
import { fmt, prefersReducedMotion } from '@/lib/format';
import { useSettings, useWishlist } from '@/lib/hooks';
import { calcWishBudget, groupWishes } from '@/lib/plan';
import { setWishBought } from '@/lib/repo';
import { useAnimatedNumber } from '@/lib/useAnimatedNumber';
import styles from './List.module.scss';

type Filter = 'all' | Priority;
const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: '全部' },
  ...PRIORITIES.map((p) => ({ value: p, label: PRIORITY_LABELS[p] })),
];

export default function WishList({ onEdit }: { onEdit: (w: WishlistItemRow | null) => void }) {
  const fx = useFx();
  const settings = useSettings();
  const wishes = useWishlist();
  const [filter, setFilter] = useState<Filter>('all');
  const [popId, setPopId] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  // FLIP 動畫：記住每列在變動前的位置，變動後從舊位置滑到新位置
  const before = useRef<Map<string, number> | null>(null);

  const budget = useMemo(() => (settings && wishes ? calcWishBudget(settings, wishes) : null), [settings, wishes]);
  const groups = useMemo(() => (wishes ? groupWishes(wishes, ROOMS, filter) : []), [wishes, filter]);
  const shownTotal = useAnimatedNumber(budget?.total ?? 0, { initialDelay: 200 });
  const shownRatio = useAnimatedNumber(budget?.ratio ?? 0, { initialDelay: 200 });

  useLayoutEffect(() => {
    const prev = before.current;
    before.current = null;
    if (!prev || !listRef.current || prefersReducedMotion()) return;
    listRef.current.querySelectorAll<HTMLElement>('[data-wish-id]').forEach((el) => {
      const old = prev.get(el.dataset.wishId!);
      if (old == null) return;
      const dy = old - el.getBoundingClientRect().top;
      if (dy) el.animate([{ transform: `translateY(${dy}px)` }, { transform: 'translateY(0)' }], { duration: 600, easing: 'cubic-bezier(.34,1.56,.64,1)' });
    });
  }, [wishes]);

  if (!wishes || !budget) return <div className={page.skeleton} aria-busy="true" aria-label="讀取中" />;

  const toggleBought = async (w: WishlistItemRow, el: HTMLElement) => {
    const next = !w.bought;
    setPopId(w.id);
    if (next) {
      fx.confetti(26, el);
      fx.toast(`買到「${w.name}」了！`);
    }
    // 先讓勾勾和劃線動畫跑完，再移到「已買到」的位置
    if (!prefersReducedMotion()) await new Promise((r) => setTimeout(r, 480));
    const map = new Map<string, number>();
    listRef.current?.querySelectorAll<HTMLElement>('[data-wish-id]').forEach((n) => map.set(n.dataset.wishId!, n.getBoundingClientRect().top));
    before.current = map;
    await setWishBought(w.id, next);
  };

  const over = budget.total - budget.budget;

  return (
    <div className={styles.stack}>
      <section className={`${page.card} ${page.reveal}`} style={{ '--i': 2 } as React.CSSProperties}>
        <p className={page.caption}>預估總價 / 家具預算</p>
        <div className={styles.sumRow}>
          <span className={styles.big}>{fmt(shownTotal)}</span>
          <span className={page.caption}>/ {fmt(budget.budget)}</span>
        </div>
        <div className={`${styles.bar} ${over > 0 ? styles.barOver : ''}`}>
          <i style={{ width: `${Math.min(100, Math.max(0, shownRatio * 100))}%` }} />
        </div>
        <p className={`${styles.sumNote} ${over > 0 ? styles.neg : ''}`}>
          {over > 0 ? (
            <>
              超出家具預算 <b>{fmt(over)}</b> 元
            </>
          ) : (
            <>
              還有 <b>{fmt(-over)}</b> 元預算
            </>
          )}
          ・已買到 <b>{budget.boughtCount}</b> 件
        </p>
      </section>

      {wishes.length > 0 && (
        <div className={`${styles.chips} ${page.reveal}`} style={{ '--i': 3 } as React.CSSProperties} role="radiogroup" aria-label="優先度">
          {FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              role="radio"
              aria-checked={filter === f.value}
              className={filter === f.value ? styles.chipOn : undefined}
              onClick={() => setFilter(f.value)}
            >
              {f.label}
            </button>
          ))}
        </div>
      )}

      {groups.length === 0 ? (
        <section className={page.empty}>
          <button type="button" className={page.emptyMark} aria-label="新增想放的東西" onClick={() => onEdit(null)}>
            ＋
          </button>
          {wishes.length === 0 ? '想像一下未來的家，先放進第一樣東西吧' : '這個篩選沒有東西'}
        </section>
      ) : (
        <div ref={listRef} key={filter}>
          {groups.map((g, i) => (
            <section key={g.room} className={`${styles.room} ${page.reveal}`} style={{ '--i': i + 4 } as React.CSSProperties}>
              <h2 className={styles.roomHead}>
                {ROOM_LABELS[g.room as keyof typeof ROOM_LABELS]}
                <span>
                  {g.items.length} 件・{g.items.every((w) => w.bought) ? '已買齊' : fmt(g.subtotal)}
                </span>
              </h2>
              <div className={`${page.card} ${styles.roomCard}`}>
                {g.items.map((w) => (
                  <div key={w.id} data-wish-id={w.id} className={`${styles.wish} ${w.bought ? styles.done : ''} ${popId === w.id ? styles.pop : ''}`} onAnimationEnd={() => setPopId(null)}>
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={w.bought}
                      aria-label={`已買到：${w.name}`}
                      className={styles.check}
                      onClick={(e) => toggleBought(w, e.currentTarget)}
                    >
                      <IconCheck />
                    </button>
                    <button type="button" className={styles.wishBody} onClick={() => onEdit(w)}>
                      <span className={styles.checkText}>{w.name}</span>
                      <span className={`${styles.tag} ${styles[w.priority]}`}>{PRIORITY_LABELS[w.priority]}</span>
                    </button>
                    <span className={styles.price}>{w.price != null ? fmt(w.price) : '—'}</span>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
