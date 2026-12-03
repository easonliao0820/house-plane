'use client';
// 讓頁面裡的按鈕（例如空狀態的 ＋）也能打開「記一筆」面板
import { createContext, useContext } from 'react';

export const RecordSheetContext = createContext<() => void>(() => {});

/** 回傳打開「記一筆」面板的函式 */
export const useOpenRecordSheet = () => useContext(RecordSheetContext);
