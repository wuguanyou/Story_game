<div align="center">

# 植心溫室

**在療養院裡陪伴三位病患，從日常選擇走向不同的故事結局。**

![React 19](https://img.shields.io/badge/React-19-087ea4?logo=react&logoColor=white)
![Vite 6](https://img.shields.io/badge/Vite-6-646cff?logo=vite&logoColor=white)
![Express 5](https://img.shields.io/badge/Express-5-334155?logo=express&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178c6?logo=typescript&logoColor=white)

[快速開始](#快速開始) · [目前版本](#目前版本) · [架構](#架構) · [測試結果](#測試結果) · [交接文件](#交接文件)

</div>

## 目前版本

**期末報告：2026-12-21；作業繳交版以 `main` 為準。** 目前為 **2.1 七天試玩版**。12/17 已匯入同學完成版主線，12/19–12/20 擴充至 37 個事件、260 句台詞，加入照護風格分析、三種互動小遊戲及片頭序章。數值與結局門檻仍採試玩規則，擴充台詞、人格計分與素材對照仍待團隊確認。12/21 [PR #104](https://github.com/wuguanyou/Story_game/pull/104) 再加入 Good／Normal／Bad 三張結局 CG。[劇情擴充與計分規格](docs/STORY_EXPANSION_2026-12-19.md)。

| 版本 | 位置 | 狀態 |
| --- | --- | --- |
| 2.0（21 天候選） | 歷史參考入口 `?version=2.0` | 舊引擎與存檔保留，首頁預設不再進入此版本 |
| 2.1（7 天試玩） | `main`；Render 服務 `Story_game` | 七天主線、病房探索、照護回饋、三種結局、人格分析、小遊戲與序章已整合；數值仍為試玩規則 |
| 正式期末展示 | [#37](https://github.com/wuguanyou/Story_game/issues/37) | 待核定版本、文本、評分及美術；整合與正式試玩未完成 |

[公開試玩（2.1 七天版）](https://story-game-fhjk.onrender.com/) · [部署與連線檢查](docs/DEPLOYMENT.md) · [2.1 精簡版草案](https://docs.google.com/document/d/1RkgPCrzp30jZFTjfqep-FQwj-KWUxV3ju1Rpe-djOmY/edit?tab=t.q88tbmalbzni) · [2.1 本機試玩說明](docs/V21_LOCAL_PREVIEW.md)

遊玩流程：每日主線 → 2.5D 走廊點選房門 → 房內照護／核心事件 → 返回走廊結束今日。西側有 101／102 病房，轉角後可到 103 病房與設備室。走動不扣 AP，救援順序依後端開放。[房間與功能配置](docs/WARD_EXPLORATION.md) · [六張可編輯 SVG 草圖](frontend/public/assets/ward-sketches/)

> [!IMPORTANT]
> 2.0 的 `acceptance`／`acceptanceMidCandidate` 與 2.1 的合成規則均不代表正式核定。現有會話保存在記憶體，服務重啟／部署會清除；免費主機可能冷啟動。公開服務的程式基準及檢查結果見[部署紀錄](docs/DEPLOYMENT.md)。正式版本切換前不得以合成測試結果代替正式驗收。

## 開發進度

- **main／2.0**：[PR #86](https://github.com/wuguanyou/Story_game/pull/86) 調查與證據候選流程、[PR #87](https://github.com/wuguanyou/Story_game/pull/87) 九張立繪、[PR #88](https://github.com/wuguanyou/Story_game/pull/88) Render、[PR #89](https://github.com/wuguanyou/Story_game/pull/89) 主選單續玩、[PR #90](https://github.com/wuguanyou/Story_game/pull/90) 並行與素材、[PR #91](https://github.com/wuguanyou/Story_game/pull/91) 同步鎖定均已合併。
- **2.1 試玩**：PR #93／#95 已合併，12/17 匯入同學劇本；#97–#104 已合併，全部 37 個事件有台詞，並新增三種互動、人格分析、序章。評分映射、AP／數值及結局規則仍待核定。
- **結案前規劃（未全部完成）**：不再增加非必要功能。先確認 [#37](https://github.com/wuguanyou/Story_game/issues/37) 分工與採用版本，完成 #24–#29、#31/#34 交付，再由 #33、#35、#36 整合驗收。

## 專案管理

**2026-12-29 隨作業繳交結案**：其餘 14 張 Issue 與舊原型 PR #8 已關閉；評分規則、音效與素材授權等未核定項目註記於各 Issue 留言，需要時可重新開啟。下表為結案前的最後狀態。

2026-12-09 盤點：25 張 Issue，14 開放、11 結案。原 Issue 編號、狀態標籤及歷史紀錄保留；新版待辦已置頂。5 張 P0 為文本、危機、MBTI、AP、結局。現任負責人及交付期限由團隊確認。

| Issue | 工作 | 優先 | 狀態 | 對接職能 |
| --- | --- | --- | --- | --- |
| [#37](https://github.com/wuguanyou/Story_game/issues/37) | 分工、採用版本及交付日期 | P2 | 可開始 | 專案協調 |
| [#24](https://github.com/wuguanyou/Story_game/issues/24) | 七天正式文本與選項 | P0 | 進行中 | 文本／角色 |
| [#25](https://github.com/wuguanyou/Story_game/issues/25) | 滿月危機與救援結算 | P0 | 等待核定 | 評分／文本／後端 |
| [#26](https://github.com/wuguanyou/Story_game/issues/26) | 核心事件與解鎖 | P1 | 等待核定 | 評分／文本／後端 |
| [#27](https://github.com/wuguanyou/Story_game/issues/27) | MBTI 計分與人格分析 | P0 | 等待核定 | 評分／文本／後端／前端 |
| [#28](https://github.com/wuguanyou/Story_game/issues/28) | AP、病患數值與每日結算 | P0 | 等待核定 | 評分／文本／後端 |
| [#29](https://github.com/wuguanyou/Story_game/issues/29) | 三結局與最終報告 | P0 | 等待核定 | 評分／文本／後端／前端 |
| [#30](https://github.com/wuguanyou/Story_game/issues/30) | 續玩與持久化範圍 | P2 | 等待核定 | 前後端 |
| [#7](https://github.com/wuguanyou/Story_game/issues/7) | 正式畫面採用 | P1 | 可開始 | 前端 |
| [#31](https://github.com/wuguanyou/Story_game/issues/31) | 素材規格及授權 | P1 | 可開始 | 美術／前端／文本 |
| [#34](https://github.com/wuguanyou/Story_game/issues/34) | 正式美術及音效 | P1 | 受阻擋 | 美術／前端 |
| [#33](https://github.com/wuguanyou/Story_game/issues/33) | 正式資料包匯入 | P1 | 受阻擋 | 文本／後端 |
| [#35](https://github.com/wuguanyou/Story_game/issues/35) | 正式前後端整合 | P1 | 受阻擋 | 前後端 |
| [#36](https://github.com/wuguanyou/Story_game/issues/36) | 正式全程驗收及部署 | P1 | 受阻擋 | 全組 |

[開放 Issues](https://github.com/wuguanyou/Story_game/issues?q=is%3Aissue+is%3Aopen) · [P0](https://github.com/wuguanyou/Story_game/issues?q=is%3Aissue+is%3Aopen+label%3A%22priority%3A+P0%22) · [待核定](https://github.com/wuguanyou/Story_game/issues?q=is%3Aissue+is%3Aopen+label%3A%22status%3A+awaiting-decision%22) · [交接清單](docs/NEXT_STEPS.md)

## 快速開始

使用 Git、npm 與 Node.js **20.19.0 以上**。在專案根目錄開啟 PowerShell。

```powershell
npm ci
$env:V21_BUNDLE_FILE = (Resolve-Path backend/stories/v21-demo.json).Path
$env:V2_CANDIDATE_PROFILE = 'acceptance' # 或選用待核定候選 'acceptanceMidCandidate'
$env:V2_STORY_FILE = (Resolve-Path backend/stories/v2-story.json).Path
$env:GAME_STORY_FILE = (Resolve-Path backend/stories/day-1-21.fixture.json).Path
npm run dev
```

| 入口 | 操作 |
| --- | --- |
| [溫室 2.1 七天版／本機示範](http://127.0.0.1:5173/) | 拉繩開燈 → 開始遊戲 → 開始七天療程。本機流程預覽與後端測試入口需在網址加上 `?dev=1`。舊 21 天入口請加上 `?version=2.0`。 |
| [V1 後端測試](http://127.0.0.1:5173/) | 網址加上 `?dev=1`，拉繩開燈，開啟「關於遊戲」中的「後端測試模式」，建立新局。一般日用完 AP 後換日，第 15 天選擇「標記第 15 天測試事件完成」。 |
| [V2 開發測試台](http://127.0.0.1:5173/v2-dev.html) | 除錯檢視用：建立新局或送出原始 JSON 指令，試跑路線見[前端串接交接](docs/V2_FRONTEND_INTEGRATION.md)與[V2 劇情指南](docs/V2_STORY_GUIDE.md)。 |
| [API 健康檢查](http://127.0.0.1:3001/api/health) | 確認後端已啟動。 |

以上為本機網址。前端埠以 Vite 終端顯示為準，按 `Ctrl+C` 停止服務。V2 候選設定預設停用。可用 `Remove-Item Env:V21_BUNDLE_FILE, Env:V2_CANDIDATE_PROFILE, Env:V2_STORY_FILE, Env:GAME_STORY_FILE` 清除以上設定。只需開前端看本機示範時，執行 `npm run dev --workspace frontend`。

[Render Blueprint](render.yaml) 由 Express 提供前端建置與 API；PR #88 已修正 V2 候選設定與劇情檔路徑。本機環境仍按上列方式設定。

### 2.1 開發試玩與正式入口

公開首頁已使用七天引擎。`V21_BUNDLE_FILE` 指向版本化的 JSON 資料包，預設部署資料為 `backend/stories/v21-demo.json`，內容與 `v21-main-20261217.json` 相同，包含同學原稿及擴充內容；評分仍為待核定試玩設定。純開發入口仍依[獨立啟動說明](docs/V21_LOCAL_PREVIEW.md)操作，不包含於正式建置。

## 架構

公開入口使用 `App.jsx` → `V21StoryGame.jsx` → `v21GameApi.js` → `/api/v21/games`，由 `V21_BUNDLE_FILE` 載入七天資料。下圖保留 2.0 的相容架構；各版會話與本機存檔分開。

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

| 歷史驗收基準 | main 2.0（cb822cb） | 2.1 候選（4921095，現已合併） |
| --- | --- | --- |
| CI | [4/4](https://github.com/wuguanyou/Story_game/actions/runs/48106600921) | [4/4](https://github.com/wuguanyou/Story_game/actions/runs/48112487427) |
| 後端 | 304/304 | 324/324 |
| 前端 | 52/52 | 55/55 |
| 素材檢查器 | 5/5 | 5/5 |
| Chrome | 過往 21 天候選驗收，線上重整續玩已驗證 | 三種合成 Day 7 結局（revision 39、36、48），重整與演出驗收 |
| 正式資料／美術／平衡 | 未完成 | 未完成 |

2026-12-11 七天版整合檢查：326 項後端、64 項前端、5 項素材檢查器測試、型別檢查與正式建置通過；素材路徑檢查 12 筆，0 錯誤、1 pending 缺檔警告。本機 Chrome 已由正式首頁走完七天三種合成結局，含手機畫面、Day 6 AP 0、演出確認與重整續玩。線上驗證見部署紀錄。候選的合成測試不證明正式結局可達。完整命令見 [.github/workflows/ci.yml](.github/workflows/ci.yml)。

2026-12-14 展示前回歸（main `0114193`）：後端 326/326、前端 64/64、型別檢查、素材檢查器 5/5、素材路徑 18 筆 0 錯誤／警告、正式建置與正式 Chrome 三路線通過。公開部署曾因缺少 `V21_BUNDLE_FILE` 回報 2.0；已補上設定並重新部署，公開站驗收結果與部署 ID 記於 [DEPLOYMENT](docs/DEPLOYMENT.md)。候選資料預檢仍有 29 個待交付事件、3 個待交付結局及 1 個素材場景待確認；不代表正式內容通過。

2026-12-20 展示前回歸（main `5fe2e99c`）：後端 336/336、前端 86/86、型別檢查、前端建置及 2.1 資料包驗證通過（0 待交付事件、0 待交付結局、85 個待確認素材場景）。本機 Chrome 完成 Good（桌面，revision 47）、Normal（390px，44）、Bad（桌面，56）七天路線。另以 `V21_RELEASE_MINIGAMES=1` 執行互動開啟路線：完成三短一長及剪枝、略過呼吸、重載後同日再次剪枝不重開小遊戲；兩次首次照護各送出一個指令，AP 與 H/T/R 與後端規則一致，正常完成 Normal（revision 46）。此驗收不代表正式評分規則已核定，也未完整驗證呼吸同步率玩法。

2026-12-29 繳交前檢查（main `cb1f8b8`，含 #104 結局 CG）：後端 336/336、前端 86/86、型別檢查、正式建置及素材路徑檢查（18 筆，0 錯誤／警告）通過；[main CI](https://github.com/wuguanyou/Story_game/actions/runs/50755141659) 四組環境均通過。評分規則、音效與素材授權仍未正式核定。

本機互動驗收：依 [`scripts/check-v21-release.mjs`](scripts/check-v21-release.mjs) 的瀏覽器依賴設定，建置後在 PowerShell 執行 `$env:V21_RELEASE_MINIGAMES='1'; node scripts/check-v21-release.mjs`。執行完可用 `Remove-Item Env:V21_RELEASE_MINIGAMES` 恢復一般三路線驗收。Node 26 的前端測試若因內建 `localStorage` 與 jsdom 衝突，可在測試程序使用 `NODE_OPTIONS=--no-experimental-webstorage`，或改用 CI 的 Node 20.19/24。

## 交接文件

| 用途 | 文件 |
| --- | --- |
| 當前工作與分工 | [NEXT_STEPS](docs/NEXT_STEPS.md) · [原提案分工](docs/TEAM_PLAN.md) · [#37](https://github.com/wuguanyou/Story_game/issues/37) |
| 2.1 規格與試玩 | [整合準備](docs/V21_INTEGRATION_READINESS.md) · [候選資料包操作](https://github.com/wuguanyou/Story_game/blob/49210956efc719ddf88bd26c7ee63bcc64e66b83/docs/V21_LOCAL_PREVIEW.md) |
| 決策與開發歷史 | [DECISIONS](docs/DECISIONS.md) · [DEVLOG](docs/DEVLOG.md) |
| 前端與美術 | [素材／對話](docs/README-ART.md) · [協作規範](docs/COLLABORATION.md) |
| 2.0 保留參考 | [V2 企劃](docs/V2_SPEC.md) · [V2 API](docs/V2_HTTP_API.md) · [V2 前端](docs/V2_FRONTEND_INTEGRATION.md) · [V2 劇情](docs/V2_STORY_GUIDE.md) · [V2 規則待決](docs/V2_RULE_DECISION_CHECKLIST.md) |
| 企劃原檔 | [課程提案 PDF](docs/reference/植心溫室_第五組期末專題提案.pdf) · [2.0 完整修訂企劃 PDF](docs/reference/植心溫室_2.0_完整修訂企劃_字體與文字校正版.pdf) |
| 原始框架與提案 | [V1 API](docs/BACKEND_GAME_API.md) · [V1 劇情](docs/STORY_GUIDE.md) · [課程提案](docs/PROJECT_PROPOSAL.md) |

<details>
<summary>舊版開發進度（2026-12-04 前，歷史紀錄）</summary>

## 開發進度

第三批對照企劃 p.4、9、12、14，補上序章寄副本的檔案室限制演出、第 1 天追問西翼後的調查入口、第 7 天警戒達門檻時的葉眠陪同，以及第 12 天交白衡後的當日協助差分。實際曝光後的 W+1 由既有引擎處理，正式觸發時機仍待核定。[第三批驗收紀錄](docs/DEVLOG.md#2026-12-04第三批-v2-調查與證據)

PR #84 已對齊第 8／10 天信任門檻與第 12 天作證結果。第二批補齊企劃 p.7 的平日傷害檢查：夜間忽略與共振結算後，R=100 會記為不可逆傷害，後續仍能照護。Chrome 已從正式 V2 入口走完共生之花與枯萎殆盡兩條路線。[驗收紀錄](docs/DEVLOG.md#2026-12-04第二批-v2-企劃規格對齊)

截至 2026-12-03，`main` 已合併 [PR #79](https://github.com/wuguanyou/Story_game/pull/79)（`9ce3be4`）。V2 正式畫面已串接 21 天候選流程與 [v2-story.json](backend/stories/v2-story.json)，涵蓋序章、滿月危機、16 種人格技能、6 個結局與普通後備、15 個後日談。PR #79 整理事件、演出與紀錄的玩家可見文字，修正重複標題，並讓第 21 天報告使用中文母株處置名稱與劇情結局標題。狀態面板顯示日程、設備警報、不可逆傷害、證據與核心名稱。遊玩中的完整數值可在 [V2 開發測試台](http://127.0.0.1:5173/v2-dev.html) 檢視，第 21 天報告的最終數值欄位仍待 #29 核定。

| 範圍 | 整合分支可用的成果 |
| --- | --- |
| 首頁與正式版 V2 入口 | 溫室標題畫面支援點擊「開始遊戲 → 進入正式版（V2 後端）」連線完整 21 天規則，亦保留本機示範分支與 `localStorage` 預覽。 |
| V1 後端測試 | AP、換日、病患狀態、深度劇情、第 15 天測試事件與劇情 JSON 驗證。可用 21 天 fixture 走完整個測試流程。 |
| V2 候選流程與正式劇情 | [v2-story.json](backend/stories/v2-story.json) 涵蓋序章至第 21 天，含 46 事件、36 結果演出、17 危機段落、7 結局與 15 後日談。兩組候選的七條結局路線均通過 HTTP 回歸。[PR #81](https://github.com/wuguanyou/Story_game/pull/81) 已修正 K2 補做資格與數值，並補上第 15 天夜間結算的數值對照。 |
| V2 立繪與對話 | PR #87 加入九張立繪、同步中央立繪與頭像、序章美術預覽台詞及素材登記指令。詳見[美術與對話指南](docs/README-ART.md)。 |
| 正式交付 | 各幕 `pending` 逐句台詞與正式美術／音效素材、補齊企劃規格缺口與確認未定細節（見[企劃對照清單](docs/V2_RULE_DECISION_CHECKLIST.md)）與正式試玩驗收，仍由團隊追蹤。 |

> [!IMPORTANT]
> V2 的 `acceptance` 與 `acceptanceMidCandidate` 均屬待核定之開發／驗收候選設定，不代表團隊正式決議。明文規格依 2.0 企劃，未定細節的團隊結論記入[決策紀錄](docs/DECISIONS.md)。規格、缺口及待決事項見[企劃對照清單](docs/V2_RULE_DECISION_CHECKLIST.md)，各工作包的證據、缺口與相依見[交接清單](docs/NEXT_STEPS.md)。

</details>
