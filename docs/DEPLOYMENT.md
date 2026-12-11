# 2.1 七天試玩版部署

2026-12-11 依專案負責人指示，公開入口更新為七天引擎。正式文本、評分與美術交付仍由原 Issues 追蹤。

## 目前入口與設定

- [公開試玩](https://story-game-demo.onrender.com/)：拉繩開燈 → 開始遊戲 → 進入 2.1 七天版 → 開始七天療程。
- [Render 服務](https://dashboard.render.com/web/srv-dc5fbnmi0phs73digv00)：My Workspace / story-game-demo，沿用免費方案、新加坡區域與 `deploy/render-demo` 分支。
- `main` 保存整合版本，部署分支快轉至已驗證版本後自動部署；不強制推送。
- 建置 `npm ci && npm run build`，啟動 `npm start`。Express 同源提供首頁與 `/api/v21/games`，不需跨來源 API 設定。
- 新增 `V21_BUNDLE_FILE=stories/v21-demo.json`；路徑相對於 npm workspace 的 `backend/` 啟動目錄。其餘設定與 `render.yaml` 一致。
- `/api/version` 回傳 `version: "2.1"`、`days: 7`。七天資料未設定時回傳 503，無效資料使啟動失敗，不悄悄回退舊版。
- 七天初版提交 `5c00b2ae441beb9f326dc49a92de7876529c520c`，初版 Render 部署 `dep-dcdmq10ae00c73fe0dtg` 已確認 live。本次房間整合由最新 main 與部署分支更新，請以 Render 最新 live 提交核對。
- 舊版可加 `?version=2.0` 參考。七天 API 與 `greenhouse-v21-*` 存檔獨立，不將 21 天進度當作七天存檔。

## 資料與驗證

- 版本化資料為 `backend/stories/v21-demo.json`，沿用既有七天合成 bundle 的規則，只整理中文選單與結局標題。
- 29 個事件與 3 個結局仍為 pending 台詞；合成映射沒有計人格分數，ISFJ 為測試 fallback，不代表正式人格分析。核定資料到齊後，以 `v21:bundle check` 驗證，再更新資料檔設定。
- 後端基準 326/326；本次前端 64/64，新增房門權限、走動不送指令、位置恢復與換日重設檢查。正式建置會自動匯出六張 SVG 草圖。
- 本機 Chrome 從正式首頁走完 Good／Normal／Bad 七天路線，revision 39／36／48。包含桌面、390px 手機、Day 6 AP 0、依序救援、三種結局與唯讀報告。
- 重整後從主選單續玩保留遊戲 ID、revision、AP 與演出進度，不重複建立局次。
- 線上已核對版本 2.1／7 天，並由公開首頁完成 Good 與手機 Normal 路線及重新整理續玩。瀏覽器使用實際公開 API 送出指令，另讀取同一局狀態核對，避免遠端 Chrome 丟棄 HTTP/2 回應內容造成驗收工具失效。
- `scripts/check-v21-release.mjs` 驗證正式 Express build；設定 `V21_RELEASE_URL` 可測試線上站。Playwright 放在外部工具目錄，CI 沿用既有 `V21_BROWSER_DEPS` 與 `V21_CHROME`。
- GitHub CI 包含七天啟動與正式首頁瀏覽器驗收。部署後須確認 Render 為 live，再核對線上版本及流程。

## 保留事項

- 舊 PR #8 衝突不影響本次版本，沒有合併舊原型。
- 遊戲進度在伺服器記憶體，部署／重啟會清除；免費服務可能冷啟動。
- 已實作 2.5D 走廊選房、房內行動、獨立換日操作、病歷／對話紀錄分開與選單同步。[空間與功能交接](WARD_EXPLORATION.md)列出房間、六張 SVG、位置存檔與開放規則。草圖尚非正式美術，七天台詞與評分仍沿用待交付資料。

<details>
<summary>先前 2.0 部署紀錄（歷史版本，非目前入口）</summary>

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

</details>
