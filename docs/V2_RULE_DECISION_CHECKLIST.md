# 《植心溫室》2.0 P0／P1 團隊規則決議清單

> [!IMPORTANT]
> **本文件僅整理待團隊討論與勾選核定的決策項目，所有候選設定均不代表已核定之正式決議。**  
> 討論定案後，請依「核定後回填流程」登記至 [決策紀錄](DECISIONS.md)，再調整程式、劇情與測試並關閉對應 Issue。

基準程式：`main ad34ea9`（PR #75～#77 合併後） · 相關文件：[決策紀錄](DECISIONS.md) · [V2 驗收案例](V2_RULES_DECISION_CASES.md) · [V2 劇情指南](V2_STORY_GUIDE.md)

---

## 一、V2 候選設定對照（`acceptance` vs `acceptanceMidCandidate`）

目前後端同時保留兩組未核定候選設定（定義於 [V2CandidateProfiles.ts](../backend/src/v2/V2CandidateProfiles.ts)），供開發試玩與驗收比對：

| 設定欄位 | `acceptance`（原驗收基準） | `acceptanceMidCandidate`（PR #74 中盤候選） | 待核定項目與建議選項 | 核定 |
| --- | --- | --- | --- | --- |
| `day10TrustFollowup` | `"disabled"`（第 5 天追問不足可能導致第 10 天與 K3 鎖死） | `"freeDialogue"`（第 10～14 天可免費執行一次 0 AP 無獎勵補信任，清除 `needsTrustFollowup`） | `[ ]` 採 `freeDialogue`（0 AP）<br>`[ ]` 調整為消耗 1 AP / 加信任<br>`[ ]` 維持 `disabled` | 待議 |
| `k2MakeupRequiresPractice` | `true`（第 6 天未練習則無法補做 K2） | `false`（第 9 天直接取得 K2 仍須第 6 天練習；第 10～14 天補做 K2 只檢查 T≥50） | `[ ]` 採 `false`（與企劃「其他路線仍可補做」一致）<br>`[ ]` 維持 `true` | 待議 |
| `coreMakeupWindow` | `"days8To14"`（劇情檔以逐日綁定避免主事件前提前出現） | `"afterMainDay"`（K1 第 9～14 天、K2 第 10～14 天、K3 第 11～14 天） | `[ ]` 採 `afterMainDay`<br>`[ ]` 維持 `days8To14` | 待議 |
| `trustGateScope` | `"coreChoice"`（第 8、10 天 T<50 仍進入主事件但鎖核心選項） | `"wholeEvent"`（T<50 且需補信任時不進入第 8／10 天關鍵日記與妹妹劇情） | `[ ]` 採 `wholeEvent`<br>`[ ]` 維持 `coreChoice`（改用低信任差分場景） | 待議 |
| `day9AllDayCost` | `3` AP（基礎 1 + 額外 2） | `3` AP（維持基準，待 #28 決議） | `[ ]` 採總計 `3` AP<br>`[ ]` 改採總計 `2` AP | 待議 |
| 第 14 天「備份資料」 | 未實作 | 暫不新增（待確認用途、成本與是否取代／輔助 E4 或外援） | `[ ]` 維持不實作<br>`[ ]` 補訂規格後新增 | 待議 |

---

## 二、已追蹤實作缺陷（P2，須隨規則核定一併定案）

| 編號 | 問題描述 | 觸發條件 | 建議修法選項 | 核定 |
| --- | --- | --- | --- | --- |
| **PR #74 P2** | **K2 數值重複套用** | 啟用 `k2MakeupRequiresPractice: false` 時，第 6 天未選獨立練習、第 9 天選 `day9/alone`（已套用 `K2` 的 `H+8 T+8 R-8 D-20` 但因無練習未取得 `K2` 旗標），第 10～14 天若再執行 `makeupCore K2` 會再次套用一次 `K2` 數值。 | `[ ]` A：第 9 天未達直接取得 `K2` 條件時套用專屬較低／不發核心的差分數值，補做時再補核心與差分差額。<br>`[ ]` B：`day9/alone` 記錄已取得過一次該事件數值，後續 `makeupCore K2` 僅補發 `K2` 旗標不重複加數值。<br>`[ ]` C：取消「第 9 天須曾練習」差異，改為統一規則。 | 待議 |

---

## 三、12 項正式企劃 vs 引擎差異核定表

來源對照：《植心溫室_2.0_完整修訂企劃_字體與文字校正版.pdf》與 [V2 劇情指南](V2_STORY_GUIDE.md#引擎與正式企劃差異清單不擅自修改規則)。第 15 天兩項 P3（人格技能防重複演出與 `crisis_alarm`）已於 PR #76 解決。

| # | 企劃頁碼 | 企劃敘述 | 目前 `acceptance` 引擎行為 | 建議選項 | 關聯 Issue | 核定 |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | p.10 | 第 4 天「轉移療法的母株代價暫不直接顯示」 | API 回應 `state.M` 直接回傳完整數值 | `[ ]` 第 15 天前 API 遮罩 `M`／`[ ]` 由前端第 15 天前隱藏顯示／`[ ]` 維持公開 | `#24` `#35` | 待議 |
| 2 | p.11 | 第 5 天 T≥25 透露妹妹，否則第 10 天補做信任 | `acceptance` 採 `beforeChoice` + `disabled`；`acceptanceMidCandidate` 採 `freeDialogue` | 見第一節 `day10TrustFollowup` | `#24` `#26` | 待議 |
| 3 | p.11 | 第 6 天未獨立練習，第 9 天後其他路線仍可補做 K2 | `acceptance` `k2MakeupRequiresPractice: true`；`acceptanceMidCandidate` 為 `false` | 見第一節 `k2MakeupRequiresPractice` 與第二節 P2 | `#24` `#26` | 待議 |
| 4 | p.4、12 | 第 7 天 W≥3 需葉眠陪同進檔案室 | `server.js` 未接預設 `archiveEscort` 且無玩家請求陪同指令 | `[ ]` 新增陪同請求指令或條件事件／`[ ]` 由前端／劇情自動滿足條件時帶入 | `#24` `#28` | 待議 |
| 5 | p.4、9 | 第 1 天追問西翼取得調查入口；序章保留錄影帶日後曝光 | `westWingInquiry` 不阻擋第 7 天；`exposePrologueTape` 尚未接入自動時機 | `[ ]` 確認曝光自動觸發條件／`[ ]` 追問西翼為門檻或僅差分演出 | `#24` `#33` | 待議 |
| 6 | p.12、13 | 第 8、10 天「T≥50 時」觸發深度事件 | `acceptance` 採 `coreChoice`；`acceptanceMidCandidate` 採 `wholeEvent` | 見第一節 `trustGateScope` | `#24` `#26` | 待議 |
| 7 | p.12、13 | 第 8 天過度保護可能拒絕其他照護者；D≥60 第 15 天藤蔓優先纏住主角 | 尚無拒護專用旗標與專屬危機優先順序 | `[ ]` 補設旗標與第 15 天演出／限制／`[ ]` 僅作為敘事差分 | `#24` `#25` | 待議 |
| 8 | p.13 | 第 9 天「陪整天（額外 2 AP）」 | 採 `day9AllDayCost: 3` | `[ ]` 維持 3 AP（基礎 1 + 額外 2）／`[ ]` 改為總計 2 AP | `#28` | 待議 |
| 9 | p.14 | 第 12 天無 E1/E2 要求作證遭拒；交白衡處理「失去當日協助」 | 無證據時直接拒絕 `askTestimony`；`deferToDirector` 僅扣 `W-2` | `[ ]` 允許低證據選後遭拒並播放演出／`[ ]` 定義「失去當日協助」效果（如當日不可免費對話或代理） | `#24` `#28` | 待議 |
| 10 | p.14、15 | 第 13 天進地下室前重檢 W／鑰匙；先切斷支根暫失一次調查機會 | `basementAccess: "recheck"` 與 `cutRootsBlocksE3Backup: true` | `[ ]` 維持 `recheck` 與封鎖補查 E3／`[ ]` 改為 `sameVisit` 並補遭拒演出 | `#24` `#28` | 待議 |
| 11 | p.7、15 | 核心補做窗口、第 14 天備份資料、疏離或焦慮差分、撤離外援門檻 | `bookBackupCost: 1`；無備份資料與核心差分欄位；`evacuationRequiresBackup: true` | `[ ]` 核定補做窗口與備份資料規格／`[ ]` 核定疏離／焦慮表現條件／`[ ]` 核定外援門檻 | `#24` `#25` `#29` | 待議 |
| 12 | p.17～18、22～23 | 第 17 天未完核心變體、第 18 天保留紀錄失當日公開、第 19～20 天與結局 02／03 變體 | 尚無依核心／H／T／記憶損失／高依附對象切換多場景變體的契約欄位（標記 `pending`） | `[ ]` 補訂場景變體條件契約／`[ ]` 維持單一通用場景文案 | `#24` `#29` `#33` | 待議 |

---

## 四、P0／P1 開放 Issue 核定清單

### P0 優先（阻塞正式規則定案）
- **[#24] 正式劇情與節點清單**：第 15～21 天逐鏡正式台詞定稿、新手引導腳本、11 項企劃差異處理與 `pending` 段落清點。
- **[#25] 第 15 天滿月危機與完成條件**：
  - 不可逆傷害檢查時點：`[ ]` 母株方案後（`afterMother`，現行基準） vs `[ ]` 母株方案前（`beforeMother`）。
  - 公開疏散門檻：`[ ]` 必須事前預約外援（`evacuationRequiresBackup: true`） vs `[ ]` 僅需 E1–E4＋L。
  - 危機入場 R 上限鉗制：`[ ]` 合併一次計算（`combined`） vs `[ ]` 分段計算（`stepwise`）。
  - 人格技能可用時機：`[ ]` 任一次救援期間可用（`anyRescue`） vs `[ ]` 全員救援後（`afterAllRescues`）。
  - 轉移療法於疏散路線後是否停用（`transferAfterEvacuation`：`allow` vs 停用）。
- **[#29] 結局、評分、通關與適性報告**：
  - 結局 01／06 好結局是否加設全員 `D≤59`、`M≤59` 門檻（見 [驗收案例 §6](V2_RULES_DECISION_CASES.md#6-好結局的依賴與母株負荷門檻-29--25)）。
  - 個人後日談條件重疊時採 `[ ]` 優先序取單一（`priority`） vs `[ ]` 全部列出（`allMatches`）。
  - 危機未控制判定：`[ ]` 殘餘 `R≥80`（`residualRisk`） vs `[ ]` 含不可逆傷害（`residualRiskOrInjury`）。
  - 第 21 天提交報告前是否須耗盡 AP（`requireEmptyAP`）與先做夜間結算（`day21Night`）。

### P1 重要（影響架構、前端與素材交付）
- **[#26] 深度排程與第 15 天銜接**：確認 `coreMakeupWindow`、`coreMakeupLimit`（每位一次 vs 全局一次）、以及多事件同日順序。
- **[#27] MBTI 同分與選項計分表**：交付完整「選項 → E/I/S/N/T/F/J/P 計分表」，核定 0:0 與非零同分規則及缺軸時技能是否禁用。
- **[#28] 日程、AP 與換日**：核定剩餘 AP 可否提前換日（`allow` vs `requireEmpty`）、免費對話是否計探訪（`freeDialogueCountsAsVisit`）、專業治療每日每人次數上限、與強制修剪違規判定條件（`forcedPruningViolation`）。
- **[#30] 存檔與帳號（P2）**：確認維持後端記憶體／本機匯出，或納入資料庫與帳號系統。
- **[#31]／[#34] 素材規格與授權**：交付角色立繪、背景與音效檔名、尺寸及 [Credits 登記](COLLABORATION.md#美術素材與-credits)。

---

## 五、核定後回填流程

1. 團隊會議或 Issue 討論完成後，將結論依範本寫入 [決策紀錄](DECISIONS.md)「一、已確認的規則」。
2. 依核定結論調整對應後端設定檔（或新增正式設定檔）、更新測試案例與劇情 JSON `ready` 狀態。
3. 以實際測試與試跑證據結案並關閉對應 Issue。
