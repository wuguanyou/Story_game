# 2.1 七天試玩版部署

2026-12-18 上線確認：`eeab2b0` 已正常快轉合併至 `main`。公開入口 `/api/version` 為 2.1／7 天，建立新局的 `story.source` 為 `classmate-seven-day-main-20261217`，首場為 `main-1-arrival`。公開 Chrome 完成桌面 Good／Bad 與 390px 手機 Normal，revision 47／44／56，三種結局、逐句演出與重整續玩通過。驗收截圖存於本機 `output/v21-release-live-20261218/`。當前 Render 連線無權讀取此公開服務的管理狀態（404），此處以上線內容及瀏覽器實測為準，不宣稱已讀取其部署狀態。

首次 GitHub CI 有一項 Linux 瀏覽器腳本在重整後未等房間恢復就判斷走廊按鈕，導致換日等待逾時；已讓腳本等候恢復房間再繼續，保留測試斷言與七天流程。其餘三組平台／Node 測試通過。最新結果以 [CI](https://github.com/wuguanyou/Story_game/actions/workflows/ci.yml) 為準。

2026-12-17：匯入同學七天主線完成版，保留 #95 美術。版本化資料為 `stories/v21-main-20261217.json`；既有 Render 的 `stories/v21-demo.json` 保留為相同內容的相容路徑。22 個事件與三結局已有台詞，15 個常規行動與正式評分仍待補。[劇本對應及重建方法](STORY_IMPORT_2026-12-17.md)。下方 12/14 驗收為更新前紀錄。

本次本機驗證：後端 331/331、正式前端原 68/68 加新增結算確認 2/2（共 70 項）、型別檢查與正式建置通過。正式首頁 Chrome 走完 Good／Normal／Bad 七天路線，revision 47／44／56，Normal 使用 390px 手機；涵蓋逐句演出、實際病歷開啟、核心第二選項、Day 6 依序救援、重整續玩與三結局。工作區另有未追蹤舊原型，其過時首頁測試不納入正式前端結果。

## 目前入口與設定

- [公開試玩](https://story-game-fhjk.onrender.com/)：拉繩開燈 → 開始遊戲 → 進入 2.1 七天版 → 開始七天療程。
- [Render 服務](https://dashboard.render.com/web/srv-dcc2bqkipgvc738nlus0)：`Story_game`，免費方案、新加坡區域，服務目前直接綁定 GitHub `main` 並自動部署。
- 已依展示前驗收結果將 `deploy/render-demo` 正常快轉至 `0114193`，與 `main` 同一 SHA；沒有強制推送。Render 服務仍直接綁定 `main`，此分支快轉不會觸發該服務部署。
- 建置 `npm ci && npm run build`，啟動 `npm start`。Express 同源提供首頁與 `/api/v21/games`，不需跨來源 API 設定。
- `V21_BUNDLE_FILE=stories/v21-demo.json`；路徑相對於 npm workspace 的 `backend/` 啟動目錄。2026-12-14 發現 Render 環境缺少此變數，`/api/version` 因而錯誤回報 2.0；已在保留其餘變數的情況下補設，觸發重新部署。
- `/api/version` 回傳 `version: "2.1"`、`days: 7`。七天資料未設定時回傳 503，無效資料使啟動失敗，不悄悄回退舊版。
- 本次驗證提交 `01141933d081e31109ad8f6e30419cf767320b50`（PR #95）；設定修正部署 ID `dep-dcfmeoutlv9c73e321f0`，Render 狀態 `live`。公開 `/api/health` 回 `ok`、`/api/version` 為 2.1／7 天，建立局回傳 `2.1-candidate`、Day 1。
- 舊版可加 `?version=2.0` 參考。七天 API 與 `greenhouse-v21-*` 存檔獨立，不將 21 天進度當作七天存檔。

## 資料與驗證

- 版本化資料為 `backend/stories/v21-main-20261217.json`，`backend/stories/v21-demo.json` 同步相同內容，供既有部署設定讀取。
- 主線、核心、救援、裝置及三結局已匯入原稿台詞；15 個常規行動仍為 pending。映射沒有計人格分數，ISFJ 為測試 fallback，不代表正式人格分析。核定資料到齊後，以 `v21:bundle check` 驗證，再更新資料檔設定。
- 後端基準 326/326；本次前端 64/64，新增房門權限、走動不送指令、位置恢復與換日重設檢查。正式建置會自動匯出六張 SVG 草圖。
- 本機 Chrome 從正式首頁走完 Good／Normal／Bad 七天路線，revision 39／36／48。包含桌面、390px 手機、Day 6 AP 0、依序救援、三種結局與唯讀報告。
- 重整後從主選單續玩保留遊戲 ID、revision、AP 與演出進度，不重複建立局次。
- 本次展示檢查已用正式 build 的 Chrome 腳本本機及公開站走完桌面 Good／Bad、390px 手機 Normal 三路線（含走廊、病房、立繪、Day 6、Day 7 及 Day 1 重整續玩）。公開 Chrome revision 39／36／48，皆到 Day 7；三條均標示 `ISFJ` 測試 fallback。公開站首次檢查發現缺少 `V21_BUNDLE_FILE`，補設並等部署 live 後重跑，全數通過。
- `scripts/check-v21-release.mjs` 驗證正式 Express build；設定 `V21_RELEASE_URL` 可測試線上站。Playwright 放在外部工具目錄，CI 沿用既有 `V21_BROWSER_DEPS` 與 `V21_CHROME`。
- GitHub CI 包含七天啟動與正式首頁瀏覽器驗收。部署後須確認 Render 為 live，再核對線上版本及流程。

## 保留事項

- 舊 PR #8 衝突不影響本次版本，沒有合併舊原型。
- 遊戲進度在伺服器記憶體，部署／重啟會清除；免費服務可能冷啟動。
- 已實作 2.5D 走廊選房、房內行動、獨立換日操作、病歷／對話紀錄分開與選單同步。[空間與功能交接](WARD_EXPLORATION.md)列出房間、六張 SVG、位置存檔與開放規則。草圖尚非正式美術，七天台詞與評分仍沿用待交付資料。

## 期末展示本機備援

若公開服務無法使用，於已安裝 Node.js 20.19+ 的 Windows 電腦從 repository 根目錄開啟 PowerShell。使用正式 build 及單一 Express 服務，避免依賴外網 API：

```powershell
npm ci
$env:PORT = '3001'
$env:GAME_STORY_FILE = 'stories/day-1-21.fixture.json'
$env:V2_CANDIDATE_PROFILE = 'acceptance'
$env:V2_STORY_FILE = 'stories/v2-story.json'
$env:V21_BUNDLE_FILE = 'stories/v21-demo.json'
npm run build
npm start
```

開啟 `http://127.0.0.1:3001/`，依序選「開始遊戲」→「進入 2.1 七天版」→「開始七天療程」。展示前先確認 `http://127.0.0.1:3001/api/health` 為 `ok`、`/api/version` 為 2.1／7 天。停止服務按 `Ctrl+C`。此備援同樣使用合成規則與測試人格 fallback；勿呈現為正式劇情或正式評分驗收。

## 2026-12-14 展示前部署驗收

- Render 服務程式提交 `0114193`（PR #95）；初始環境缺少 `V21_BUNDLE_FILE`，公開 `/api/version` 曾回報 2.0。已新增 `V21_BUNDLE_FILE=stories/v21-demo.json`，保留 `GAME_STORY_FILE`、`V2_CANDIDATE_PROFILE`、`V2_STORY_FILE` 等其餘變數。部署 `dep-dcfmeoutlv9c73e321f0` 於 2026-12-14 03:50 UTC 達 `live`；公開版本、健康檢查、建局 API 及三條 Chrome 路線均已通過。
- 正式 bundle 預檢：29 個事件、3 個結局仍為 pending，另有 1 個素材場景待確認。這是內容交付阻礙，不阻止標示為合成試玩的技術展示；不得用本次合成結局驗收結案 #24–#36。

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
