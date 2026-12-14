# 開發日誌（Developer Log）

> 記錄**里程碑、重大修改、遇到的問題與下一步**即可；小修改請交給 Git commit 和 GitHub Issues。建議每週更新一次，或完成重要功能後更新。

## 2026-12-14｜期末展示前整合檢查

- **基準與 PR**：同步 `main` 至 `0114193`（PR #95 已合併）。#95 新增七張走廊／病房背景、主線預設走廊背景並調整房門座標、病房名牌及立繪顯示；沒有更動七天引擎或 `v21-demo.json`。沒有合併舊原型 PR #8。
- **本機驗收**：後端 326/326、前端 64/64、型別檢查通過；素材測試 5/5、素材路徑 18 筆 0 錯誤／警告、正式 build 通過。Chrome 正式入口桌面 Good／Bad 及 390px 手機 Normal 路線通過，含走廊、房間／設備室、立繪、危機、三種合成結局與 Day 1 重整續玩。合成驗收不代表正式資料驗收。
- **部署修正**：Render 服務綁 `main`，#95 SHA 已 live，但原設定漏了 `V21_BUNDLE_FILE`，公開 API 曾回報 2.0。新增 `stories/v21-demo.json` 後部署 `dep-dcfmeoutlv9c73e321f0` 於 03:50 UTC live；公開版本／健康檢查／建局與 Chrome 桌面 Good／Bad、手機 Normal 均通過。`deploy/render-demo` 已正常快轉至同一 `0114193`，但不是 Render 服務目前綁定分支。
- **交付缺口**：bundle check 列出 29 個待交付事件、3 個待交付結局和 1 個素材場景待確認；正式選項計分、數值與結局判準仍依 #24–#29 組員交付，不自行補值。七張背景已進 repo，但素材來源／授權與更完整的正式場景素材仍待 #31／#34 確認。
- **後續**：依 #33 匯入核定資料、#35 整合正式畫面，再由全組按 #36 重驗及彩排。Issue 保持開啟；沒有把合成測試當成完成條件。

## 2026-12-09｜2.0 基礎維護與 2.1 候選驗收

- main 已合併 #86–#92。#88 修正 Render 啟動；#89 公開站重整後 Day 1 AP4 續玩；#90 多局隔離／重送及素材驗證；#91 指令結果不明時同步鎖定；#92 整合計畫。[main 基準 CI](https://github.com/wuguanyou/Story_game/actions/runs/48106600921) 四組通過，304 後端、52 前端、5 素材測試。
- [#93](https://github.com/wuguanyou/Story_game/pull/93) 以 7 天草案建立獨立引擎、MBTI、API、多段主線、劇情驗證、開發試玩、JSON 匯入及素材預檢。`4921095` [CI](https://github.com/wuguanyou/Story_game/actions/runs/48112487427) 4/4，324 後端、55 前端、5 素材測試。Chrome 158 三種合成結局 Day 7、revision 39／36／48，重整及演出確認通過。
- 2.1 未核定、未合併、未部署；不再擴大候選功能。正式文本／數值／美術及正式 UI 等待交付。
- 重新整理 14 張開放 Issue 的當前工作，保留既有歷史與狀態。下一步依 [NEXT_STEPS](NEXT_STEPS.md) 和 #37 協調。

## 2026-12-08　PR #86 整合 main 與驗收

- 整合 `main`（`f9ce5c8`）。PR #87 的九張立繪、素材登記、對話介面與序章美術預覽台詞，以及 PR #43 的 Express 靜態部署與 Render Blueprint 均已納入。PR #86 的調查、證據及回歸測試保留。
- 後端 302／302、前端 46／46、後端型別檢查、前端正式建置、六份劇情驗證通過。V1 深度範本仍有兩項預期警告，V2 仍列出待交付台詞及素材。素材登記預檢無新增項目，既有 `test-background` 登記缺少圖片。
- Chrome 158.0.8127.108 由 Express 提供的正式建置進入 V2，以 `acceptance` 及 `v2-story.json` 從序章走完七條結局並核對第 21 天報告及三位病患後日談。逐句驗證 A-i、B-i、C-i 中央立繪、左下頭像及對話同步；第 7 天 W=2→3 時備份鎖定，葉眠陪同消耗 0 AP，重整讀檔後備份消耗 1 AP 並取得 E1。
- Render 的 V2 環境變數及 V1 劇情工作目錄問題另案處理。

## 2026-12-04｜第三批 V2 調查與證據

- [PR #85](https://github.com/wuguanyou/Story_game/pull/85) 的最新 head `5561579` 通過四環境 CI，審查無 P0／P1，squash 合併為 `1e10bc3`。第三批從該提交開始，以 25 頁企劃 p.4、9、12、14 與 [PR #82](https://github.com/wuguanyou/Story_game/pull/82) 的清單為依據。
- 寄副本播放提前限制的差分。保存原帶取得 E1，經劇情明確觸發曝光後仍由引擎一次加 W+1，並有對應演出。第 1 天追問西翼後在狀態列出調查入口。第 7 天若 W≥3，玩家可免費請葉眠陪同，當天持續適用於病歷與監視器備份。備份仍扣 1 AP。第 12 天交白衡播放失去當日協助的差分。
- 曝光的自動觸發時機、序章提前限制的實際門檻、西翼入口是否成為第 7 天必要條件，以及第 12 天協助限制的適用指令，均待團隊核定。第 14 天備份資料的成本與產物也待核定。新增演出是開發暫用文字。
- 後端 302 項與前端 46 項通過，型別、前端建置、4 份 V2 劇情資料驗證通過。Chrome 158 以正式入口、`acceptance` 與 `v2-story.json` 驗證七條結局至第 21 天。普通後備路線另驗證序章寄副本、第 1 天調查入口、第 7 天 W=2→3 鎖住備份、陪同後重整再以 1 AP 備份，以及第 12 天失去協助的演出。瀏覽器使用現行候選伺服器設定。

## 2026-12-04｜第二批 V2 企劃規格對齊

- 以 PR #84 合併後的 `main`（`7e4140a`）、25 頁企劃 p.7、16、20 與 [PR #82](https://github.com/wuguanyou/Story_game/pull/82)為基準。一般日（含危機前後與有夜間結算的第 21 天）套用忽略與共振後，R=100 記錄不可逆傷害。第 15 天沿用危機候選的檢查時點，危機快照保留當時結果。玩家可繼續照護，R 降低後傷害仍保留。
- 依附結局的驗收路線定期為夏藤降低 R，避免先命中優先序較高的枯萎結局。後端 300 項、前端 46 項通過。型別、前端建置與 4 份 V2 劇情資料驗證通過。模組與 HTTP 涵蓋六種結局及普通後備。
- Chrome 158 使用正式 V2 入口、`acceptance` 與 `v2-story.json` 走完兩局。忽略赤野的路線在第 8 天狀態仍無傷害，第 9 天狀態顯示有傷害，第 21 天為 04 枯萎殆盡並列赤野長期照護。另一局為 01 共生之花，三人無傷害。兩局均驗證危機演出、報告鎖定與同一後端工作階段內的重整續玩。

## 2026-11-06｜共用框架
- **完成**：建立獨立劇情資料夾、章節範本與編寫指南。
- **目前限制**：只有範例劇情，尚無正式題材、登入、雲端資料庫或角色動畫。
- **待討論**：題材方向、成員分工、主線/支線架構、存檔需求。
- **下一步**：先確認需求與分工，再實作正式功能。

## 2026-11-17｜後端規則測試與前後端 API 串接

- **完成內容**：
  - PR #1（已合併）：補齊後端深度劇情與第 15 天規則的單元測試及 HTTP API 整合測試，涵蓋第 3／4／14／16 天與 49／50／51 門檻邊界、同日多位到期、缺少入口、深度劇情不消耗 AP 並返回原節點、同一病患不重播、第 15 天 MBTI 鎖定與 AP 為 0、強制事件完成前不能換日，以及成功請求以舊 revision 重送回傳 `409 stale_revision`。測試未發現實作違反已確認規則，未修改後端規則。
  - PR #2（已合併）：新增前端 API client（`frontend/src/api/gameApi.js`）與首頁「後端測試模式」（`frontend/src/components/BackendGame.jsx`），可建立遊戲、選擇選項、換日、完成深度劇情，並處理連線失敗、`503 story_unconfigured`、`404 game_not_found`、`409 stale_revision`（重新讀取、不重送）等錯誤。審查後修正：離開畫面或建立新局後，舊請求的回應不再覆蓋目前進度；第 15 天強制事件完成前與第 21 天停用「下一天」按鈕。本機示範模式與 localStorage 存檔保持不變。
- **測試紀錄**（取自 PR #1、PR #2 合併前的測試紀錄，本次文件更新未重新執行）：
  - 後端 `npm test --workspace backend`：32 項通過；`npm run typecheck --workspace backend` 通過。
  - 前端 `npm test --workspace frontend`：11 項回歸測試通過；`npm run build` 通過。
  - 另以 Edge 瀏覽器自動化腳本驗收（腳本未納入專案）：以 `backend/stories/depth.example.json` 完成建立遊戲、扣 AP、換日、第 4 天跨門檻、第 5 天深度劇情並返回原節點。
- **已知限制**：
  - 尚無正式劇情；`depth.example.json` 沒有 `finishCrisis`，遊玩到第 15 天會停住。
  - 多位病患同日到期、跨第 15 天的深度劇情排程、MBTI 同分、第 15 天危機內容與完成條件、結局與評分仍待決定。
  - 後端進度只存在記憶體，尚無永久存檔與帳號；前端正式遊戲畫面與素材尚未製作。
- **相關 PR**：#1、#2
- **下一步**：整理正式劇情資料並確認第 15 天事件規則，再製作正式劇情 JSON 與前端正式畫面；細項見 `docs/NEXT_STEPS.md`。

---

## 2026-11-23～25｜21 天流程、每日入口與劇情驗證

- [PR #10](https://github.com/wuguanyou/Story_game/pull/10) 建立第 1～21 天的後端 HTTP 流程測試，涵蓋第 15 天的測試事件。
- [PR #12](https://github.com/wuguanyou/Story_game/pull/12) 加入劇情可玩性警告。[PR #15](https://github.com/wuguanyou/Story_game/pull/15) 加入每日入口設定，並讓換日觸發的深度劇情結束後返回當天的日常入口。
- [PR #16](https://github.com/wuguanyou/Story_game/pull/16) 改善病患門檻判斷及警告彙整，補上 CLI 與 HTTP 回歸測試。依合併前紀錄，後端 51 項、前端 11 項和後端型別檢查通過。21 天測試資料無警告，深度劇情範本有預期警告，兩者皆退出 0。
- [Issue #17](https://github.com/wuguanyou/Story_game/issues/17) 追蹤第 5 天獨立入口的 HTTP 斷言與跨環境 CLI 測試穩定性。

---

## 2026-11-25｜跨平台 CI 與開發依賴修補

- [PR #20](https://github.com/wuguanyou/Story_game/pull/20) 已合併（`78422e1`）。GitHub Actions 的 Ubuntu、Windows × Node.js 20.19.0、24 四組檢查通過，並完成第 5 天獨立入口的 HTTP 覆蓋及 CLI 測試穩定性改善。Issue #17、#18 已關閉。[Actions 執行紀錄](https://github.com/wuguanyou/Story_game/actions/runs/45576018973)
- [PR #23](https://github.com/wuguanyou/Story_game/pull/23) 已合併（`0608e3b`）。Vitest 與 `@vitest/mocker` 升至 `4.1.12`，移除 `tinypool`。完整依賴稽核從三項降為零項，正式依賴稽核維持零項；四組 CI 均通過。[Actions 執行紀錄](https://github.com/wuguanyou/Story_game/actions/runs/45581378292) · [已關閉的安全性 Issue #21](https://github.com/wuguanyou/Story_game/issues/21)

---

## 新紀錄範本（複製下方）

### YYYY-MM-DD｜功能或里程碑名稱
- **負責人**：
- **完成內容**：
- **遇到的問題／處理方式**：
- **相關 Issue / PR**：
- **下一步**：

### **2026-11-23｜完成 Greenhouse 遊戲標題畫面（Title Screen）**
- **負責人**：黃東友
- **完成內容**：新增 `greenhouse` 資料夾，完成遊戲標題畫面（Title Screen）的初步設計與實作，並調整及修改部分 `App.jsx` 與 `styles.css` 程式碼，以整合及改善前端介面。
- **遇到的問題／處理方式**：
  1. `frontend/public/assets/backgrounds` 中的圖片素材無法透過 `TitleScreen.jsx` 原本的 `import` 方式正常載入。改以 `<img>` 標籤搭配圖片路徑引用素材，解決圖片載入問題。
  2. `test-skull.png` 無法正常作為按鈕使用。透過在 `TitleScreen.jsx` 中加入按鈕相關程式碼，並搭配 `title-screen.css` 設定按鈕樣式及功能，完成按鈕的整合。
- **相關 Issue / PR**：圖片素材著作權問題。標題畫面使用的部分素材主要是透過 Photoshop 或 Photopea 修改其他創作者的原始作品而製作，後續需進一步確認素材使用權及著作權相關規範。
- **下一步**：後續將再討論開發方向，可能包括建立圖片素材的 Credits／來源標註機制，以降低著作權風險，或進一步開發遊戲內部場景（Scenes）的介面與功能。

## 2026-11-30｜V2 候選流程與組員交接

- **實作**　PR #53、#55～#62 建立 V2 引擎；PR #64 補狀態及指令一致性；PR #65 提供候選 HTTP API；PR #66 交付 client 與獨立測試台。
- **驗收**　PR #63 建立 21 天技術基準；HTTP 重播六個編號結局與普通後備，前端 client 以真實 HTTP 重播其中三條。main `c0f4b0f` 的後端 246 項、前端 35 項、建置和型別檢查通過，深度 fixture 保留兩項預期警告。
- **正式交付**　候選規則核定、正式劇情與素材、正式畫面串接及正式遊戲試玩由既有 Issues 追蹤。[交接清單](NEXT_STEPS.md)
- **公開部署前**　本輪未執行 HawkScan、完整安全性審查或部署環境負載測試。V1、V2 各使用程序記憶體保存遊戲，預設上限各 100 局，達上限拒絕建局，重啟清除。部署前需確認工作階段回收、容量、濫用防護及正式部署設定。[API 契約](V2_HTTP_API.md) · [部署 PR #43](https://github.com/wuguanyou/Story_game/pull/43)

---

## 2026-12-02｜V2 演出契約、序章～第 14 天正式劇情與中盤候選修正

- **完成內容**：
  - [PR #68](https://github.com/wuguanyou/Story_game/pull/68)、[PR #69](https://github.com/wuguanyou/Story_game/pull/69)：補齊團隊交接文件與 `availableCommands` 合法指令清單。
  - [PR #70](https://github.com/wuguanyou/Story_game/pull/70)、[PR #71](https://github.com/wuguanyou/Story_game/pull/71)：建立 V2 劇情載入／驗證器、選後與引擎結果統一演出佇列 `story.presentations` 及前端 `createV2PresentationTracker`，確保重整、冪等重送與跨分頁不重播、不漏播。
  - [PR #72](https://github.com/wuguanyou/Story_game/pull/72)、[PR #73](https://github.com/wuguanyou/Story_game/pull/73)：依《植心溫室 2.0》正式企劃 PDF（pp. 4、7、9～15、21）累積整合**序章至第 14 天**劇情至 `backend/stories/v2-story.json`。
  - [PR #74](https://github.com/wuguanyou/Story_game/pull/74)：新增獨立待核定候選設定 `acceptanceMidCandidate`（第 10～14 天 0 AP 補信任事件、`k2MakeupRequiresPractice: false`、`coreMakeupWindow: "afterMainDay"`、`trustGateScope: "wholeEvent"`），並與 `v2-story.json` 完成整合驗證；原有 `acceptance` 基準保持不變。
- **測試紀錄**（`main db6d9fb` 合併後四組 CI [46894570441](https://github.com/wuguanyou/Story_game/actions/runs/46894570441) 全數通過）：
  - 後端 `273/273`、前端 `40/40`、後端 TypeScript 型別檢查與前端建置通過，2 份 V1 劇情與 4 份 V2 劇情檔驗證通過。
- **已知保留項（待後續處理／核定）**：
  - 盤點正式企劃與引擎差異。待決事項見 [V2 劇情指南](V2_STORY_GUIDE.md)，K2 補做修正見下方 PR #81 紀錄。
  - 團隊 P0／P1 規則核定（見 [P0/P1 規則決議清單](V2_RULE_DECISION_CHECKLIST.md)）、逐鏡正式台詞與正式美術／音效素材交付。

---

## 2026-12-02｜第 15～21 天正式劇情整合、溫室 V2 正式畫面與真實瀏覽器 E2E 驗收

- **完成內容**：
  - [PR #75](https://github.com/wuguanyou/Story_game/pull/75)：清理 31 條本機與 29 條遠端歷史已合併分支、移除空殘留目錄，同步文件並建立 [P0/P1 規則決議清單](V2_RULE_DECISION_CHECKLIST.md)。
  - [PR #76](https://github.com/wuguanyou/Story_game/pull/76)：完成《植心溫室 2.0》第 15～21 天、16 種人格技能、危機專用區塊、6 結局＋普通後備與 15 後日談整合至 `backend/stories/v2-story.json`，並修復兩項第 15 天 P3（禁止 `personalitySkill` `afterScenes` 重複演出，新增第 14→15 天換日 `crisis_alarm`）。
  - [PR #77](https://github.com/wuguanyou/Story_game/pull/77)：完成溫室正式版 V2 畫面 `V2StoryGame`（零規則、單次演出播放、防連點、`stale_revision` 處理、危機與報告唯讀介面），保留本機預覽與 V1 後端測試模式。
  - [PR #79](https://github.com/wuguanyou/Story_game/pull/79)（含已併入的 [PR #80](https://github.com/wuguanyou/Story_game/pull/80)）：講者欄退回事件標題時不重複顯示標籤；場景無逐句台詞時顯示「（本段正式台詞製作中）」，正式畫面、紀錄與結局頁不再顯示企劃摘要；依企劃 p.6、p.7、p.20 把玩家可見的標題、選項與場景名稱改為核心名稱與中文方案名，拿掉數值門檻與「待核定候選」字樣；狀態面板依企劃 p.7、p.10 改為只顯示設備警報、不可逆傷害與證據／核心名稱；修正「過度承諾」按鈕的指令 ID（`overpromise`）。
- **驗證與 E2E 紀錄**（`main ad34ea9` 合併後四組 CI [46917127487](https://github.com/wuguanyou/Story_game/actions/runs/46917127487) 全數通過）：
  - 後端 `275/275`、前端 `45/45`（PR #79／#80 後為 `46/46`）、型別檢查／建置／6 份劇情驗證（完整 21 天 `v2-story.json`）全數通過。
  - 啟動本地前後端（`V2_CANDIDATE_PROFILE=acceptance` + `v2-story.json`）執行真實瀏覽器 E2E 驗收：通過點亮溫室、進入正式版 V2、序章選「保存錄影帶」取得 `E1`、第 1 天入院考核、耗盡 5 AP 換日至第 2 天並單次播放 `night_day1`、重整與載入不重播驗證（Console Error 與 API 失敗均為 0），並修正瀏覽器檢查發現的演目標籤排版與歷史紀錄即時更新問題。

## 2026-12-03｜PR #79 審查與 V2 第 1～21 天瀏覽器驗收

### 已完成

- 同步 `main` 至 `385f4b5`，審查 [PR #79](https://github.com/wuguanyou/Story_game/pull/79) 的 `d6986dc` 完整差異。劇情 JSON 調整呈現文字，指令與規則維持原樣。[四組 CI](https://github.com/wuguanyou/Story_game/actions/runs/46934658618) 全綠。本機後端 275/275、前端 46/46、後端型別檢查、前端正式建置、六份劇情驗證與差異檢查通過。V1 深度範本保留既有兩項警告，V2 驗證器列出待交付台詞與素材。
- 以 Chrome 158、首頁「進入正式版（V2 後端）」、本機 Express 及 `acceptance` 載入 `backend/stories/v2-story.json`。三條路線從序章開始，依畫面選項及行動按鈕逐日操作，共送出 390 個成功指令。每次比對後端回應的日期、revision 和演出來源，逐段播完再繼續。

| 路線 | 第 10～21 天重點 | 第 21 天結果 |
| --- | --- | --- |
| 核心補做（131 指令） | 第 9 天選「安排獨處任務」並補做沈霧。第 10 天確認未達信任門檻時赤野補做不可用，兩次聆聽回憶後入口出現，留至第 14 天與夏藤一同補做。三次補做各扣 1 AP 且成功後入口消失。第 11 天童年閃回、第 13 天補查設備圖及白衡身世演出各驗證一次。第 14 天準備隔離，完成第 15 天危機，續行第 16～21 天。 | 普通康復／留院觀察，revision 131 |
| 三人照護（131 指令） | 第 10 天寫信、第 11 天追查電源、第 12 天請葉眠作證、第 13 天備份母株紀錄、第 14 天準備隔離與預約外援。第 15 天完成三人救援並關閉裝置，第 16～21 天逐日照護、告別與提交。 | 01 共生之花，revision 131 |
| 長期忽略赤野（128 指令） | 第 15 天對沈霧等待、對夏藤接受依附、對赤野鎮靜處置，再關閉裝置。完成危機後可進第 16 天，走完日常照護及報告。 | 04 枯萎殆盡，revision 128。危機失控旗標仍為 false。 |

- 三局皆驗證第 15 天 AP 為 0，母株方案完成前無法換日，完成後可到第 16 天。滿月警報、三人救援、危機完成與第 21 天結局及三人後日談各觸發一次。第 21 天提交後無可用指令，畫面顯示結局與報告。
- 同一瀏覽器重整並從正式入口按「讀取進度」，恢復同一局、日期、revision 及後端狀態。覆蓋第 9、14、15、16、21 天與第 15 天待播救援演出。已播完演出不重播，待播救援可繼續播放，報告文字重整前後一致。第 9 天「一個人的下午」講者欄只出現一次，紀錄未顯示 revision 或演出 ID。

### 程式缺陷

- 第 21 天結局頁重現母株方案顯示 `shutdown` 與成就顯示 `ending_04`。PR #79 補丁沿用母株中文名稱及劇情結局標題，更新前端回歸斷言，並用三條 21 天路線重驗。沒有遊戲 API 錯誤或頁面例外。
- Chrome 記錄首頁缺少 `favicon.ico` 的 404。首頁與 V2 開發測試台都改用明確宣告的溫室葉片圖示。
- 最終提交 `794eb0b` 的[四組 PR CI](https://github.com/wuguanyou/Story_game/actions/runs/47119856187)通過，PR #79 已 squash merge 為 `9ce3be4`，[四組 main CI](https://github.com/wuguanyou/Story_game/actions/runs/47120136215)也全部通過。本機重新執行後端 275 項、前端 46 項、後端型別檢查、前端正式建置與六份劇情驗證均通過。正式預覽首頁及開發模式兩個入口的圖示皆回傳 HTTP 200。

### 待團隊決議與正式交付

- [#25](https://github.com/wuguanyou/Story_game/issues/25) 危機失控、傷害、外援及換日判準。壞結局路線與危機失控旗標是不同結果，本輪三局均走完危機結算。正式伺服器未配置人格選項映射，三局皆未完整判定人格；人格技能由既有後端測試覆蓋。
- [#26](https://github.com/wuguanyou/Story_game/issues/26) 核心補做窗口與赤野補信任，並與 [#28](https://github.com/wuguanyou/Story_game/issues/28) 日程、AP 及換日規則一併核定。本輪使用 `acceptance`。
- [#29](https://github.com/wuguanyou/Story_game/issues/29) 結局門檻、優先序與報告數值揭露。[#30](https://github.com/wuguanyou/Story_game/issues/30) 後端重啟、跨裝置與帳號存檔。本輪驗證範圍為後端持續運作時，同一瀏覽器重整後讀取。
- [#33](https://github.com/wuguanyou/Story_game/issues/33) 逐句台詞與 [#34](https://github.com/wuguanyou/Story_game/issues/34) 正式素材交付後，續做 [#35](https://github.com/wuguanyou/Story_game/issues/35) 整合與 [#36](https://github.com/wuguanyou/Story_game/issues/36) 正式驗收。

## 2026-12-03｜K2 補做修正與第 15 天數值核對

- 以 `main a1529b7` 為基準。先用測試重現兩組候選的 K2 專屬數值重複套用，以及 `acceptance` 拒絕第 6 天未練習者補做。依企劃 p.7、11、13，兩組候選均允許未練習者補做，已選獨處任務者只補旗標。保留各自的補做窗口、1 AP、信任與次數限制。
- 回歸案例補做前為 H48／T57／R32／D35。原本重複套用會變為 H56／T65／R24／D15，修正後數值維持，未領過者仍取得完整效果。
- p.25 沈霧案例的滿月、救援和關閉裝置結果一致。現行危機後結算有忽略懲罰，一次專業治療後為 H81／T83／R28。略過夜間則為 H85／T86／R20。p.7、16、20 未明定滿月當晚例外，保留兩組候選設定，送 #25／#28 決議。
- 正式 MBTI 選項計分表與強制修剪違規判準列為優先交付阻礙，由 #27／#28 追蹤。
- 本機後端 287/287、前端 46/46、後端型別檢查、前端正式建置及六份劇情驗證通過。兩組候選的七條結局路線均通過既有回歸，包含正式累積劇情的 HTTP 驗證。
- [PR #81](https://github.com/wuguanyou/Story_game/pull/81) 以 `dba81a6` squash merge。[PR 四組 CI](https://github.com/wuguanyou/Story_game/actions/runs/47131143641)與[合併後四組 CI](https://github.com/wuguanyou/Story_game/actions/runs/47133835285)全數通過。#25、#26、#27、#28 的正式規則仍待核定。

## 2026-12-04｜第一批企劃明文規格與瀏覽器驗收

- [PR #84](https://github.com/wuguanyou/Story_game/pull/84) 對齊企劃 p.11～14。開發驗收用的 `acceptance` 啟用第 8／10 天整段信任門檻與第 10～14 天一次性、0 AP、無數值獎勵的補信任候選流程。歷史回歸的 `baselineCandidates` 對應 `acceptanceLegacy`。
- Chrome 158 從溫室首頁進入正式 V2，使用實際 Express 後端、`acceptance` 與 `v2-story.json`，以畫面操作完成序章至第 12 天，共 69 次成功遊戲指令，無未捕捉頁面例外。
- 第 8 天沈霧 T=12 時無告白台詞，提升至 60 才顯示。第 10 天赤野 T=13 時只開放補信任入口，妹妹台詞仍隱藏。播完補信任後 AP 與病患數值維持，T 提升至 61 時主事件與 K3 補做入口可用。
- 第 12 天 E1／E2 皆無，選「要求公開作證」後播放葉眠拒絕。AP、病患數值及警戒維持，無 L 或鑰匙。演出結束後三個當日選項均不再顯示。拒絕台詞仍是開發暫用文案。
- 本機後端 297/297、前端 46/46、後端型別檢查、前端建置與六份劇情驗證通過。V1 深度範本仍有兩項既有警告。兩組候選各重跑七條結局路線，模組與 HTTP 結果一致。
- 接續缺口由 [#24](https://github.com/wuguanyou/Story_game/issues/24)、[#26](https://github.com/wuguanyou/Story_game/issues/26)、[#28](https://github.com/wuguanyou/Story_game/issues/28) 追蹤，候選待決事項見 [Draft PR #82](https://github.com/wuguanyou/Story_game/pull/82)。
