# 《植心溫室》2.0 遷移盤點

盤點基準為 2026-11-30 取得的 [main @ 1fc22f5](https://github.com/wuguanyou/Story_game/commit/1fc22f5) 和當日 GitHub Issues。新版內容及逐項頁碼見 [V2_SPEC](V2_SPEC.md)。採用與否由團隊決定，再依 [DECISIONS](DECISIONS.md) 的格式追加紀錄。原始課程提案、[提案差異](PROPOSAL_GAPS.md)、[原訂分工](TEAM_PLAN.md)及歷史決策可繼續作為查證依據。

## 現有功能與遷移影響

以下為靜態盤點。程式及測試名稱對應基準提交。

| 範圍 | main 現況 | 2.0 遷移 |
| --- | --- | --- |
| 日程 | [TimeSystem](../backend/src/game/TimeSystem.ts) 實作單點 AP、每日 5、第 15 天 0 並鎖人格、第 21 天封頂。[GameRoutes](../backend/src/game/GameRoutes.ts) 只允許 AP 用盡後換日，另檢查深度與危機狀態 | 沿用天數與變更狀態框架。集中 AP 成本與換日判定，補夜間結算、多 AP 選項、報告提交和終態。AP 與 slot 耦合須重新驗證（企 p.2、7、13、19，卡 p.14） |
| 病患與效果 | [GameState](../backend/src/game/GameState.ts) A/B/C 的 H、T 初始 0。[PatientSystem](../backend/src/game/PatientSystem.ts) 截值，[GameEngine](../backend/src/game/GameEngine.ts) 每選項可更新一位病患及 MBTI | 保留 ID 與截值模式，擴充初值、R/D、全體效果、M/W、證據與旗標。新增行動目錄、探訪／夜間結算、延遲後果及一次性事件（企 p.4、7、9–20） |
| 核心與劇情 | [StorySystem](../backend/src/game/StorySystem.ts) 以 dayStarts 與 depthStarts 跳轉，第 4～14 天 H 或 T 從 ≤50 到 >50 排到隔日。恰一人到期且有入口才進入，第 15 天與多人同日排程不執行。深度對話免費，走到無選項終點後返回當天日常入口 | 可沿用劇情圖、入口、跳轉、驗證與返回工具。指定日 T≥50／練習前置／補做與舊排程衝突，確認後再選擇取代、共存或分版。需要事件完成與延遲狀態（企 p.7、12–15） |
| 編譯與可玩性 | [StoryValidation](../backend/src/game/StoryValidation.ts) 驗證 schema，選項 action 為 interaction／dialogue／finishCrisis，條件為 day、slot、patient、flag、lockedPreference、all、any。[StoryPlayability](../backend/src/game/StoryPlayability.ts) 掃描 AP、危機、動態條件及每日入口。PR #45 防日常入口跳入深度專用節點並隔離 depthStarts | 沿用載入、參照檢查、警告與錯誤分級。補成本、一次性效果、事件相依、危機與報告終點驗證。不能用現行「第 21 天空節點可接受」作為新版通關證據（企 p.7、19–20、25） |
| 人格 | [MBTISystem](../backend/src/game/MBTISystem.ts) 累加八傾向非負分並在鎖定後忽略效果。[EventConditions](../backend/src/game/EventConditions.ts) 用嚴格大於判定鎖定傾向，同分不成立 | 沿用計分和鎖定點，新增逐軸最後一次選擇、人格計算、16 技能及使用紀錄（企 p.8） |
| 危機 | [EventSystem](../backend/src/game/EventSystem.ts) 用 finishCrisis 標記日 15 完成。對話仍可用，單一旗標即可通過換日條件 | 保留第 15 天強制、完成後才換日。新增危機階段、三人救援、技能、四種母株方案、不可逆傷害和容器後續限制（企 p.16、20） |
| 結局 | 第 21 天拒絕換日，仍可用符合條件的選項。沒有報告提交、分數封存、結局、個人後日談或成就輸出 | 新增結算模組與終局快照，依優先順序產生主結局、個人後日談、人格技能及關鍵決策回顧（企 p.19、22–25） |
| HTTP API | [API 文件](BACKEND_GAME_API.md) 與 routes 提供 POST /api/games、GET /api/games/:id、POST /api/games/:id/actions，支援 choose／advanceDay／finishDepth；回傳 id、revision、game、pendingDepth、activeDepth、canFinishDepth、node（id、text、可用 choices 的 id/label）。成功 revision+1，過期 409。伺服器記憶體最多 100 局 | 沿用服務、局隔離、revision、後端重驗及動作回應模式。定義可公開的階段、角色／場景、AP 成本、可換日原因、救援與技能目標、結算和終態。先決定用既有 choose 表達哪些行為，再決定 API 擴充和相容策略。避免過早洩露母株成本、隱藏分支或結局名稱（企 p.7、10、19–20） |
| 前端 | PR #42 已將 [TitleScreen 與 StoryGame](../frontend/src/components/greenhouse/) 接入 [App](../frontend/src/App.jsx)。本機劇情仍用 [靜態分支](../frontend/src/stories/) 與 localStorage；其中已有部分新版敘事。另有 [BackendGame](../frontend/src/components/BackendGame.jsx) 與 [gameApi](../frontend/src/api/gameApi.js) 作為獨立後端測試模式，顯示日、AP、H/T、鎖定與深度，處理 stale_revision 重新讀取 | 沿用外殼、對話呈現、API client 與防重複送出模式。正式節點由後端驅動，新增日程／病患反饋、證據與危機介面、結局／個人後日談。圖鑑、回顧、成就和跨局保存與 #30、#35、#37 確認（企 p.7、19–20、25） |
| 測試與 CI | Day1To21Routes、DayStarts、DepthDay15Rules／Routes 驗證舊日程、深度、危機門檻；GameRoutes、GameEngine、TimeSystem、PatientSystem、MBTISystem、EventConditions 有基礎覆蓋；StoryFlow、StorySystem、StoryPlayability 驗證故事圖、CLI 和回歸。BackendGame.test.jsx 覆蓋換日及失效請求，CI 有 Ubuntu／Windows × Node 20.19.0／24 | 將現有 fixture 當舊版基準。核定後新增新版 fixture、階段與邊界測試，確認應保留的舊契約及各新版結果。#46／PR #47 已追蹤後端基礎覆蓋，避免另開重複測試任務 |
| 文件 | [README](../README.md) 記錄原型狀態與啟動，但部分前端入口／素材描述早於 PR #42。[DECISIONS](DECISIONS.md) 保留已確認、暫定及待決事項。[NEXT_STEPS](NEXT_STEPS.md) 仍有 #32 可啟動的描述，GitHub 已關閉。[STORY_GUIDE](STORY_GUIDE.md) 是現行格式和交付驗證 | 決策核定後追加可追溯紀錄。實作驗收後再同步 README、API、劇情指南與 NEXT_STEPS，用對應版本標示可用入口、契約及完成狀態 |

## 需團隊確認

| 問題 | 需要可寫成測試的答案 | 既有討論 |
| --- | --- | --- |
| 核心事件與舊排程 | 舊確認規則用 H 或 T 嚴格跨過 50、隔天入場。新版使用指定日期及 T≥50，K2 另需練習，p.7 又容許第 8～14 天補做。決定兩者關係、補做是否可早於主事件、次數是每人或全局、同日多事件優先順序、Day 14→15 去留，以及門檻以套用本次效果前或後判斷 | #24、#26 |
| AP、換日及夜間 | 是否仍須耗盡 AP，固定事件在日初或 slot 開始，第 9 天「額外 2 AP」總成本為何。多 AP 是否跳過時段，剩餘 AP 不足如何繼續。免費互動、代訪或救援是否算探訪，忽略與失約可否疊加，Day 14／15／21 的夜間結算及終局順序 | #28、#25、#29 |
| 效果與可見性 | M 上下限，違規修剪如何定義，R=100 的日常傷害判準，隱藏症狀與拒絕其他照護者的門檻，何時揭露 M，病患資料與警報可顯示哪些資訊。企 p.25 沈霧案例需明訂 M 前提與截值順序 | #24、#25、#28 |
| 人格同分 | 逐軸最後有效選擇如何記錄，從未計分的 0:0 如何判定，一次選項加兩側或多軸如何決定，事件各選項分配哪些傾向，技能何時可用及是否可跳過 | #27、#25 |
| 危機去留 | 三人救援順序、K 已有時能否選替代、D≥60 是否額外限制救援。入場合併或逐步截值，母株方案和傷害檢查順序，失敗／傷害後可否進第 16 天，何謂「危機未控制」。容器路線如何代訪和轉診 | #25、#29 |
| 證據、協助及撤離 | 序章寄副本是否同步得 E1，W 曝光何時生效，L 是否另需尊重與撤離計畫。企 p.15 允許第 14 天預約，卡 p.13 說第 14 天前，企 p.20 疏散門檻僅列 E1–E4＋L。確認大霧、交通與外援如何相容，E1–E4 各替代取得點、E5 錯過能否補、Publish 與 Evacuate 的獨立含義 | #24、#25、#29 |
| 結局與交付 | 提交報告是否要求 AP 歸零，後日談條件重疊時採優先或並列，轉移過多的記憶損失門檻，課程原案的評分／適性報告與新版回顧的關係。可否重播、成就作用域、存檔與帳號最低範圍 | #29、#30、#37 |
| 人物卡與世界觀 | 逐項確認卡 p.22–23 新增清單，包括人物過去、稱呼、關係、通報、地理、車鑰匙與作息。對齊企 p.2「創院研究者」與卡 p.17–20 顧岑先經營白棘，對齊企 p.3 孢子／母株病因與卡 p.17 首例先於母株、滿月人工週期與若素伏筆。卡 p.11 赤野入院約 8 個月與 p.21 三人同住快一年需校對 | #24、#31 |

## 開發順序與驗收門檻

| 階段與相依 | 應有交付與驗收 |
| --- | --- |
| 1. 規則及內容核定（#24–#29，可並行 #7／#31／#37） | 團隊確認採用範圍與逐項規則。交付 AP 成本、日程、K／E／L 可達路徑、MBTI 選項映射、危機狀態圖、結局及個人後日談決策表。列出未排入範圍的內容及其影響 |
| 2. 後端共用規則（依 1） | 擴充狀態、AP、行動、夜間與延遲事件，新增相容的劇情格式策略。驗證初始值與截值、每局隔離、AP 0／不足／多 AP、每次事件及夜間只結算一次、Day 3→4 守約與失約、M 59／60、W 2／3、T 49／50／51、補做起迄日以及缺證據替代路徑 |
| 3. 危機、人格與結算（依 1–2） | 測有／無 K 救援、同分及無選擇歷史、16 技能與目標、重複技能／救援拒絕、四方案及缺門檻、M 89／90 與 R 79／80／99／100、臨時 R100 恢復及不可逆延續。用企 p.25 紙面案例回歸，測 6 結局各一條、重疊優先、後備、Vessel 未達和個人後日談。報告只結算一次，終態拒絕改分 |
| 4. 正式劇情與介面（#33–#35，依 2–3） | #24 先交可審查節點與台詞，#34 可先製作已確認資產。分批驗證序章三路、Day 1–21 入口、鎖定與替代支線、危機進 Day16、Day21 報告。更新驗證器與 API 文件。桌面與手機用同一正式 API 可完成流程，測載入、錯誤、過期 revision、重複點擊與結局前的資訊可見性。續玩依 #30 |
| 5. 正式版驗收（#36，依 4） | 以正式資料與 UI 逐路線試玩，附可重現決策序列及畫面。驗證舊 fixture、新 fixture、後端型別、前後端測試與前端建置，四組 CI 通過。記錄資料警告、數值平衡與仍待修正項目 |

## GitHub Issues 調整建議

狀態以盤點日為準。下列為審查建議，決議後再更新 GitHub。每張新實作單應引用上游決策 Issue 與具體規則頁碼。

| 建議 | Issue 與範圍 |
| --- | --- |
| 更新劇情與決策 | [#24](https://github.com/wuguanyou/Story_game/issues/24) 納入序章、角色卡審查、每日節點、引導與伏筆。[#25](https://github.com/wuguanyou/Story_game/issues/25) 收斂危機狀態與撤離。[#26](https://github.com/wuguanyou/Story_game/issues/26) 涵蓋核心與舊排程取捨。[#27](https://github.com/wuguanyou/Story_game/issues/27) 涵蓋同分與技能。[#28](https://github.com/wuguanyou/Story_game/issues/28) 處理時段、成本、夜間。[#29](https://github.com/wuguanyou/Story_game/issues/29) 確認報告與優先序 |
| 更新交付 | [#30](https://github.com/wuguanyou/Story_game/issues/30) 加回顧、成就與續玩保存決策。[#31](https://github.com/wuguanyou/Story_game/issues/31) 定場景、演出、授權，[#34](https://github.com/wuguanyou/Story_game/issues/34) 交資產。[#33](https://github.com/wuguanyou/Story_game/issues/33) 交正式資料與覆蓋證據。[#35](https://github.com/wuguanyou/Story_game/issues/35) 接正式 API 與 UI。[#36](https://github.com/wuguanyou/Story_game/issues/36) 驗收全程及多結局。[#37](https://github.com/wuguanyou/Story_game/issues/37) 確認範圍、負責人與期限 |
| 條件式新增 | 確認規則後最多先拆三張後端實作單：① 狀態、AP、延遲事件與新版劇情格式（依 #24、#26、#28）；② 人格技能與滿月危機（依 #25、#27、①）；③ 報告、結局與終態回應（依 #29、①、②）。測試與對應 API 契約隨各單驗收。正式資料、前端、端到端驗收繼續使用 #33、#35、#36。若已有等價 PR 或 Issue，擴充其驗收條件 |
| 條件式關閉或沿用 | [#7](https://github.com/wuguanyou/Story_game/issues/7) 與 [Draft PR #8](https://github.com/wuguanyou/Story_game/pull/8) 先比對 [PR #42](https://github.com/wuguanyou/Story_game/pull/42) 已合併內容，補桌面／手機試用及未交的 NPC、天數、AP 處置後，由團隊記錄採用或結束原型，再考慮關閉。若確認新版完全取代舊排程，#26 記決議與實作接手連結後可關。其餘待決單在決議與承接俱備時才關閉 |
| 保留歷史與平行工作 | #9、#11、#13、#14、#17、#18、#21、#32、#39、#44 保持已結案歷史，可作基準；新版差異由上述工作追蹤。[#46](https://github.com/wuguanyou/Story_game/issues/46)／[PR #47](https://github.com/wuguanyou/Story_game/pull/47) 繼續追蹤舊基線覆蓋。部署 [PR #43](https://github.com/wuguanyou/Story_game/pull/43) 維持獨立 |

## 2026-11-30｜main c0f4b0f 進展

PR #53、#55～#64 已交付候選引擎與驗收基準，PR #65／#66 已提供 V2 HTTP API、前端 client 與開發測試台。現有 HTTP 驗收覆蓋七條結局路線，前端 client 另包含三條真實 HTTP 路線。#32 已結案，其 V1 劇情驗收指南可供正式資料交付參考。

下一階段依 #24～#31 確認正式規則、資料與演出契約，由 #33、#34、#35 交資料、資產與畫面，再以 #36 驗收。最新依賴與待決事項集中於[交接清單](NEXT_STEPS.md)，技術入口見[前端交接](V2_FRONTEND_INTEGRATION.md)。
