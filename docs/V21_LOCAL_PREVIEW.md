# 2.1 候選本機試玩

本入口僅在候選分支供開發驗收，沒有進入現行 2.0 的正式 server 或 Vite build。所有內容皆為合成測試規則；人格目前固定使用測試 fallback，不代表正式選項評分。沒有正式劇情台詞。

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
