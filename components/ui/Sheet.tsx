'use client';
// 從底部滑出的面板：點背景、按 Esc、往下拖都可以關閉
// 用 portal 掛到 <body>：避免被頁面的 transform 影響定位與層級（例如被底部分頁列蓋住）
import { useEffect, useRef, useSyncExternalStore, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import styles from './Sheet.module.scss';

interface Props {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}

const noop = () => () => {};

export default function Sheet({ open, onClose, title, children }: Props) {
  // 伺服器端沒有 document，先不畫；到瀏覽器端才掛上去
  const isClient = useSyncExternalStore(noop, () => true, () => false);
  const panel = useRef<HTMLDivElement>(null);
  const drag = useRef<{ startY: number; dy: number } | null>(null);

  // Esc 關閉；打開時鎖住背景捲動
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  // 從上方把手往下拖超過 100px 就關閉
  const onPointerDown = (e: React.PointerEvent) => {
    drag.current = { startY: e.clientY, dy: 0 };
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!drag.current || !panel.current) return;
    drag.current.dy = Math.max(0, e.clientY - drag.current.startY);
    panel.current.style.transition = 'none';
    panel.current.style.transform = `translateY(${drag.current.dy}px)`;
  };
  const onPointerUp = () => {
    if (!drag.current || !panel.current) return;
    const { dy } = drag.current;
    drag.current = null;
    panel.current.style.transition = '';
    panel.current.style.transform = '';
    if (dy > 100) onClose();
  };

  if (!isClient) return null;
  return createPortal(
    <>
      <div className={`${styles.backdrop} ${open ? styles.show : ''}`} onClick={onClose} aria-hidden="true" />
      <div
        ref={panel}
        className={`${styles.sheet} ${open ? styles.show : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        inert={!open}
      >
        <div
          className={styles.handleArea}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          <div className={styles.grabber} />
          <h2 className={styles.title}>{title}</h2>
        </div>
        {children}
      </div>
    </>,
    document.body,
  );
}
