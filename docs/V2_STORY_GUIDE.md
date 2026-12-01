# V2 劇情資料交付指南

V2 劇情 JSON 提供演出資料與玩家可見的選項文字。AP、數值效果、事件排程、選項條件及人格計分由 V2 引擎處理。V1 的 `GAME_STORY_FILE` 與 [STORY_GUIDE](STORY_GUIDE.md) 仍適用於 V1。

## 首批資料與來源

首批資料位於 [v2-prologue-day02.json](../backend/stories/v2-prologue-day02.json)。逐句台詞與選項標籤取自《植心溫室_2.0_完整修訂企劃_字體與文字校正版.pdf》第 4、9 頁。場景名與摘要用來整理企劃所載情節，摘要供組員辨認段落。

| 批次 | 來源頁 | 已錄入 | 待交付 |
| --- | --- | --- | --- |
| 序章 | 4 | 新聞、P-017 監視器、林序房間共 5 句引文，3 個選項 | 完整逐鏡台詞、選後巴士轉場、背景／立繪、新聞雜訊／警報／植物摩擦音檔與觸發點 |
| 第 1 天 | 9 | 入院考核 1 句白衡台詞，3 個選項 | 葉眠的提醒與選後對話、窗邊白花演出、入院場景素材 |
| 第 2 天 | 9 | 沈霧 1 句台詞，3 個選項 | 各選項後續台詞、夜間玻璃破裂與兩種照護演出、場景與音效素材 |

## 格式

根物件的 `schemaVersion` 為 `1`，`source` 記錄來源，並包含下列四張清單。可從首批資料複製結構。

| 清單 | 必填欄位 |
| --- | --- |
| `speakers` | `id`、`name`。旁白或可讀道具文字也透過此清單建立顯示名稱。 |
| `assets` | `id`、`kind`（`background`、`portrait`、`audio`）、`path`（`/assets/…`，用英文、數字、底線、連字號與副檔名）。 |
| `scenes` | `id`、`name`、`assetStatus`（`pending` 或 `ready`）、`background`（素材 ID 或 `null`）、`audio`（場景音效 ID 陣列）、`lines`。每句包含 `speaker`（說話者 ID）、`text`、`portrait` 與 `audio`（各為素材 ID 或 `null`）。 |
| `events` | `id`、`day`、`title`、`summary`、`sourcePages`、`dialogueStatus`（`pending` 或 `ready`）、`scenes`（依播放順序列場景 ID）、`options`。每個選項包含事件內唯一的 `id`、`label`、`command`。 |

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

前端在建立遊戲、讀取狀態與成功送出後，可從 `game.story?.events` 讀取當日還有合法劇情選項的事件。每個 `option.command` 可直接交給 `session.send`。後端以 `availableCommands` 篩選選項，已選完的事件通常從清單消失。場景中的素材和說話者已解析為物件。沒有可呈現劇情時，載入後回傳空事件清單，通用指令仍由 `game.availableCommands` 提供。

同一天若有多個可用事件，清單順序採資料順序供畫面安排演出。首批序章與第 1 天都綁定到引擎的第 1 天，選項先後依當前引擎可用指令。選後、轉場與夜間演出目前交由後續契約決定。

試跑可依序選序章、第 1 天，花完當天 AP 後換日，再選第 2 天的三個選項之一。交付下一批時附上日期／分支覆蓋、`pending` 清單及可重現的試跑步驟。
