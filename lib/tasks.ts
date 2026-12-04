// 預設待辦清單（CLAUDE.md 第 7 節）。
// 第一次開啟（或從舊版升級）時複製到本機資料庫的 taskPhases，之後使用者可以自己改；
// 勾選狀態存在 taskDone。預設項目的 id 固定（例如 'y1-2'），舊版的勾選狀態才不會不見。

export interface TaskItem {
  id: string;
  text: string;
}

export interface TaskPhase {
  id: string;
  title: string;
  tasks: TaskItem[];
}

/** 項目文字、階段名稱的字數上限 */
export const TASK_TEXT_MAX = 60;
export const PHASE_TITLE_MAX = 12;

const phase = (id: string, title: string, texts: string[]): TaskPhase => ({
  id,
  title,
  tasks: texts.map((text, i) => ({ id: `${id}-${i + 1}`, text })),
});

// 通用版：不寫死特定地區或金額（地區、金額請到清單裡自己改）
export const TASK_PHASES: TaskPhase[] = [
  phase('grad', '現在到畢業', [
    '辦一張信用卡，每月小額消費並全額準時繳清',
    '不分期、不預借現金、不辦信貸',
    '實習期間每月先存一部分，練習自動轉帳',
  ]),
  phase('army', '服役一年', [
    '退伍時存到上班時的存款目標（含實習存下的錢）',
    '確認服役期間的薪水，每月固定存一部分',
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
    '每季看一次想買區域的實價登錄',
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
    '走路 10 分鐘內到捷運或火車站',
    '有電梯、有管理',
    '格局方正，每個房間都有窗',
    '沒有漏水、壁癌',
    '不是海砂屋、輻射屋、凶宅',
    '問清楚水電管線狀況',
    '查清楚這一區有沒有淹過水',
    '白天晚上各去一次，實際通勤一趟',
  ]),
];

/**
 * 目前所在的階段（依上班第幾個月）。回傳預設階段的 id；
 * 使用者把那個階段刪掉的話，清單就不標「目前」。
 */
export function currentPhaseId(index: number, targetIndex: number | null): string {
  if (index < 1) return 'grad';
  if (targetIndex !== null && index > targetIndex - 12) return 'pre';
  if (index <= 12) return 'y1';
  if (index <= 36) return 'y23';
  return 'y45';
}

/** 把清單裡的項目換位置（往上 -1、往下 +1）；超出範圍就原樣回傳 */
export function moveItem<T>(list: T[], index: number, dir: -1 | 1): T[] {
  const to = index + dir;
  if (index < 0 || index >= list.length || to < 0 || to >= list.length) return list;
  const next = [...list];
  [next[index], next[to]] = [next[to], next[index]];
  return next;
}
