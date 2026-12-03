# 專案交接與剩餘工作

盤點日期 2026-12-02，程式基準為 main `ad34ea9`。本輪驗證結果見 [README](../README.md#測試結果)。V1 fixture、V2 候選路線及正式版試玩各有自己的驗收範圍。

## 開放 Issue 逐項盤點

| Issue | 目前成果 | 完成前需要的證據 | 對接職能 |
| --- | --- | --- | --- |
| [#7 畫面原型](https://github.com/wuguanyou/Story_game/issues/7) | 主入口已採用溫室風格（PR #42）並整合 V2 正式入口（PR #77）；PR #8 仍開放。 | 補桌面／手機試用及截圖，逐項確認 NPC、天數、AP 與原型採用決議。 | 前端 |
| [#24 正式劇情](https://github.com/wuguanyou/Story_game/issues/24) | 累積正式劇情 [v2-story.json](../backend/stories/v2-story.json) 已依企劃 PDF 錄入**序章至第 21 天**原文引文、選項、16 人格技能、滿月危機、7 結局與 15 後日談（PR #70、#72、#73、#76）。 | 交付各幕逐鏡正式台詞（消解 `pending`）、新手引導與 12 項企劃差異核定。 | 文本、角色 |
| [#25 滿月危機](https://github.com/wuguanyou/Story_game/issues/25) | V2 已能走三次救援、可選技能、母株方案、傷害結算及換日；候選流程有自動化驗證。 | 記錄正式危機成功／失敗與第 16 天預期、傷害時點、外援與疏散門檻，以及 `finishCrisis` 或 V2 契約的採用決議。 | 文本、後端 |
| [#26 深度排程](https://github.com/wuguanyou/Story_game/issues/26) | V1 有延遲深度劇情；V2 有第 8～14 天固定核心事件與補做窗口；PR #74 新增待核定之 `acceptanceMidCandidate`（第 10～14 天補信任與 `afterMainDay`）。 | 核定採用 `acceptance` 或 `acceptanceMidCandidate`、處理 K2 重複數值 P2，並確認第 15 天前未完／跨病患順序規則。 | 文本、後端 |
| [#27 MBTI 同分](https://github.com/wuguanyou/Story_game/issues/27) | V2 已具候選同分判定、鎖定及危機技能；驗收映射由測試注入，伺服器候選入口未提供正式映射。 | 確認零分及非零同分、缺軸、選項計分表，以及對劇情條件、技能、UI 和報告的影響。 | 文本、後端 |
| [#28 日程與 AP](https://github.com/wuguanyou/Story_game/issues/28) | V2 候選規則涵蓋 AP、換日、夜間結算與第 10～14 天 0 AP 補信任候選；七條測試路線均可走到第 21 天。 | 確認剩餘 AP、第 9 天額度（2／3 AP）、第 14 天備份資料機制、危機前後、深度返回、最後一天與照護計次，並登記決策紀錄。 | 文本、後端 |
| [#29 結局與報告](https://github.com/wuguanyou/Story_game/issues/29) | V2 候選流程已可提交第 21 天報告；HTTP 驗證 06、05、04、03、01、02 與普通後備。 | 核定結算觸發、門檻／優先序（含 D／M）、同分、後日談及報告呈現，附正式邊界和輸入案例。 | 文本、後端、前端 |
| [#30 存檔與帳號](https://github.com/wuguanyou/Story_game/issues/30) | 本機示範使用 localStorage；V1／V2 後端會話在伺服器記憶體，V2 測試台可用遊戲 ID 讀取尚存在的會話。 | 確認重新整理、重啟、跨裝置、登入及回顧／成就各情境範圍；若納入持久化，定義所有權、版本相容與 revision。 | 前端、後端 |
| [#31 素材規格與授權](https://github.com/wuguanyou/Story_game/issues/31) | PR #54 已記錄圖片來源及團隊 Credits 登記流程，main 有預覽素材。 | 確認場景／角色需求、檔名、尺寸、格式、音效、授權、演出欄位和 Credits 分工。 | 美術、文本、前端 |
| [#33 正式劇情資料](https://github.com/wuguanyou/Story_game/issues/33) | PR #70～#76 建立 V2 劇情驗證器、單次演出契約、`v2-story.json`（完整 21 天，含 45 事件／34 結果／17 危機／7 結局／15 後日談）並解決第 15 天兩項 P3，四份 V2 劇情檔納入 CI 驗證。 | 補齊 `pending` 逐句台詞與素材路徑、處理第 17～20 天與結局 02／03 狀態變體及核定企劃差異。 | 文本、後端 |
| [#34 正式美術與音效](https://github.com/wuguanyou/Story_game/issues/34) | main 已有畫面原型及預覽圖片，PR #54 定義 Credits 流程。 | 依 #24／#31 交付正式背景、立繪、介面和音效，逐項核對規格、授權、Credits 與前端載入。 | 美術、前端 |
| [#35 正式前後端整合](https://github.com/wuguanyou/Story_game/issues/35) | PR #77 已交付溫室正式版畫面 `V2StoryGame`（串接 `V2GameApi` 與 `createV2PresentationTracker`，保留本機示範與 V1 測試模式），並完成真實瀏覽器 E2E 試玩與重整不重播驗證；PR #79／#80 讓正式畫面不顯示企劃摘要與隱藏數值，狀態面板依企劃 p.7、p.10 精簡。 | 依團隊決議規則、正式素材與後續細節調整（如圖鑑／結局回顧 UI、手機版面）進行最終對接與驗收。 | 前端、後端 |
| [#36 正式遊戲驗收](https://github.com/wuguanyou/Story_game/issues/36) | V1 有 21 天 fixture；V2 候選設定已使用正式 UI、實際後端及 `v2-story.json` 跑完三條 21 天瀏覽器路線，涵蓋核心補做、危機、結局與同瀏覽器重整。見 [DEVLOG](DEVLOG.md#2026-12-03pr-79-審查與-v2-第-121-天瀏覽器驗收)。 | 以核定規則、正式台詞與素材驗收完整 21 天及已核定例外，依 #30 的決議驗收存檔。 | 全組 |
| [#37 分工與里程碑](https://github.com/wuguanyou/Story_game/issues/37) | 提案保存原始人員與日期；交接盤點已對照開放 Issue。 | 團隊確認範圍、負責人、期限、階段產物及相依，之後更新 GitHub 指派與里程碑。 | 全組 |

## 分工與交付順序

下表沿用[課程提案的原始分工](TEAM_PLAN.md)列出對接人。現任負責人、期限與里程碑由 [#37](https://github.com/wuguanyou/Story_game/issues/37) 確認。

| 對接 | 提案人員 | 上游與交付 |
| --- | --- | --- |
| 文本與角色 | 吳冠佑、林乙岑（文本總監）；黃德恒、趙興松（文本細節與評分）；梅占財、吳冠佑（角色） | 先整理 #24 的人物、場景與節點，再依 #25～#29 補齊選項、效果、條件與正式結尾，交給 #33。姓名異體依提案分工表保留。 |
| 後端 | 張恩睿、吳冠佑 | 與文本確認正式資料及核定規則，交可載入資料、狀態和指令契約、錯誤與回歸證據；供 #35 整合。 |
| 美術 | 林乙岑（美術總監） | 用 #24 場景和 #7 畫面討論定 #31 規格，依 #34 交素材與 Credits，供 #35 使用。 |
| 前端 | 黃東友、林乙岑 | 可先用 V2 client 和候選資料接工。正式畫面依 #7、#31、#33、#34，結局／續玩範圍依 #29／#30，並與後端確認演出欄位及可用操作的契約。 |
| 整合驗收 | 由 #37 指定窗口 | #33 與 #35 交付後，使用核定規則、正式內容、畫面走完 #36，保存驗收紀錄。 |

## 前後端串接依賴

1. 文本與後端先確認正式資料走 V1 JSON 或 V2 的正式載入契約，以及事件 ID、選項 ID、條件、效果、人格映射與結算欄位。現有 V1 交付工具和 V2 後端內建事件可供核對。[劇情指南](STORY_GUIDE.md) · [V2 後端](V2_BACKEND_FOUNDATION.md)
2. 若畫面需要說話者、背景、立繪、音效、可選操作或隱藏資訊，前後端先約定欄位與來源。前端以 API 回傳狀態更新 UI，利用現有 client 管理等待、重送、revision 和錯誤。[前端交接](V2_FRONTEND_INTEGRATION.md) · [V2 HTTP 契約](V2_HTTP_API.md)
3. 正式資料、素材與畫面到齊後，依 #36 驗收危機前後、各結局、例外及團隊採用的續玩情境。結果記入[開發紀錄](DEVLOG.md)。

候選規則與企劃差異的待勾選項目集中在 [P0/P1 規則決議清單](V2_RULE_DECISION_CHECKLIST.md) 與 [V2 規則決策與驗收案例](V2_RULES_DECISION_CASES.md)。核定結果記入 [DECISIONS](DECISIONS.md)，再回填各 Issue 的正式驗收依據。

## 既有 PR 與發布條件

- [PR #8](https://github.com/wuguanyou/Story_game/pull/8) 仍為 Draft，與 main 有衝突；保留試用原型的參考價值。主頁已有 PR #42 的溫室風格，是否沿用獨立原型設計及哪些細節由 #7 決定。
- [PR #43](https://github.com/wuguanyou/Story_game/pull/43) 仍開放，GitHub 判定可合併。它提供 Express 靜態服務與 Render 設定，供團隊評估部署方式；公開前需完成部署驗證、HawkScan、安全性審查和工作階段容量評估。詳細限制見[開發紀錄](DEVLOG.md#2026-11-30v2-候選流程與組員交接)。
