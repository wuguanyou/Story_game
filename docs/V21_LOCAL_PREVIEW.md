# 2.1 候選本機試玩

2026-12-11：PR #93 已合併至 main，可在最新 main 使用本文件的候選啟動指令。本文件的獨立開發頁供開發驗收，不包含於 Vite build；公開首頁另由 V21StoryGame 與 server.js 接入相同七天引擎，以 V21_BUNDLE_FILE 載入版本化資料。所有內容皆為合成測試規則；人格目前固定使用測試 fallback，不代表正式選項評分。沒有正式劇情台詞。

從 repo 根目錄安裝依賴（`npm ci`），停止原本使用 3001 / 5173 的開發伺服器。開兩個終端：

```sh
npm run dev:v21 -w backend
```

```sh
npm run dev -w frontend
```

開啟 http://127.0.0.1:5173/v21-dev.html。API 僅監聽本機 127.0.0.1:3001，Vite 既有 /api proxy 轉送到它。不要使用 Render 正式服務設定。建立新局、依序完成每天主線、各角色行動、Day 6 救援與裝置、Day 7 報告。試玩會使用獨立於 2.0 的 localStorage key；後端重啟仍會清空局次。

驗收：七天進度、AP、合法事件、三種測試結局、刷新續玩、演出順序與同步防重送。實際正式文本、選項標籤、數值、人格映射、結局門檻及正式畫面整合另待核定。此頁不是正式 UI。

## 自動化瀏覽器驗收

Ubuntu / Node.js 24 的 CI 使用固定版本 playwright-core，安裝於 runner 暫存目錄，啟動 runner 既有 Chrome 與本機 API / Vite。從畫面按鈕完成三種合成結局；檢查 Day 6 AP、各行動扣點、核心特殊救援、Day 7 報告，以及 Good 路線的重整續玩與選後演出確認。正式 build 不應包含 v21-dev.html。此驗收不會存取公開站，也不增加應用程式的正式依賴。

## 匯入文本／評分交付資料（候選驗收）

不需要修改引擎原始碼。先在 repo 根目錄匯出一份明確標示的**合成範例**，再另存修改；不要把範例初始值、同分 fallback 或結局條件當成核定規格。因 npm workspace 腳本在 backend 執行，範例使用 ../ 指回 repo 根目錄：

```sh
npm run v21:bundle -w backend -- template ../v21-candidate.json
npm run v21:bundle -w backend -- check ../v21-candidate.json
npm run dev:v21 -w backend -- --bundle ../v21-candidate.json
```

template 不覆蓋既有檔案；check 與啟動都會驗證資料。檔案包含 rules（7 天主線、事件及效果）、personality（以 JSON 字串化組合鍵識別選項，null 表示明確不計分）、story（場景、素材及選項文字）、endings（明確條件及重疊優先序）。選項 ID 改變時，須同步調整 story 與 personality。strict/reject 設定下漏配或舊選項映射會直接報錯，不會到遊戲中才卡住。

目前結局 JSON 支援 all/any 巢狀條件、單一病患 H/T/R 的 eq/gte/lte/gt/lt、核心布林及裝置方案；Normal 為未符合 Good/Bad 的候選後備。正式規則若需要平均值或其他條件，待規格核定後擴充，不猜測。check 僅驗證結構與交叉引用，不證明數值平衡、素材檔案實際存在或正式結局可達。外部匯入局仍僅供本機候選驗收。

`check` 也會列出待交付事件、結局及素材場景，並沿用現有 V2 檔案檢查器檢查 frontend/public。標為 ready 的場景缺圖、大小寫不符、空檔或不安全路徑會使指令失敗；pending 場景缺圖仍為警告。檢查通過不代表所有內容已完成，也不證明圖檔可以解碼或其使用授權已確認。
