// 預設待辦清單（CLAUDE.md 第 7 節）
// 清單內容寫在程式碼裡；使用者的完成狀態存在資料庫 task_done（以 task id 對應）。

export interface TaskPhase {
  id: string;
  title: string;
  tasks: { id: string; text: string }[];
}

const phase = (id: string, title: string, texts: string[]): TaskPhase => ({
  id,
  title,
  tasks: texts.map((text, i) => ({ id: `${id}-${i + 1}`, text })),
});

export const TASK_PHASES: TaskPhase[] = [
  phase('grad', '現在到畢業', [
    '辦一張信用卡，每月小額消費並全額準時繳清',
    '不分期、不預借現金、不辦信貸',
    '實習期間每月先存一部分，練習自動轉帳',
  ]),
  phase('army', '服役一年', [
    '退伍時存到約 19 萬元（含實習存下的錢）',
    '入伍訓練通過，領到專業加給',
    '開一個頭期款專用帳戶',
  ]),
  phase('y1', '上班第 1 年', [
    '設定好薪轉帳戶（確認公司指定哪家銀行）',
    '發薪日自動轉帳到頭期款帳戶',
    '設定 ETF 定期定額',
    '問清楚調薪月份、年終月數、員工持股信託',
  ]),
  phase('y23', '上班第 2–3 年', [
    '每年加薪後調高自動轉帳金額',
    '帶著專案成果找主管談調薪',
    '每季看一次三重、汐止的實價登錄',
  ]),
  phase('y45', '上班第 4–5 年', [
    '假日開始看屋，記在看屋筆記',
    'ETF 開始分批賣出',
    '請薪轉銀行試算可貸額度與利率',
  ]),
  phase('pre', '買房前一年', [
    '頭期款全部換成現金',
    '查有沒有新的首購優惠貸款',
    '鎖定 2～3 間比價後出價',
    '簽約走履約保證，買後保留預備金',
  ]),
  phase('check', '看屋檢查', [
    '走路 10 分鐘內到捷運或台鐵',
    '有電梯、有管理',
    '格局方正，每個房間都有窗',
    '沒有漏水、壁癌',
    '不是海砂屋、輻射屋、凶宅',
    '問清楚水電管線狀況',
    '汐止要查是否淹過水',
    '白天晚上各去一次，實際通勤一趟',
  ]),
];

/**
 * 目前所在的階段（預設展開）。
 * index = 計畫第幾個月（monthIndexOf），targetIndex = 達標月份 N。
 */
export function currentPhaseId(index: number, targetIndex: number | null): string {
  if (index < 1) return 'grad'; // 還沒上班（服役期間由使用者自行展開）
  if (targetIndex !== null && index > targetIndex - 12) return 'pre';
  if (index <= 12) return 'y1';
  if (index <= 36) return 'y23';
  return 'y45';
}
