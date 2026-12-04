'use client';
// app 外框：頁面內容＋底部分頁列＋中間的「＋ 記一筆」按鈕
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import FxProvider from '@/components/fx/FxProvider';
import { IconCheckSquare, IconHome, IconList, IconMore, IconPlus } from '@/components/icons';
import FirstRunSurvey from '@/components/survey/FirstRunSurvey';
import InstallGate from '@/components/install/InstallGate';
import RecordSheet from '@/components/record/RecordSheet';
import { useBackupStatus } from '@/lib/hooks';
import { RecordSheetContext } from './RecordSheetContext';
import styles from './AppShell.module.scss';

const TABS = [
  { href: '/', label: '首頁', Icon: IconHome },
  { href: '/records', label: '紀錄', Icon: IconList },
  { href: '/list', label: '清單', Icon: IconCheckSquare },
  { href: '/more', label: '更多', Icon: IconMore },
] as const;

const tabIndex = (path: string) => {
  const i = TABS.findIndex((t) => (t.href === '/' ? path === '/' : path.startsWith(t.href)));
  return i < 0 ? 0 : i;
};

export default function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [sheetOpen, setSheetOpen] = useState(false);
  const amountRef = useRef<HTMLInputElement>(null);
  // 頁面在這個區塊裡捲動，整個視窗不捲：iPhone 捲到底回彈時，底部分頁列才不會跟著上下晃
  const scrollerRef = useRef<HTMLDivElement>(null);
  // 正在輸入（鍵盤打開）時隱藏底部分頁列：
  // iPhone 跳出鍵盤會改變畫面高度，固定在底部的分頁列會跟著上下跳
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    const isField = (el: Element | null) =>
      el instanceof HTMLTextAreaElement ||
      el instanceof HTMLSelectElement ||
      (el instanceof HTMLInputElement && !['checkbox', 'radio', 'button', 'submit', 'file', 'range'].includes(el.type));
    const onIn = (e: FocusEvent) => isField(e.target as Element) && setTyping(true);
    // 從一個欄位跳到下一個時會先 focusout 再 focusin，稍等一下再判斷，分頁列才不會閃
    const onOut = () => setTimeout(() => setTyping(isField(document.activeElement)), 60);
    document.addEventListener('focusin', onIn);
    document.addEventListener('focusout', onOut);
    return () => {
      document.removeEventListener('focusin', onIn);
      document.removeEventListener('focusout', onOut);
    };
  }, []);

  useEffect(() => {
    // 換頁時回到最上面（原本由瀏覽器處理整頁捲動，現在要自己做）
    scrollerRef.current?.scrollTo(0, 0);
  }, [pathname]);
  // 超過 30 天沒備份：「更多」分頁圖示上顯示小紅點
  const remindBackup = Boolean(useBackupStatus()?.remind);

  // 切換分頁時，依左右方向決定滑入方向（在 render 時比較上一次的路徑）
  const current = tabIndex(pathname);
  const [nav, setNav] = useState({ path: pathname, index: current, dir: 0 });
  if (nav.path !== pathname) {
    // 不同分頁：依左右位置；同一個分頁裡（例如 更多 → 計畫設定）：進入子頁從右邊滑入，返回從左邊
    const dir = current !== nav.index ? (current > nav.index ? 1 : -1) : pathname.length > nav.path.length ? 1 : -1;
    setNav({ path: pathname, index: current, dir });
  }

  // 先同步打開（拿掉 inert），再立刻 focus，iPhone 才會跳出數字鍵盤
  const showSheet = useCallback(() => {
    flushSync(() => setSheetOpen(true));
    amountRef.current?.focus({ preventScroll: true });
  }, []);
  const openSheet = () => (sheetOpen ? setSheetOpen(false) : showSheet());
  const closeSheet = useCallback(() => {
    setSheetOpen(false);
    amountRef.current?.blur();
  }, []);

  return (
    <FxProvider>
      <RecordSheetContext.Provider value={showSheet}>
      <div ref={scrollerRef} className={styles.scroller}>
      <div className={styles.app}>
        <main
          key={pathname}
          className={`${styles.page} ${nav.dir > 0 ? styles.fromRight : nav.dir < 0 ? styles.fromLeft : ''}`}
        >
          {children}
        </main>
      </div>
      </div>
      </RecordSheetContext.Provider>

      <nav className={`${styles.tabbar} ${typing || sheetOpen ? styles.tabbarHidden : ''}`} aria-label="主要分頁">
        {TABS.slice(0, 2).map((t, i) => (
          <TabLink key={t.href} {...t} active={current === i} />
        ))}
        <button
          type="button"
          className={`${styles.fab} ${sheetOpen ? styles.fabOpen : ''}`}
          aria-label={sheetOpen ? '關閉' : '記一筆'}
          aria-expanded={sheetOpen}
          onClick={openSheet}
        >
          <IconPlus />
        </button>
        {TABS.slice(2).map((t, i) => (
          <TabLink key={t.href} {...t} active={current === i + 2} dot={t.href === '/more' && remindBackup} />
        ))}
      </nav>

      <RecordSheet open={sheetOpen} onClose={closeSheet} inputRef={amountRef} />
      <FirstRunSurvey />
      <InstallGate />
    </FxProvider>
  );
}

function TabLink({ href, label, Icon, active, dot }: (typeof TABS)[number] & { active: boolean; dot?: boolean }) {
  return (
    <Link href={href} className={`${styles.tab} ${active ? styles.active : ''}`} aria-current={active ? 'page' : undefined}>
      <span className={styles.iconWrap}>
        <Icon />
        {dot && <i className={styles.dot} />}
      </span>
      {label}
      {dot && <span className={styles.srOnly}>（該備份了）</span>}
    </Link>
  );
}
