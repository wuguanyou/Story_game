<div align="center">

# 植心溫室 2.0

**在療養院裡陪伴三位病患，從日常選擇走向不同的故事結局。**

![React 19](https://img.shields.io/badge/React-19-087ea4?logo=react&logoColor=white)
![Vite 6](https://img.shields.io/badge/Vite-6-646cff?logo=vite&logoColor=white)
![Express 5](https://img.shields.io/badge/Express-5-334155?logo=express&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178c6?logo=typescript&logoColor=white)

[快速開始](#快速開始) · [開發進度](#開發進度) · [架構](#架構) · [測試結果](#測試結果) · [交接文件](#交接文件)

</div>

## 開發進度

截至 2026-12-02，`main`（`ad34ea9`）已包含 [PR #68](https://github.com/wuguanyou/Story_game/pull/68)～[PR #77](https://github.com/wuguanyou/Story_game/pull/77)：V2 演出契約（`story.presentations` 與 `createV2PresentationTracker`）、完整 21 天累積式正式劇情 [v2-story.json](backend/stories/v2-story.json)（序章～第 21 天＋滿月危機＋16 人格技能＋6 結局／普通後備＋15 後日談）、獨立待核定候選設定 `acceptanceMidCandidate`，以及溫室正式畫面 V2 整合（#35）。PR #78～#80 另補上真實瀏覽器 E2E 修正，並讓正式畫面不再顯示劇情檔的企劃摘要（`summary`）、隱藏數值與 K／E 代號，狀態面板依企劃 p.7、p.10 只顯示設備警報、不可逆傷害與證據／核心名稱（完整數值改由 [V2 開發測試台](http://127.0.0.1:5173/v2-dev.html) 檢視）。

| 範圍 | main 上可用的成果 |
| --- | --- |
| 首頁與正式版 V2 入口 | 溫室標題畫面支援點擊「開始遊戲 → 進入正式版（V2 後端）」連線完整 21 天規則，亦保留本機示範分支與 `localStorage` 預覽。 |
| V1 後端測試 | AP、換日、病患狀態、深度劇情、第 15 天測試事件與劇情 JSON 驗證。可用 21 天 fixture 走完整個測試流程。 |
| V2 候選流程與正式劇情 | 21 天規則引擎（`acceptance` 基準與待核定 `acceptanceMidCandidate`）；正式累積檔 [v2-story.json](backend/stories/v2-story.json) 已涵蓋序章～第 21 天（45 事件、34 結果演出、17 危機段落、7 結局、15 後日談）；第 15 天兩項 P3（`crisis_alarm` 與人格技能不重複演出）已修復；HTTP 測試覆蓋七條候選結局路線。 |
| 正式交付 | 各幕 `pending` 逐句台詞與正式美術／音效素材、候選規則核定（見[規則決議清單](docs/V2_RULE_DECISION_CHECKLIST.md)）與正式試玩驗收，仍由團隊追蹤。 |

> [!IMPORTANT]
> V2 的 `acceptance` 與 `acceptanceMidCandidate` 均屬待核定之開發／驗收候選設定，不代表團隊正式決議。正式規則以團隊核定後寫入的[決策紀錄](docs/DECISIONS.md)為準。待勾選的差異與候選清單見[規則決議清單](docs/V2_RULE_DECISION_CHECKLIST.md)，各工作包的證據、缺口與相依見[交接清單](docs/NEXT_STEPS.md)。

## 快速開始

使用 Git、npm 與 Node.js **20.19.0 以上**。在專案根目錄開啟 PowerShell。

```powershell
npm ci
$env:V2_CANDIDATE_PROFILE = 'acceptance' # 或選用待核定候選 'acceptanceMidCandidate'
$env:V2_STORY_FILE = (Resolve-Path backend/stories/v2-story.json).Path
$env:GAME_STORY_FILE = (Resolve-Path backend/stories/day-1-21.fixture.json).Path
npm run dev
```

| 入口 | 操作 |
| --- | --- |
| [溫室正式版 V2／本機示範](http://127.0.0.1:5173/) | 拉繩開燈，選「開始遊戲」可選擇「進入正式版（V2 後端）」遊玩完整 21 天規則與 `v2-story.json`，或「進入本機流程預覽」試走本機示範。 |
| [V1 後端測試](http://127.0.0.1:5173/) | 拉繩開燈，開啟「關於遊戲」中的「後端測試模式」，建立新局。一般日用完 AP 後換日，第 15 天選擇「標記第 15 天測試事件完成」。 |
| [V2 開發測試台](http://127.0.0.1:5173/v2-dev.html) | 除錯檢視用：建立新局或送出原始 JSON 指令，試跑路線見[前端串接交接](docs/V2_FRONTEND_INTEGRATION.md)與[V2 劇情指南](docs/V2_STORY_GUIDE.md)。 |
| [API 健康檢查](http://127.0.0.1:3001/api/health) | 確認後端已啟動。 |

以上為本機網址。前端埠以 Vite 終端顯示為準，按 `Ctrl+C` 停止服務。V2 候選設定預設停用。可用 `Remove-Item Env:V2_CANDIDATE_PROFILE, Env:V2_STORY_FILE, Env:GAME_STORY_FILE` 清除以上設定。只需開前端看本機示範時，執行 `npm run dev --workspace frontend`。

## 架構

```mermaid
flowchart LR
    Main["主頁與溫室畫面"] --> Demo["本機示範與 localStorage"]
    Main --> V1Screen["V1 後端測試模式"]
    V1Screen --> V1Client["V1 client"]
    Dev["V2 開發測試台"] --> V2Client["V2 client"]
    V1Client -->|"Vite 代理 /api/games"| V1["V1 引擎與記憶體會話"]
    V2Client -->|"Vite 代理 /api/v2/games"| V2["V2 引擎與記憶體會話"]
    Fixture["V1 劇情 JSON"] --> V1
    Profile["V2 候選設定與內建事件"] --> V2
```

| 層級 | 位置與責任 |
| --- | --- |
| React 19 / Vite 6 | [主程式](frontend/src/App.jsx)管理首頁與模式。[畫面元件](frontend/src/components/)與[素材](frontend/public/assets/)供示範與前端整合。 |
| V1 | [前端 client](frontend/src/api/gameApi.js)經 Vite 的 `/api` 代理呼叫 `/api/games`。[引擎](backend/src/game/)讀取 `GAME_STORY_FILE` 指定的[測試劇情](backend/stories/)。 |
| V2 | [開發測試台](frontend/src/dev/v2/)使用 [V2 client](frontend/src/api/v2GameApi.js)呼叫 `/api/v2/games`。[後端模組](backend/src/v2/)負責候選規則、指令與結算。 |
| Express 5 / TypeScript | [伺服器入口](backend/src/server.js)掛載兩版 API。後端會話保存在記憶體，重啟後清除。 |
| 驗證與協作 | [CI](.github/workflows/ci.yml)在 Ubuntu 與 Windows 執行 Node.js 20.19.0、24 的四組驗證。[團隊文件](docs/)保存規格、決策與交接。 |

正式畫面整合 V2 時可沿用 `createV2Session`。client 處理 revision、指令 ID 與重試，後端回傳的狀態是畫面更新依據。`v2-dev.html` 是 Vite 開發入口，`npm run build` 產出主頁。

## 測試結果

以 `main` `ad34ea9`（PR #75～#77 合併後）實測，四組[合併後 CI](https://github.com/wuguanyou/Story_game/actions/runs/46917127487)（Ubuntu／Windows × Node.js 20.19.0／24）全數通過，並完成本地真實瀏覽器 E2E 試玩驗收（序章→第 1 天→第 2 天、夜間演出與重整不重播）。

| 檢查 | 結果 |
| --- | --- |
| 後端 | **275／275** 通過，涵蓋 V1、V2、第 15 天 `crisis_alarm` 與人格技能互斥、21 天完整 `v2-story.json`（七條結局路線）與 `acceptanceMidCandidate`。 |
| 前端 | **46／46** 通過（Vitest，含溫室正式版 `V2StoryGame.test.jsx` 的企劃摘要不外洩、講者欄不重複標題與狀態面板回歸測試，以及 V1 `BackendGame.test.jsx`）。 |
| 建置與型別 | 前端建置與後端 TypeScript 檢查均通過。 |
| 劇情驗證（6 份） | V1 21 天 fixture 無警告、深度範本含 2 項預期警告；V2 四份劇情檔（完整 21 天 `v2-story.json`、`v2-prologue-day02.json`、`v2-crisis-ending.fixture.json`、`v2-mid-candidate.fixture.json`）均通過，未交付台詞／素材列出 `pending`。 |

```powershell
npm run typecheck --workspace backend
npm test --workspace backend
npm test --workspace frontend
npm run build
npm run story:validate --workspace backend -- ./stories/day-1-21.fixture.json
npm run story:validate --workspace backend -- ./stories/depth.example.json
npm run story:validate:v2 --workspace backend -- ./stories/v2-story.json
npm run story:validate:v2 --workspace backend -- ./stories/v2-prologue-day02.json
npm run story:validate:v2 --workspace backend -- ./stories/v2-crisis-ending.fixture.json
npm run story:validate:v2 --workspace backend -- ./stories/v2-mid-candidate.fixture.json
```

## 交接文件

提案分工的對接窗口為前端黃東友、林乙岑，後端張恩睿、吳冠佑，文本吳冠佑、林乙岑，美術林乙岑。文本細節、評分與角色分工見[原訂分工](docs/TEAM_PLAN.md)，現任負責人與里程碑由 [#37](https://github.com/wuguanyou/Story_game/issues/37) 確認。

| 組員需要查找 | 文件 |
| --- | --- |
| 下一步、工作分工、整合依賴 | [交接清單](docs/NEXT_STEPS.md) · [提案原訂分工](docs/TEAM_PLAN.md) |
| 前端串接與 API | [V2 前端交接](docs/V2_FRONTEND_INTEGRATION.md) · [V2 HTTP API](docs/V2_HTTP_API.md) · [V1 API](docs/BACKEND_GAME_API.md) |
| 劇情製作及驗收 | [V2 劇情指南](docs/V2_STORY_GUIDE.md) · [V1 劇情指南](docs/STORY_GUIDE.md) · [V2 企劃](docs/V2_SPEC.md) · [V2 後端實作](docs/V2_BACKEND_FOUNDATION.md) |
| 正式規則與團隊核定 | [決策紀錄](docs/DECISIONS.md) · [P0/P1 規則決議清單](docs/V2_RULE_DECISION_CHECKLIST.md) · [V2 待決案例](docs/V2_RULES_DECISION_CASES.md) · [遷移盤點](docs/V2_MIGRATION.md) · [課程提案](docs/PROJECT_PROPOSAL.md) |
| 分支、審查、素材 Credits | [協作規範](docs/COLLABORATION.md) · [開發紀錄](docs/DEVLOG.md) |
