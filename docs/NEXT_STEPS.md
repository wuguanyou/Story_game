# 專案交接與剩餘工作

盤點日期 2026-11-30，程式基準為 main `c0f4b0f`。本輪驗證結果見 [README](../README.md#測試結果)。V1 fixture、V2 候選路線及正式版試玩各有自己的驗收範圍。

## 開放 Issue 逐項盤點

| Issue | 目前成果 | 完成前需要的證據 | 對接職能 |
| --- | --- | --- | --- |
| [#7 畫面原型](https://github.com/wuguanyou/Story_game/issues/7) | 主入口已採用溫室風格（PR #42）；PR #8 的獨立原型仍開放。現有測試涵蓋部分互動。 | 補桌面／手機試用及截圖，逐項確認 NPC、天數、AP 與原型採用決議。 | 前端 |
| [#24 正式劇情](https://github.com/wuguanyou/Story_game/issues/24) | V2 企劃和候選事件已有三位病患及分期互動骨架。 | 交 A／B／C 正式入口、節點與分支表、新手引導、引用核對及待決欄位。 | 文本、角色 |
| [#25 滿月危機](https://github.com/wuguanyou/Story_game/issues/25) | V2 已能走三次救援、可選技能、母株方案、傷害結算及換日；候選流程有自動化驗證。 | 記錄正式危機成功／失敗與第 16 天預期、傷害時點、外援與疏散門檻，以及 `finishCrisis` 或 V2 契約的採用決議。 | 文本、後端 |
| [#26 深度排程](https://github.com/wuguanyou/Story_game/issues/26) | V1 有延遲深度劇情；V2 有第 8～14 天固定核心事件與候選補做窗口。 | 確認採用口徑；記錄雙人同日、排到第 15 天及重疊案例的順序、取消／延後與返回位置。 | 文本、後端 |
| [#27 MBTI 同分](https://github.com/wuguanyou/Story_game/issues/27) | V2 已具候選同分判定、鎖定及危機技能；驗收映射由測試注入，伺服器候選入口未提供正式映射。 | 確認零分及非零同分、缺軸、選項計分表，以及對劇情條件、技能、UI 和報告的影響。 | 文本、後端 |
| [#28 日程與 AP](https://github.com/wuguanyou/Story_game/issues/28) | V2 候選規則涵蓋 AP、換日、夜間結算；七條測試路線均可走到第 21 天。 | 確認剩餘 AP、第 9 天額度、危機前後、深度返回、最後一天與照護計次，將核定案例登記到決策紀錄。 | 文本、後端 |
| [#29 結局與報告](https://github.com/wuguanyou/Story_game/issues/29) | V2 候選流程已可提交第 21 天報告；HTTP 驗證 06、05、04、03、01、02 與普通後備。 | 核定結算觸發、門檻／優先序（含 D／M）、同分、後日談及報告呈現，附正式邊界和輸入案例。 | 文本、後端、前端 |
| [#30 存檔與帳號](https://github.com/wuguanyou/Story_game/issues/30) | 本機示範使用 localStorage；V1／V2 後端會話在伺服器記憶體，V2 測試台可用遊戲 ID 讀取尚存在的會話。 | 確認重新整理、重啟、跨裝置、登入及回顧／成就各情境範圍；若納入持久化，定義所有權、版本相容與 revision。 | 前端、後端 |
| [#31 素材規格與授權](https://github.com/wuguanyou/Story_game/issues/31) | PR #54 已記錄圖片來源及團隊 Credits 登記流程，main 有預覽素材。 | 確認場景／角色需求、檔名、尺寸、格式、音效、授權、演出欄位和 Credits 分工。 | 美術、文本、前端 |
| [#33 正式劇情資料](https://github.com/wuguanyou/Story_game/issues/33) | #32 已關閉並交付 V1 劇情驗收指南；V2 已有引擎候選事件及測試資料。 | 確認正式資料格式與載入契約，交正式資料、批次覆蓋、警告處置與試跑結果，含日常、深度及危機換日。 | 文本、後端 |
| [#34 正式美術與音效](https://github.com/wuguanyou/Story_game/issues/34) | main 已有畫面原型及預覽圖片，PR #54 定義 Credits 流程。 | 依 #24／#31 交付正式背景、立繪、介面和音效，逐項核對規格、授權、Credits 與前端載入。 | 美術、前端 |
| [#35 正式前後端整合](https://github.com/wuguanyou/Story_game/issues/35) | V1 有後端測試模式；PR #66 的 V2 client 和測試台已合併，三條候選路線由 client 透過真實 HTTP 驗證。 | 將核定內容接上正式畫面；重跑建局、AP、換日、深度、重複點擊及 stale revision，補畫面驗收與測試建置證據。 | 前端、後端 |
| [#36 正式遊戲驗收](https://github.com/wuguanyou/Story_game/issues/36) | V1 有 21 天 fixture；V2 有七條候選 HTTP 路線與三條 client 整合路線。本輪全套回歸及建置通過。 | 以核定資料及正式畫面實走開場、AP、深度劇情、危機、結局及例外；按 #30 決議驗收存檔，結果記入 DEVLOG。 | 全組 |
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

候選規則的待決案例集中在 [V2 規則決策與驗收案例](V2_RULES_DECISION_CASES.md)。核定結果記入 [DECISIONS](DECISIONS.md)，再回填各 Issue 的正式驗收依據。

## 既有 PR 與發布條件

- [PR #8](https://github.com/wuguanyou/Story_game/pull/8) 仍為 Draft，與 main 有衝突；保留試用原型的參考價值。主頁已有 PR #42 的溫室風格，是否沿用獨立原型設計及哪些細節由 #7 決定。
- [PR #43](https://github.com/wuguanyou/Story_game/pull/43) 仍開放，GitHub 判定可合併。它提供 Express 靜態服務與 Render 設定，供團隊評估部署方式；公開前需完成部署驗證、HawkScan、安全性審查和工作階段容量評估。詳細限制見[開發紀錄](DEVLOG.md#2026-11-30v2-候選流程與組員交接)。
