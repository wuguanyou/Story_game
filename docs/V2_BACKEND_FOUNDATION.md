# V2 後端基礎模組

本模組位於 [backend/src/v2](../backend/src/v2)，尚未接入正式遊戲。數值依《植心溫室 2.0 完整修訂企劃》p.7 及 [V2_SPEC](V2_SPEC.md)，規則狀態依 [V2_MIGRATION](V2_MIGRATION.md) 和 [決策討論](V2_RULES_DECISION_CASES.md)。

- `createInitialV2GameState` 建立第 1 天、5 AP 的狀態。A/B/C 的 H/T/R/D 分別為 20/10/25/0、15/30/30/0、10/5/40/0。M=20、W=0，E1–E5 與 K1–K3 從未取得開始。
- `applyV2NumericEffect` 可更新一位病患及全局 M/W，回傳新狀態。H/T/R/D 截在 0～100，W 截在 0～5。M 只做有限數值加減與溢位檢查，基礎函式可回傳區間外的暫時計算結果；它的正式上下限與結算階段仍待團隊決定。
- `spendV2AP` 接受非負安全整數成本，餘額不足時拋錯。零成本及多 AP 均可表達，扣除函式本身不決定選項何時可用。

## 行動資料與待決限制

[V2Actions.ts](../backend/src/v2/V2Actions.ts) 保存 p.7 的九種 1 AP 行動與數值效果。整天忽略屬夜間結算。目錄記錄病歷及 T≥25 的專業治療前置（p.7）、轉移療法設備前置（p.10）及強制修剪僅違規時 W+1（p.7）。[V2ActionEngine.ts](../backend/src/v2/V2ActionEngine.ts) 的 `executeV2Action` 沿用目錄執行九種行動。呼叫端提供病歷及設備已取得的狀態，強制修剪另須明確傳入是否違規。前置條件或 AP 不符時拋錯，原狀態保持不變。

違規修剪的認定、專業治療每日上限、聆聽回憶候選信任門檻、疏散後能否轉移與 M 上下限仍待確認。換日、夜間、危機、結局、行動時段與前置資料的取得流程由後續工作處理。研究模擬器維持獨立。
