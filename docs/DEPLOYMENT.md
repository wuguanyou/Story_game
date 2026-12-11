# 2.0 示範站部署與連線檢查

更新：2026-12-11（台灣時間）。本次依專案負責人的指示更新最新 2.0，保留 2.1 候選獨立試玩。

## 部署來源

- [公開試玩](https://story-game-demo.onrender.com/)
- [Render 服務](https://dashboard.render.com/web/srv-dc5fbnmi0phs73digv00)：My Workspace / story-game-demo，沿用免費方案與新加坡區域。
- 遊戲程式基準：`0ae990196775d482129e5100af64efc43ec4d38c`（main 已合併 #93）；本次其後的文件更新不變更遊戲程式。
- Render 綁定 `deploy/render-demo`。本次將此分支由 `f7d3c65` 快轉至已驗證版本，沒有強制推送；後續 main 更新仍須先驗證，再同步部署分支，才會觸發自動部署。
- 建置：`npm ci && npm run build`；啟動：`npm start`。Express 同源提供首頁、靜態資源及 `/api`，不需要跨來源 API 網址。
- 服務設定與 `render.yaml` 的公開設定一致：`NODE_VERSION=20.19.0`、`GAME_STORY_FILE=stories/day-1-21.fixture.json`、`V2_CANDIDATE_PROFILE=acceptance`、`V2_STORY_FILE=stories/v2-story.json`。保留其他環境變數。
- 2.1 僅存在於程式碼與本機候選入口。公開 API `/api/v21/games` 回傳 404，正式建置不包含 `v21-dev.html`。

## 驗證結果

- main 的 GitHub CI 四組（Ubuntu／Windows，Node 20.19／24）成功。
- 本機 Node 24：後端 324/324、前端 55/55、素材檢查器 5/5、後端型別檢查及前端正式建置通過。
- 本機依部署環境啟動後，health、首頁、JS/CSS、序章選項、行動 AP 5→4、重新讀取 revision/AP 通過；未知 API 回傳 JSON 404。
- Render 部署 `dep-dcdm66k9v7es73a8eja0` 已達 live，對應程式基準 `0ae9901`。線上同樣的 HTTP 檢查通過，JS/CSS 檔名與本機建置一致：`index-DaLOMlIs.js`、`index-DN8w1FJ1.css`。
- 檢查目前整合版本：Git 沒有未合併檔案、沒有衝突標記、`git diff --check` 無錯誤；文件相對路徑檢查未發現失效目標。

本次線上檢查驗證 HTTP 與前後端串接，未重新進行人工瀏覽器視覺驗收或全部 21 天路線驗收；既有全程回歸測試結果保留。

## 尚存事項

- [歷史原型 PR #8](https://github.com/wuguanyou/Story_game/pull/8) 仍與 main 衝突，未合併，不影響目前部署。舊原型取捨由 #7 確認，避免覆蓋現有溫室畫面。
- 素材檢查有一筆既有警告：`/assets/backgrounds/test.PNG` 為 pending 場景的待交付圖。其餘已登記路徑通過；待交付素材與授權仍由團隊處理。
- 遊戲會話在伺服器記憶體中，部署／重啟會清除；同一服務運作期間的讀取不等於永久存檔。免費服務冷啟動時首次載入可能較慢。
- README 原公開網址已改為此次確認的服務網址；其他歷史文件內的舊網址保留為歷史紀錄。
- 2.1 正式規則、正式文本與美術核定及採用版本仍由原 Issues 追蹤，這次不關閉正式全程驗收 Issue。
