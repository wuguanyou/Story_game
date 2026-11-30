# V2 後端基礎模組

本模組位於 [backend/src/v2](../backend/src/v2)，尚未接入正式遊戲。數值依《植心溫室 2.0 完整修訂企劃》p.7 及 [V2_SPEC](V2_SPEC.md)，規則狀態依 [V2_MIGRATION](V2_MIGRATION.md) 和 [決策討論](V2_RULES_DECISION_CASES.md)。

- `createInitialV2GameState` 建立第 1 天、5 AP 的狀態。A/B/C 的 H/T/R/D 分別為 20/10/25/0、15/30/30/0、10/5/40/0。M=20、W=0，E1–E5 與 K1–K3 從未取得開始。
- `applyV2NumericEffect` 可更新一位病患及全局 M/W，回傳新狀態。H/T/R/D 截在 0～100，W 截在 0～5。M 只做有限數值加減與溢位檢查，基礎函式可回傳區間外的暫時計算結果；它的正式上下限與結算階段仍待團隊決定。
- `spendV2AP` 接受非負安全整數成本，餘額不足時拋錯。零成本及多 AP 均可表達，扣除函式本身不決定選項何時可用。

## 行動資料與待決限制

[V2Actions.ts](../backend/src/v2/V2Actions.ts) 保存 p.7 的九種 1 AP 行動與數值效果。整天忽略屬夜間結算。目錄記錄病歷及 T≥25 的專業治療前置（p.7）、轉移療法設備前置（p.10）及強制修剪僅違規時 W+1（p.7）。[V2ActionEngine.ts](../backend/src/v2/V2ActionEngine.ts) 的 `executeV2Action` 沿用目錄執行九種行動。呼叫端提供病歷及設備已取得的狀態，強制修剪另須明確傳入是否違規。前置條件或 AP 不符時拋錯，原狀態保持不變。

違規修剪的認定、專業治療每日上限、聆聽回憶候選信任門檻、疏散後能否轉移與 M 上下限仍待確認。危機、報告提交、結局、行動時段與前置資料的取得流程由後續工作處理。研究模擬器維持獨立。

## 日程與夜間結算

[V2Schedule.ts](../backend/src/v2/V2Schedule.ts) 仍是獨立後端模組。第 1～21 天每日 5 AP，第 15 天為 0 AP。成功通用行動會記錄目標的探訪，其他經後端判定符合探訪資格的事件可用 `recordV2Visit`。一般免費對話用 `recordV2FreeDialogue`。呼叫時病患須存在且當日尚未結算，即使候選設定不計探訪也會驗證。合法但不計探訪的呼叫原樣回傳狀態。每人每天只需記一次。

一般夜間結算對各未探訪者套用 H−4、T−3、R+8，且 M≥60 時所有病患另加 R+5。數值截值沿用基礎模組。結算後不能補記探訪或執行通用行動，重複結算會被拒絕。換日若遇尚未結算的一般日，先結算一次，再初始化新一天的 AP 與探訪紀錄。

後端呼叫端須為同一局提供一致的 `V2SchedulePolicy`，沒有預設候選方案。

| 欄位 | 候選行為 |
| --- | --- |
| `advanceWithRemainingAP` | `requireEmpty` 要求一般日 AP 歸零後結算與換日。 `allow` 允許提前，剩餘 AP 不結轉 |
| `freeDialogueCountsAsVisit` | 明確選擇免費對話是否視為探訪。此函式不消耗 AP |
| `day15Night` | `skip` 略過。 `beforeCrisis` 由後端在危機完成前明確呼叫結算，未做則不能換到第 16 天。 `afterCrisis` 在危機完成後可結算，換日時可補做一次 |
| `day21Night` | `skip` 略過。 `beforeReport` 允許後端在未來的報告流程中明確呼叫一次結算，第 21 天仍是最後一天。報告提交是否限制 AP 由後續模組決定 |

第 15 天進入第 16 天只讀取伺服器端進度的 `day15CrisisCompleted`。目前只有初始化為 `false`，完成狀態由未來的危機模組產生。日程模組沒有設定完成的動作，也沒有 HTTP 入口。
