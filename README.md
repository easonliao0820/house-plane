# 首購存錢

追蹤「上班後存到買房現金」進度的手機網頁 app（PWA）。可以加到手機主畫面，用起來像一般 app。

- **不用登入、沒有後端**：所有資料只存在你手機瀏覽器的 IndexedDB，不會傳到任何伺服器。
- **最常用的動作**：每次存錢按中間的 ＋，快速記一筆。
- 首頁看總進度與預計買房月份；另有紀錄、待辦與願望清單、計畫設定、看屋筆記、房貸試算、每月目標表、匯出／匯入。

技術：Next.js 16（App Router）＋ TypeScript、SCSS、Dexie（IndexedDB）、Vitest。完整需求規格見 [CLAUDE.md](CLAUDE.md)。

---

## 在電腦上執行

需要 Node.js 20.9 以上。

```bash
npm install
npm run dev          # http://localhost:3000
```

| 指令 | 用途 |
|---|---|
| `npm test` | 單元測試（計算邏輯、資料層） |
| `npm run typecheck` | 型別檢查 |
| `npm run lint` | 程式碼檢查 |
| `npm run build` | 正式版建置 |

- 開發模式可以在網址加 `?today=2030-03-15` 模擬今天的日期（正式版無效）。
- 想用同一個 Wi-Fi 的手機連開發伺服器：`npm run dev -- -H 0.0.0.0`，再把電腦的區網 IP 加到 `next.config.ts` 的 `allowedDevOrigins`。
- 不需要任何環境變數或金鑰。

---

## 部署到 Vercel（GitHub ＋ Vercel）

只要做一次，之後每次 push 到 GitHub 的 `main`，Vercel 會自動重新部署。

1. **推到 GitHub**
   - 在 GitHub 建一個新的 repository（例如 `house-plane`），**不要**勾選自動產生 README／.gitignore。
   - 用 Fork（或指令）把這個資料夾加上 remote 並 push：
     ```bash
     git remote add origin https://github.com/<你的帳號>/house-plane.git
     git push -u origin main
     ```
2. **在 Vercel 匯入**
   - 到 [vercel.com](https://vercel.com) 用 GitHub 帳號登入 → **Add New… → Project** → 選 `house-plane` → **Import**。
   - Project Name 填 `house-plane`（網址會是 `house-plane.vercel.app`，名字被用走時 Vercel 會自動加後綴）。
   - Framework 會自動偵測為 Next.js，其他設定都不用改，按 **Deploy**。
3. 部署完成後，用手機打開 Vercel 給的網址，照下一節加到主畫面。

> 只有 https 網址（例如 Vercel）才會啟用離線功能；用 `http://區網IP` 開的開發伺服器不會。

---

## 加到手機主畫面

加到主畫面後，打開不會有網址列、可以離線開啟，而且 **iPhone 的資料才不會被 Safari 自動清掉**（Safari 對一般網站，超過 7 天沒開可能會清除資料）。

**iPhone（Safari）**

1. 用 Safari 打開網址。
2. 點下方的「分享」按鈕（方框加向上箭頭）。
3. 往下找「加入主畫面」→ 右上角「加入」。
4. 之後從主畫面的「首購存錢」圖示打開。

**Android（Chrome）**

- 首頁會出現「加到主畫面」卡片，按按鈕即可；或從右上角選單 ⋮ →「加到主畫面／安裝應用程式」。

> 注意（iPhone）：**從 Safari 開和從主畫面開，是兩份不同的資料。** 如果加到主畫面之前已經在 Safari 裡記過帳，請先在 Safari 版「匯出」，再到主畫面版「匯入」。

---

## 備份與換手機

資料只存在這台裝置上，手機和電腦**不會同步**。請定期備份：

- **匯出**：更多 → 匯出／匯入資料 →「匯出備份檔（JSON）」。檔案包含所有紀錄、計畫設定、待辦、願望清單、看屋筆記。存到雲端硬碟或傳給自己。
- **CSV**：同一頁可以把紀錄匯出成 CSV，用 Excel／Google 試算表看。
- **匯入**：在新裝置選擇之前匯出的 JSON，確認後會**取代**新裝置上目前所有的資料。檔案格式不對時會擋下來，不會動到現有資料。
- **提醒**：超過 30 天沒備份，「更多」分頁的圖示會出現小紅點。

換手機的步驟：舊手機匯出 → 把 JSON 檔傳到新手機 → 新手機打開 app、加到主畫面 → 從主畫面版匯入。

---

## 專案結構

```
app/            頁面（首頁、紀錄、清單、更多與其子頁）、manifest
components/     畫面元件，依頁面分資料夾
lib/plan.ts     所有計算邏輯（純函式，有單元測試）
lib/db.ts       IndexedDB 資料表（Dexie）
lib/repo.ts     所有資料讀寫、匯出／匯入
styles/         設計變數（顏色、間距、動畫）
public/sw.js    離線支援（service worker）
scripts/        產生 app 圖示與 iPhone 啟動畫面
prototype/      最初的 HTML 可點原型
```

## 隱私

- 沒有廣告、追蹤碼或任何分析工具。
- 不會把資料傳到外部伺服器；匯出的檔案只在你的裝置上產生。
- 「建議的 ETF 比例」只是計畫裡的參考數字，不是投資建議。
