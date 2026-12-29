# 專案交接與剩餘工作

2026-12-29 更新：專案隨作業繳交結案，開放中的 Issue 已關閉，未核定或未完成項目註記於各 Issue 留言。以下保留為結案前紀錄。

2026-12-17 更新：同學《2.1 七天主線劇情完成版》已匯入 21 場、核心事件、救援、裝置與三結局，並整合 #95 美術。詳細對應、重建與測試見 [劇本匯入紀錄](STORY_IMPORT_2026-12-17.md)。#24 的主線部分已交付，15 個常規照護／免費對話台詞及正式評分仍待補；本次沒有代團隊結案 Issues。以下 12/14 為匯入前盤點紀錄。

更新：2026-12-14（期末報告 12/21）。以 [GitHub Issues](https://github.com/wuguanyou/Story_game/issues?q=is%3Aissue+is%3Aopen) 為即時工作來源；[2.1 草案](https://docs.google.com/document/d/1RkgPCrzp30jZFTjfqep-FQwj-KWUxV3ju1Rpe-djOmY/edit?tab=t.q88tbmalbzni) 的採用決議、正式內容與評分資料仍待組員確認。

## 目前基準

2026-12-14 更新：#93 已合併，#95 美術更新亦已合併至 main `0114193`。Render 已部署此 SHA 並啟用 2.1 七天入口；公開瀏覽器驗收與既知內容缺口見[部署紀錄](DEPLOYMENT.md)。正式採用範圍、台詞、評分與結局數值仍未核定。

- main `cb822cb`：2.0 已合併 #86–#92，含部署、續玩、多人隔離、素材檢查及同步鎖；[CI 4/4，304 後端、52 前端](https://github.com/wuguanyou/Story_game/actions/runs/48106600921)。
- [已合併 #93](https://github.com/wuguanyou/Story_game/pull/93) `4921095`：2.1 候選獨立引擎、資料驗證與本機前後端已完成合成驗收；[CI 4/4，324 後端、55 前端、5 素材測試、3/3 Chrome 合成路線](https://github.com/wuguanyou/Story_game/actions/runs/48112487427)。公開服務由獨立的七天 API 載入試玩資料；開發頁不包含於正式建置。
- [本機試玩與交付包操作](https://github.com/wuguanyou/Story_game/blob/49210956efc719ddf88bd26c7ee63bcc64e66b83/docs/V21_LOCAL_PREVIEW.md)；[2.1 交付欄位與正式驗收](V21_INTEGRATION_READINESS.md)。

### 2026-12-14 展示前整合檢查

- #95 已合併新增 7 張背景並更新病房探索畫面；`backend/src/v21` 與 `backend/stories/v21-demo.json` 未變更。Render 的 `main` 部署曾漏設 `V21_BUNDLE_FILE`，已按 Blueprint 補設並重新部署；實際公開 URL、版本與 Chrome 結果見 [DEPLOYMENT](DEPLOYMENT.md)。
- `npm test --workspace backend` 326/326、`npm test --workspace frontend` 64/64、型別檢查、素材路徑檢查（18 筆，0 錯誤／警告）、正式建置與三條正式首頁合成瀏覽器路線通過。候選預檢顯示 29 個事件、3 個結局及 1 個場景仍待交付／確認。
- 已查閱 2026-12-13 更新的[2.1 展示精簡版企劃](https://docs.google.com/document/d/1RkgPCrzp30jZFTjfqep-FQwj-KWUxV3ju1Rpe-djOmY/edit?tab=t.q88tbmalbzni)：目前仍是日程、主線梗概與功能範圍，並明載初始值、行動分數與結局門檻待評分組重新平衡；不是可匯入的正式逐段劇情或計分交付。Repository 目前唯一七天 bundle 為合成 `v21-demo.json`。
- 期末前優先：#24–#29 提供正式文本與核定規則；#31／#34 確認正式美術、音效及授權；#33 匯入正式 bundle；#35 對齊正式介面；#36 以正式資料驗收並彩排。沒有以合成路線關閉任何 Issue。

## 開放工作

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

## 交付順序

1. #37 核定期末展示範圍、窗口及日期；#24 文本與 #25–#29 評分規則並行，#7／#31／#34 畫面與素材並行。
2. #33 收到核定資料後匯入候選引擎，修正正式資料檢查及實際數值、人格與結局問題。
3. #35 正式前端接入新版 API、演出及素材。#30 的持久化範圍另行確認；同一後端運作期間重整已驗證，重啟會清除。
4. #36 正式版三結局、桌面／手機、CI、Render 部署、全組試玩與彩排；保留本機備援。

**不阻擋現行候選試玩：** 舊 #8 原型衝突、帳號及長期存檔、2.0 已被草案縮減的玩法。這些不等於團隊正式取消，原紀錄保留。

## 版本與 PR

- #93 程式碼已合併，依專案負責人 12/11 指示切換公開試玩為 2.1 七天版；正式文本、評分與美術交付仍由原 Issues 追蹤。
- #8 舊原型保留供前端參考，不優先解衝突；是否關閉由前端組與 #7 確認。
- README 是入口；Issues 是待辦與驗收；DECISIONS 只記正式決議及明確待決；DEVLOG 記實際里程碑。不要把合成範例寫成核定規則。

<details>
<summary>舊版 2.0 交接與相依盤點（完整保留，非目前 2.1 待辦）</summary>

Issue 盤點日期 2026-12-04。整合狀態更新於 2026-12-08。開放工作以 [GitHub Issues](https://github.com/wuguanyou/Story_game/issues?q=is%3Aissue+is%3Aopen) 為即時來源。各張 Issue 記錄待辦、驗收條件與最新決議，[#37](https://github.com/wuguanyou/Story_game/issues/37) 集中確認分工及交付日。

## 2026-12-09 技術基礎與 2.1 候選整合準備

- [PR #88](https://github.com/wuguanyou/Story_game/pull/88)：修正 Render V2 環境設定及部署啟動測試。
- [PR #89](https://github.com/wuguanyou/Story_game/pull/89)：主選單續玩，已在公開站實際驗證重新整理後 Day 1 / AP 4 不變。
- [PR #90](https://github.com/wuguanyou/Story_game/pull/90)：多人並行、指令重送與素材路徑自動驗證，CI 全數通過。
- [PR #91](https://github.com/wuguanyou/Story_game/pull/91)：指令結果不明時同步鎖定，PR CI 全數通過；已合併至 `bb135ad`，[合併後 CI](https://github.com/wuguanyou/Story_game/actions/runs/48105071476) 4/4 通過；最新部署功能尚未重新驗收。
- 團隊正在討論 2.1 七天精簡版。已完成[新版整合準備、交付欄位與驗收清單](V21_INTEGRATION_READINESS.md)，不代表新版企劃已核定或已實作。下列既有 2.0 Issue 及規則追蹤保留，須於新版核定後重新對照，不直接宣告完成或作廢。
- 存檔持久化、帳號暫留 #30，不影響同一伺服器運作期間的續玩。待交付素材仍可產生非阻擋警告。

## 已完成的工作

- PR #70～#76 建立 V2 劇情驗證器與單次演出契約，並依企劃 PDF 錄入劇情及修正第 15 天的演出問題。[累積劇情](../backend/stories/v2-story.json)涵蓋序章至第 21 天、46 事件、36 結果演出、17 危機段落、7 結局與 15 後日談。四份 V2 劇情檔納入 CI。
- [PR #85](https://github.com/wuguanyou/Story_game/pull/85) 已合併平日 R=100 傷害檢查。第三批補上寄副本的限制呈現、西翼調查入口、第 7 天陪同機制與第 12 天失去協助的演出。[第三批驗收紀錄](DEVLOG.md#2026-12-04第三批-v2-調查與證據)
- 溫室 V2 畫面已串接實際後端。PR #79 完成呈現與報告調整，PR #81 修正 K2 補做資格及數值，並補上第 15 天結算比較。PR #81 的合併提交為 `dba81a6`，驗證基準見 [README](../README.md#測試結果)。三條完整候選路線已在瀏覽器驗證。[測試與試玩紀錄](DEVLOG.md#2026-12-03pr-79-審查與-v2-第-121-天瀏覽器驗收)
- 已建立素材 Credits 流程、12 個專案管理 Labels 與 12 條 GitHub 硬性相依。

- PR #87 的九張立繪、登記腳本與對話介面已納入整合。序章立繪測試台詞仍供團隊預覽，素材交付依 [美術與對話指南](README-ART.md) 追蹤。
- PR #43 的 Render Blueprint 與 Express 靜態部署已納入整合。Render 的 V2 環境變數與劇情路徑設定另案處理。

## 等待核定的工作

- #25～#29 以 2.0 企劃追蹤明文規格及待補實作。[已合併的 PR #82](https://github.com/wuguanyou/Story_game/pull/82) 集中審閱未定細節，優先確認 MBTI 候選選項映射與強制修剪違規判準，結論記入 [DECISIONS](DECISIONS.md)。
- #30 由團隊確認存檔與帳號範圍。V2 已驗證同一瀏覽器在後端持續運作時可重整續玩。

## 可立即進行的工作

- **已明定且影響流程**：接續追蹤危機及後段劇情差分、第 14 天核心未完成差分。第 20 天移交證據已記錄 Publish。細項依 [企劃對照清單](V2_RULE_DECISION_CHECKLIST.md)核對。
- **待團隊核定**：錄影帶曝光自動觸發時機、序章提前限制的遊戲效果、西翼入口是否是第 7 天必要條件、第 12 天協助限制範圍，以及第 14 天備份資料成本／產物。MBTI 計分、強制修剪判準、第 15 天救援是否計探訪、共振與傷害時點、外援門檻、核心補做細節、E5 補取、「危機未控制」狀態對應、後日談重疊與停研降 W 幅度也仍待核定。
- **非必要改善**：通用介面美化、與規格缺口無關的程式重構及新功能，等主要流程與驗收完成後再評估。

- #7 可進行桌面與手機畫面試用，#31 可盤點素材規格，#37 可確認分工與交付日。
- #24 的劇情與台詞規格已在進行。#33～#36 可先做資料驗證、素材盤點、候選畫面檢查與驗收案例準備。正式交付依下表前置進行。

## 開放 Issue 盤點快照

| Issue | 優先級 | 工作狀態 | 對接職能 | 硬性前置 | 可並行協調 |
| --- | --- | --- | --- | --- | --- |
| [#7 正式遊戲畫面與舊原型取捨](https://github.com/wuguanyou/Story_game/issues/7) | P1 | 可開始 | 前端 | — | [#31](https://github.com/wuguanyou/Story_game/issues/31) |
| [#24 正式劇情、台詞與節點規格](https://github.com/wuguanyou/Story_game/issues/24) | P0 | 進行中 | 文本／角色 | — | [#25](https://github.com/wuguanyou/Story_game/issues/25)、[#26](https://github.com/wuguanyou/Story_game/issues/26)、[#27](https://github.com/wuguanyou/Story_game/issues/27)、[#28](https://github.com/wuguanyou/Story_game/issues/28)、[#29](https://github.com/wuguanyou/Story_game/issues/29) |
| [#25 滿月危機與傷害結算規則](https://github.com/wuguanyou/Story_game/issues/25) | P0 | 等待核定 | 文本／角色、後端 | — | [#26](https://github.com/wuguanyou/Story_game/issues/26)、[#27](https://github.com/wuguanyou/Story_game/issues/27)、[#28](https://github.com/wuguanyou/Story_game/issues/28)、[#29](https://github.com/wuguanyou/Story_game/issues/29) |
| [#26 深度事件、補信任與核心補做](https://github.com/wuguanyou/Story_game/issues/26) | P1 | 等待核定 | 文本／角色、後端 | — | [#25](https://github.com/wuguanyou/Story_game/issues/25)、[#28](https://github.com/wuguanyou/Story_game/issues/28) |
| [#27 MBTI 計分、人格判定與危機技能](https://github.com/wuguanyou/Story_game/issues/27) | P0 | 等待核定 | 文本／角色、後端、前端 | — | [#24](https://github.com/wuguanyou/Story_game/issues/24)、[#25](https://github.com/wuguanyou/Story_game/issues/25)、[#29](https://github.com/wuguanyou/Story_game/issues/29) |
| [#28 AP、照護行動與每日結算](https://github.com/wuguanyou/Story_game/issues/28) | P0 | 等待核定 | 文本／角色、後端 | — | [#25](https://github.com/wuguanyou/Story_game/issues/25)、[#26](https://github.com/wuguanyou/Story_game/issues/26)、[#29](https://github.com/wuguanyou/Story_game/issues/29) |
| [#29 結局判定、後日談與適性報告](https://github.com/wuguanyou/Story_game/issues/29) | P0 | 等待核定 | 文本／角色、後端、前端 | — | [#25](https://github.com/wuguanyou/Story_game/issues/25)、[#27](https://github.com/wuguanyou/Story_game/issues/27)、[#28](https://github.com/wuguanyou/Story_game/issues/28) |
| [#30 存檔與帳號需求](https://github.com/wuguanyou/Story_game/issues/30) | P2 | 等待核定 | 前端、後端 | — | — |
| [#31 美術、音效規格與授權](https://github.com/wuguanyou/Story_game/issues/31) | P1 | 可開始 | 美術／音效、文本／角色、前端 | — | [#7](https://github.com/wuguanyou/Story_game/issues/7)、[#24](https://github.com/wuguanyou/Story_game/issues/24) |
| [#33 正式劇情 JSON 製作與驗證](https://github.com/wuguanyou/Story_game/issues/33) | P1 | 受阻擋 | 文本／角色、後端 | [#24](https://github.com/wuguanyou/Story_game/issues/24) | [#25](https://github.com/wuguanyou/Story_game/issues/25)、[#26](https://github.com/wuguanyou/Story_game/issues/26)、[#27](https://github.com/wuguanyou/Story_game/issues/27)、[#28](https://github.com/wuguanyou/Story_game/issues/28)、[#29](https://github.com/wuguanyou/Story_game/issues/29)、[#34](https://github.com/wuguanyou/Story_game/issues/34) |
| [#34 正式美術與音效交付](https://github.com/wuguanyou/Story_game/issues/34) | P1 | 受阻擋 | 美術／音效、前端 | [#31](https://github.com/wuguanyou/Story_game/issues/31) | [#24](https://github.com/wuguanyou/Story_game/issues/24)、[#33](https://github.com/wuguanyou/Story_game/issues/33) |
| [#35 正式前後端整合與畫面驗收](https://github.com/wuguanyou/Story_game/issues/35) | P1 | 受阻擋 | 前端、後端 | [#7](https://github.com/wuguanyou/Story_game/issues/7)、[#25](https://github.com/wuguanyou/Story_game/issues/25)、[#26](https://github.com/wuguanyou/Story_game/issues/26)、[#27](https://github.com/wuguanyou/Story_game/issues/27)、[#28](https://github.com/wuguanyou/Story_game/issues/28)、[#29](https://github.com/wuguanyou/Story_game/issues/29)、[#30](https://github.com/wuguanyou/Story_game/issues/30)、[#33](https://github.com/wuguanyou/Story_game/issues/33)、[#34](https://github.com/wuguanyou/Story_game/issues/34) | [#31](https://github.com/wuguanyou/Story_game/issues/31)、[#37](https://github.com/wuguanyou/Story_game/issues/37) |
| [#36 正式遊戲完整驗收](https://github.com/wuguanyou/Story_game/issues/36) | P1 | 受阻擋 | 專案協調、文本／角色、美術／音效、前端、後端 | [#35](https://github.com/wuguanyou/Story_game/issues/35) | [#30](https://github.com/wuguanyou/Story_game/issues/30)、[#37](https://github.com/wuguanyou/Story_game/issues/37) |
| [#37 團隊分工與交付里程碑](https://github.com/wuguanyou/Story_game/issues/37) | P2 | 可開始 | 專案協調 | — | — |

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

企劃明文、實作缺口、開發預設及待決歧義見 [企劃對照與待決清單](V2_RULE_DECISION_CHECKLIST.md) 與 [V2 規則對照與驗收案例](V2_RULES_DECISION_CASES.md)。核定結果記入 [DECISIONS](DECISIONS.md)，再回填各 Issue 的正式驗收依據。

## 既有 PR 與發布條件

- [PR #8](https://github.com/wuguanyou/Story_game/pull/8) 仍為 Draft，與 main 有衝突；保留試用原型的參考價值。主頁已有 PR #42 的溫室風格，是否沿用獨立原型設計及哪些細節由 #7 決定。
- [PR #43](https://github.com/wuguanyou/Story_game/pull/43) 仍開放，GitHub 判定可合併。它提供 Express 靜態服務與 Render 設定，供團隊評估部署方式；公開前需完成部署驗證、HawkScan、安全性審查和工作階段容量評估。詳細限制見[開發紀錄](DEVLOG.md#2026-11-30v2-候選流程與組員交接)。


</details>
