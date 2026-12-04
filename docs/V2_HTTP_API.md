# V2 HTTP API 契約與前端串接

本文件說明《植心溫室》2.0 後端 HTTP API 的最小可用版本。V1 的 `/api/games` 不受影響，說明見 [後端 API 說明](BACKEND_GAME_API.md)。V2 的遊戲規則見 [V2 後端基礎模組](V2_BACKEND_FOUNDATION.md)。

**狀態：開發試玩用。** 目前只有明確標記的候選設定檔，沒有任何已核定的正式規則組合。遊戲只保存在伺服器記憶體，最多 100 局，重啟即清除；沒有資料庫、登入或永久存檔。

## 啟用

V2 預設停用，所有 V2 端點回傳 `503 v2_unconfigured`。在後端環境設定候選設定檔後才會啟用：

```powershell
$env:V2_CANDIDATE_PROFILE = 'acceptance'
npm run dev
```

| 設定檔 | 內容 |
| --- | --- |
| `acceptance` | 開發驗收候選組合。第 8／10 天的關鍵劇情在 T≥50 才開放。第 10～14 天一次性補信任採 0 AP 純對話、無數值獎勵，並清除主事件與 K3 共用的補信任限制。保留既有第 8～14 天核心補做窗口。 |
| `acceptanceLegacy` | 歷史回歸設定，保留 `coreChoice` 與停用補信任。 |
| `acceptanceMidCandidate` | 第 8～14 天候選規則修正組合（**待團隊核定，不代表正式決議**）：啟用第 10～14 天一次性 0 AP 補信任事件（無數值獎勵、清除 `needsTrustFollowup` 且與 K3 補做一致檢查）、`k2MakeupRequiresPractice: false`（第 9 天直接拿 K2 仍須第 6 天練習）、`coreMakeupWindow: "afterMainDay"`、`trustGateScope: "wholeEvent"`（第 8、10 天信任不足不揭示日記／妹妹台詞），維持第 9 天陪整天 3 AP，第 14 天備份資料暫不新增規則 |

第 12 天要求作證會消耗該事件的一次選擇。有 E1 或 E2 時取得 L 並呈現同意；兩者皆無時成功回傳拒絕演出，AP、病患數值與警戒維持原值。重送同一指令沿用既有冪等回應。

設定未知的設定檔名稱時，伺服器在啟動階段報錯退出。可與 `GAME_STORY_FILE` 或 `ENABLE_GAME_DEMO` 同時使用，V1 與 V2 互不影響。

## 端點

| 方法 | 路徑 | 用途 |
| --- | --- | --- |
| POST | `/api/v2/games` | 建立遊戲，回傳 201。不接受任何參數 |
| GET | `/api/v2/games/:id` | 讀取遊戲 |
| POST | `/api/v2/games/:id/commands` | 送出一個指令 |

### 回應

建立、讀取與成功的指令都回傳同一種格式：

```json
{
  "id": "遊戲 ID",
  "revision": 3,
  "profile": "acceptance",
  "careMode": "direct",
  "state": { "day": 1, "ap": 2, "patients": { "A": { "H": 26, "T": 34, "R": 13, "D": 0 } } },
  "availableCommands": [
    { "type": "action", "id": "coPlan", "patientId": "A" },
    { "type": "earlyEvent", "id": "day1", "choice": "acceptRules" }
  ]
}
```

- `state` 是完整的 V2 遊戲狀態（日期、AP、病患數值、M、W、證據、核心、各期事件選擇、危機進度、人格、最終報告等），但**不含**候選設定與指令紀錄。
- `careMode` 為 `direct` 或 `nurseProxy`。容器路線第 16 天起為 `nurseProxy`，表示病房照護由葉眠代理，前端可據此調整演出。
- 重送已成功的指令時另有 `"replayed": true`；報告提交後重送提交指令時另有 `"changed": false`。

### 選用的劇情資料

設定 `V2_STORY_FILE` 並啟用 V2 後，成功回應另含 `story: { source, revision, events, presentation, presentations, crisis?, ending? }`。後端以當天的 `availableCommands` 與同日 `after` 順序篩選 `events`，並解析說話者和素材引用；選後場景（`afterScenes`）只在實際送出選項後經由 `story.presentation.beats` 及 `story.presentations` 提供，未選前不外洩。夜間結算、延遲後果、危機各階段／救援／技能／母株方案／永久傷害／危機完成、結局與個人後日談由引擎輸出 `outcomeEventIds`，並統一解析為 `story.presentations` 的一次性自動播放段落（依 `revision` 遞增）；`story.crisis`（第 15 天）與 `story.ending`（提交報告後即使 `availableCommands` 為 `[]` 仍提供）僅供唯讀狀態／結果查閱，不得作為第二個自動播放來源。後續無演出指令或連續劇情指令皆不會覆蓋尚未播放的演出；`GET`、成功 `POST` 與冪等重送回傳一致的 `story.presentation.id` 與 `story.presentations`（冪等重送不重複新增項目），避免重新整理或重送造成遺失或錯誤重播。未設定劇情檔時省略 `story`。

使用 `story.events[].options[].command` 可直接送出劇情選項。資料格式、待交付標記及啟動指令見 [V2 劇情交付指南](V2_STORY_GUIDE.md)。

### 可用指令

`availableCommands` 是同一回應中 `revision` 對應的可用指令。上方 JSON 只節錄兩個項目。每個項目都可直接放入 POST 本文的 `command`，含具體選項、病患、技能目標或母株方案。單體技能有 `target`，全體技能省略該欄。清單順序不屬於契約。

- 建局、讀取、成功送出及冪等重送均回傳當下清單。畫面應一起替換狀態、revision 與指令清單。
- 伺服器使用與 POST 相同的遊戲驗證。預覽結果不會寫回遊戲、人格或指令紀錄，也不會推進 revision。
- 未到日期、已完成、缺少 AP／信任／證據、未解鎖或尚缺伺服器判定的指令不會列出。清單只含指令參數，不附未來事件、拒絕原因、預測結果或結局名稱。既有 `state` 欄位與語意維持相容。
- 若本局要求用完第 21 天 AP 才能提交報告，AP 尚未歸零時，夜間結算也不可用。若本局設定略過第 21 天夜間結算，則不提供該指令。
- 報告提交後清單為 `[]`，重送已提交報告的相容行為仍有效。伺服器於送出時再次驗證，先前讀到的選項可能因其他分頁操作而過期。

### 指令格式

```json
{ "revision": 3, "commandId": "c-0004", "command": { "type": "action", "id": "coPlan", "patientId": "A" } }
```

- `revision`：目前的版本號（非負整數），取自上一次回應。
- `commandId`：1～128 字元，限英數字與 `.`、`_`、`:`、`-`。每次操作產生一個新的識別碼，網路重試時沿用同一個。
- `command`：只能包含下表列出的欄位，多出任何欄位都回傳 `400 invalid_command`。字串欄位限 1～40 個英數字；病患欄位限 `A`、`B`、`C`。

| `type` | 欄位 | 對應操作 |
| --- | --- | --- |
| `action` | `id`、`patientId` | 九種通用行動，例如 `coPlan`、`professionalTreatment`。`forcedPruning` 見下方說明 |
| `earlyEvent` | `id`、`choice` | 序章與第 1～7 天事件，例如 `{ "id": "day2", "choice": "coPlan" }` |
| `midEvent` | `id`，選填 `choice`、`patientId`、`core` | 第 8～14 天事件、核心補做（`id: "makeupCore"`、`core`）、補信任事件（`id: "trustFollowup"`，第 10～14 天且須候選設定啟用）、`prepareIsolation`、`bookBackup` |
| `postCrisisEvent` | `id`，選填 `choice`、`patientId` | 第 16～20 天事件與第 18 天補 L（`id: "makeupL"`） |
| `finalDayAction` | `id`，選填 `patientId` | 第 21 天 `organizeEvidence` 或 `farewell` |
| `freeDialogue` | `patientId` | 免費對話，不消耗 AP |
| `beginCrisis`、`finishRescues`、`settleNight`、`advanceDay`、`submitReport` | 無 | 危機入場、結束救援、夜間結算、換日、提交報告 |
| `rescue` | `patientId`、`choice` | 第 15 天救援 |
| `personalitySkill` | 選填 `target` | 第 15 天人格技能；全體技能不填 `target` |
| `resolveMotherPlant` | `plan` | `support`、`shutdown`、`vessel`、`evacuate` |

各事件與選項 ID 見 `backend/src/v2/` 中的事件定義。前端可參考 `backend/src/v2/V2PlaythroughRoutes.ts` 的七條驗收路線。

### 由後端決定、前端不得指定的項目

| 項目 | 後端行為 |
| --- | --- |
| 候選設定 | 建立遊戲時依伺服器設定檔固定，遊玩途中不能切換 |
| 人格分數 | 依後端的選項映射計分。正式映射尚未交付，目前伺服器不提供映射，人格分數不會增加；驗收測試使用明確標記的暫定映射 |
| 代理照護身分 | 容器路線第 16 天起，通用行動、危機後事件、第 21 天行動與免費對話自動由葉眠代理 |
| 強制修剪違規 | 違規認定規則尚未核定，目前送出 `forcedPruning` 回傳 `409 rule_undecided`，狀態不變 |
| 檔案室陪同 | 由後端劇情流程決定，目前視為未陪同；W≥3 時第 7 天進檔案室的選項會被拒絕 |

### 錯誤

| 狀態 | `error` | 情況 |
| --- | --- | --- |
| 400 | `invalid_json` | 請求本文不是 JSON 物件 |
| 400 | `invalid_request` | 建立遊戲時帶了參數 |
| 400 | `invalid_command` | 指令格式錯誤或含不允許的欄位 |
| 404 | `game_not_found` | 找不到遊戲 |
| 409 | `stale_revision` | `revision` 不是目前版本，回應附目前的 `revision` |
| 409 | `command_id_conflict` | 已成功套用的 `commandId` 被用於不同內容 |
| 409 | `command_rejected` | 遊戲規則拒絕此指令，`message` 說明原因，例如 AP 不足、日期不符或缺少前置條件 |
| 409 | `rule_undecided` | 指令依賴尚未核定的規則 |
| 503 | `v2_unconfigured` | 伺服器未選用 V2 候選設定檔 |
| 503 | `session_limit` | 已達 100 局上限 |

所有錯誤都不改變遊戲狀態與版本號。被拒絕的 `commandId` 不會被保存，可改送其他指令時重用。

## 前端串接流程

1. `POST /api/v2/games` 建立遊戲，保存 `id` 與 `revision`。
2. 每次玩家操作產生新的 `commandId`，送出目前的 `revision`。成功後以回應覆蓋本地狀態，包括新的 `revision`。
3. 網路中斷或逾時時，用**同一個** `commandId` 與同一個指令重送。若前一次已成功，會收到 `replayed: true` 與目前狀態，不會重複扣 AP 或計分。
4. 收到 `stale_revision` 時，先 `GET` 讀取最新狀態再讓玩家決定，不要自動用新的 `revision` 重送。
5. 收到 `command_rejected` 時，把 `message` 顯示給玩家或開發者，狀態保持不變。
6. 一天的流程：當天事件與通用行動 → 依候選設定在 AP 用完後 `advanceDay`（夜間結算會在換日時自動處理）。第 15 天依序 `beginCrisis` → 三次 `rescue` → 可選 `personalitySkill` → `finishRescues` → `resolveMotherPlant` → `advanceDay`。第 21 天用完 AP 後 `submitReport`，`state.finalReport` 即為結局與報告，之後的指令都會被拒絕。

前端可使用 `frontend/src/api/v2GameApi.js`，它已處理 revision、指令 ID、重試與重複點擊，並附開發測試台 `/v2-dev.html`。用法見 [V2 前端串接交接](V2_FRONTEND_INTEGRATION.md)。現有正式畫面與 `frontend/src/api/gameApi.js` 仍使用 V1。

## 驗證

`backend/src/v2/V2Routes.test.ts` 以 HTTP 指令重播七條驗收路線，確認 06、05、04、03、01、02 與普通後備都能達成，且每條路線用滿 100 AP、最終數值與模組驗收一致。另測試建立遊戲參數、revision、重送、ID 衝突、輸入驗證、規則拒絕不改變狀態、強制修剪、人格映射、容器代理與報告鎖定。`backend/src/server.test.ts` 確認 V2 預設停用、選用設定檔後與 V1 同時運作，以及未知設定檔在啟動時失敗。
