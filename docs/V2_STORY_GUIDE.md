# V2 劇情資料交付指南

V2 劇情 JSON 提供演出資料與玩家可見的選項文字。AP、數值效果、事件排程、選項條件及人格計分由 V2 引擎處理。V1 的 `GAME_STORY_FILE` 與 [STORY_GUIDE](STORY_GUIDE.md) 仍適用於 V1。

## 首批資料與來源

首批資料位於 [v2-prologue-day02.json](../backend/stories/v2-prologue-day02.json)。逐句台詞與選項標籤取自《植心溫室_2.0_完整修訂企劃_字體與文字校正版.pdf》第 4、9 頁。場景名與摘要用來整理企劃所載情節，摘要供組員辨認段落。

| 批次 | 來源頁 | 已錄入 | 待交付 |
| --- | --- | --- | --- |
| 序章 | 4 | 新聞、P-017 監視器、林序房間共 5 句引文，3 個選項，選後巴士轉場（`afterScenes`），錄影帶曝光延遲後果（`outcomes`） | 完整逐鏡台詞、巴士轉場正式台詞與音效、背景／立繪、新聞雜訊／警報／植物摩擦音檔與觸發點 |
| 第 1 天 | 9 | 入院考核 1 句白衡台詞，3 個選項與選後場景掛鉤，`after: ["prologue"]` 同日順序，深夜窗邊白花夜間結果 | 葉眠的提醒與選後對話、窗邊白花演出台詞、入院場景素材 |
| 第 2 天 | 9 | 沈霧 1 句台詞，3 個選項與選後場景掛鉤，夜間玻璃破裂的兩種結果（主動求助／葉眠代處置） | 各選項後續台詞、夜間兩種照護正式台詞、場景與音效素材 |

契約驗證另附 [v2-crisis-ending.fixture.json](../backend/stories/v2-crisis-ending.fixture.json)，以第 15 天危機階段／病患救援／母株方案、六種結局、普通後備與個人後日談驗證完整演出契約（未交付台詞與素材皆標記 `pending`）。

## 格式

根物件的 `schemaVersion` 為 `1`，`source` 記錄來源，必填下列四張清單，另可選填 `outcomes`、`crisis`、`endings`、`epilogues`。可從首批資料複製結構。

| 清單 | 欄位 |
| --- | --- |
| `speakers` | 必填 `id`、`name`。旁白或可讀道具文字也透過此清單建立顯示名稱。 |
| `assets` | 必填 `id`、`kind`（`background`、`portrait`、`audio`）、`path`（`/assets/…`，用英文、數字、底線、連字號與副檔名）。 |
| `scenes` | 必填 `id`、`name`、`assetStatus`（`pending` 或 `ready`）、`background`（素材 ID 或 `null`）、`audio`（場景音效 ID 陣列）、`lines`。每句包含 `speaker`（說話者 ID）、`text`、`portrait` 與 `audio`（各為素材 ID 或 `null`）。 |
| `events` | 必填 `id`、`day`、`title`、`summary`、`sourcePages`、`dialogueStatus`（`pending` 或 `ready`）、`scenes`（依播放順序列場景 ID）、`options`。選填 `after`（同日須先完成或不再可用的前置事件 ID 陣列）。每個選項包含事件內唯一的 `id`、`label`、`command`，並可選填 `afterScenes`（選後立即播放的場景 ID 陣列，未選前不外洩給前端）。 |
| `outcomes`（選填） | 對應 V2 引擎輸出的結果與延遲後果事件 ID（例如 `night_day1`、`night_day2_askedForHelp`、`night_day2_nurseIntervened`、`prologue_tapeExposed`、`crisis_injury_A`），每筆必填 `id`、`title`、`summary`、`sourcePages`、`dialogueStatus`、`scenes`。 |
| `crisis`（選填） | 第 15 天危機演出，含選填 `stages`（`inactive`/`rescue`/`motherPlant`/`complete`）、`rescues`（`patientId` + `choice`）與 `motherPlants`（`plan`）。 |
| `endings`（選填） | 對應六種結局與 `fallback_ordinary`，每筆必填 `id`、`title`、`summary`、`sourcePages`、`dialogueStatus`、`scenes`。 |
| `epilogues`（選填） | 對應各病患（`A`/`B`/`C`）的五種個人後日談（`autonomous_recovery`、`estranged_recovery`、`dependent_care`、`long_term_care`、`ongoing_treatment`）。 |

例如，序章的「保存錄影帶」綁定：

```json
{
  "id": "keepTape",
  "label": "保存錄影帶",
  "command": { "type": "earlyEvent", "id": "prologue", "choice": "keepTape" }
}
```

- 各清單內的 ID 要唯一。每一天的同一個完整指令只能綁定一次。指令 ID、選項 ID 與參數使用後端既有定義，見 [V2 HTTP API](V2_HTTP_API.md#指令格式)。
- 指令須綁到可執行的日期，例如危機指令第 15 天、核心補做第 8～14 天、準備隔離及預約外援第 14 天、補 L 第 18 天、最終日行動及提交報告第 21 天。信任、證據、AP 及候選設定由遊戲執行時判斷。
- 引用須指向同檔資料，且素材類別須相符。送交素材時另核對檔案可載入及 Credits 登記，見[協作規範](COLLABORATION.md#美術素材與-credits)。
- 缺台詞時，保留已提供的句子並標 `dialogueStatus: "pending"`。缺素材時標 `assetStatus: "pending"`，以 `null` 或空陣列表示未交付。交付時核對順序、說話者、差分、音效用途與觸發點。
- JSON 欄位採白名單。選項只包含演出文字與指令對應。若需要新的狀態、人格映射、分支或選後／夜間劇情觸發點，先確認 API 與演出契約。

## 驗證與串接

從專案根目錄執行：

```powershell
npm run story:validate:v2 --workspace backend -- ./stories/v2-prologue-day02.json
$env:V2_CANDIDATE_PROFILE = 'acceptance'
$env:V2_STORY_FILE = (Resolve-Path 'backend/stories/v2-prologue-day02.json').Path
npm run dev
```

驗證器遇到重複 ID、缺欄位、無效指令或錯誤引用時以非零狀態結束。台詞與素材的 `pending` 會列在輸出中，章節可先用於串接試跑。伺服器只在啟用 V2 時載入設定的檔案，資料無效會阻止啟動。

前端在建立遊戲、讀取狀態與成功送出後，可從 `game.story` 讀取：

- `story.events`：當日目前可呈現的事件與合法選項。若某事件宣告 `after: ["prologue"]` 且 `prologue` 仍為可用狀態，後端會先只提供 `prologue`，避免畫面無意間跳過序章；既有 `acceptance` 候選引擎規則與 `availableCommands` 維持不變。
- `story.presentation`：最近一次轉換的演出識別與段落，含 `id`（`rev-<revision>:<commandId>` 或 `rev-0:initial`）、`revision`、`commandId`、`outcomeEventIds`（引擎輸出的夜間與延遲後果事件 ID）與 `beats`（依序為選後 `choice` 段落與引擎結果 `outcome` 段落）。
- `story.presentations`：**一次性演出的唯一自動播放來源**。按 `revision` 遞增保留本局所有具可播放段落（`beats.length > 0`）的演出，統一涵蓋選後、夜間、延遲後果、危機（入場／救援／人格技能／母株準備／母株方案／永久傷害／危機完成）、結局與個人後日談。即使玩家連續觸發多段劇情或先送出無演出的通用指令，先前的未播演出仍保留於此陣列，重新整理或跨分頁載入時不會遺失，冪等重送亦不會重複新增。
- 搭配前端 `createV2PresentationTracker`（預設於瀏覽器同源分頁使用 `localStorage` 與 `storage` 事件，透過 `getPendingPresentations`、`markPlayed`、`subscribe` 依序前進播放進度），可避免冪等重送、重新整理與同瀏覽器同源跨分頁重複播放，且不會更動 AP、人格計分或遊戲規則。
  - **同時播放限制**：同瀏覽器、同源分頁透過 `localStorage` 與 `storage` 事件共享播放進度；目前未設伺服器端或分散式播放鎖，若兩個分頁在任一方標記已播放前同時開啟同一段未播演出，兩邊可能同時顯示直到其中一方標記完成。不同瀏覽器、無痕視窗或跨裝置之間不共享 `localStorage`，且遊戲局資料仍僅保存於後端記憶體。
- `story.crisis`：第 15 天自動提供，依 `crisisStage`、各病患救援結果及母株方案供畫面**唯讀查閱狀態與結果**（不得作為第二個自動播放來源）。
- `story.ending`：報告提交後（`state.finalReport` 存在時）自動提供六種結局、普通後備及個人後日談供最終報告**唯讀查閱**，不依賴 `availableCommands` 非空（亦不得作為第二個自動播放來源）。
- 驗證器禁止同一引擎結果事件同時綁定專用區塊（`crisis.*`／`endings`／`epilogues`）、`outcomes` 或危機選項的 `afterScenes`；解析結果演出時以專用區塊優先、`outcomes` 為後備。

試跑可依序選序章（觸發巴士轉場 `busTransition`）、第 1 天（觸發選後場景），花完當天 AP 後換日（觸發第 1 天深夜白花），再選第 2 天的三個選項之一並結夜／換日（依選擇觸發主動求助或葉眠代處置）。交付下一批時附上日期／分支覆蓋、`pending` 清單及可重現的試跑步驟。
