# V2 前端串接交接

本文件給製作正式遊戲畫面的組員。V2 的 API client 與開發測試台已完成，正式畫面可直接使用 client，不需要自己處理 revision、指令 ID 或重試。API 契約見 [V2 HTTP API](V2_HTTP_API.md)。

**範圍**：本次只新增 API client 與獨立的開發測試台，沒有修改 `App.jsx`、`components/` 或任何正式畫面，也沒有決定美術、正式劇情、人格映射或未核定的規則。V1 的 `gameApi.js` 與後端測試模式維持不變。

## 檔案

| 檔案 | 用途 |
| --- | --- |
| `frontend/src/api/v2GameApi.js` | V2 API client 與工作階段控制器 |
| `frontend/src/api/v2GameApi.d.ts` | 型別說明：指令格式、回應格式、錯誤 |
| `frontend/v2-dev.html`、`frontend/src/dev/v2/` | 開發測試台（獨立入口，不進入正式建置） |
| `frontend/src/api/v2GameApi.test.js`、`frontend/src/dev/v2/V2DevConsole.test.jsx` | 前端單元測試 |
| `backend/src/v2/V2FrontendClient.test.ts` | 前後端串接驗收：前端 client 透過真實 HTTP 操作後端 |

## 在本機啟動

在兩個 PowerShell 視窗中，從專案根目錄執行：

```powershell
# 視窗 1：後端，啟用 V2 驗收用候選設定（未經團隊核定）
$env:V2_CANDIDATE_PROFILE = 'acceptance'
npm start
```

```powershell
# 視窗 2：前端開發伺服器
npm run dev --workspace frontend
```

- 正式畫面：`http://127.0.0.1:5173/`（不受影響）。
- 開發測試台：`http://127.0.0.1:5173/v2-dev.html`。

## 開發測試台

可建立或讀取遊戲，並查看以下資料：
- 日期、AP、M／W、危機階段、今日探訪、證據、核心
- 三位病患的 H/T/R/D
- 完整狀態 JSON

可送出的操作：
- 通用行動、免費對話
- 每日事件（輸入事件 ID 與選項）
- 換日、夜間結算
- 危機入場、救援、人格技能、結束救援、母株方案
- 提交報告
- 原始 JSON 指令

送出後的成功或失敗會記在畫面下方，失敗時顯示後端的拒絕原因。處理中時所有指令按鈕停用。

事件與選項 ID 可參考 `backend/src/v2/V2PlaythroughRoutes.ts` 的七條驗收路線。例如：
- 第 1 天：先送 `earlyEvent` `prologue`／`keepTape`，再送 `day1`／`acceptRules`。
- 第 15 天：依序按「危機入場」、三次「救援」、「結束救援」、「母株方案」。

測試台不是正式畫面，不需要也不應該在正式畫面中重用它的版面。

## 在正式畫面中使用

### 建立工作階段

```js
import { createV2Session, describeV2ApiError } from '../api/v2GameApi.js';

const session = createV2Session();      // 預設呼叫 /api/v2/games，經 Vite 代理到後端
await session.start();                  // 建立新遊戲
// 或 await session.load(savedGameId);  // 重新整理頁面後接續同一局（後端重啟後就不存在）

const unsubscribe = session.subscribe(({ game, busy }) => {
  // game：最新的遊戲回應；busy：是否有請求處理中（可用來停用按鈕）
});
```

### 送出指令

```js
try {
  const game = await session.send({ type: 'action', id: 'coPlan', patientId: 'A' });
  console.log(game.state.ap, game.state.patients.A);
} catch (error) {
  showMessage(describeV2ApiError(error));   // 例如「遊戲規則不允許這個操作。：AP 不足（HTTP 409 command_rejected）」
}
```

常用指令（完整清單見 [V2 HTTP API](V2_HTTP_API.md#指令格式)）：

```js
session.send({ type: 'earlyEvent', id: 'day2', choice: 'coPlan' });
session.send({ type: 'freeDialogue', patientId: 'B' });
session.send({ type: 'advanceDay' });
session.send({ type: 'beginCrisis' });
session.send({ type: 'rescue', patientId: 'A', choice: 'wait' });
session.send({ type: 'personalitySkill', target: 'C' });       // 全體技能不填 target
session.send({ type: 'finishRescues' });
session.send({ type: 'resolveMotherPlant', plan: 'shutdown' });
session.send({ type: 'submitReport' });                        // 之後 game.state.finalReport 為結局與報告
```

### React 範例

```jsx
import { useEffect, useMemo, useState } from 'react';
import { createV2Session, describeV2ApiError } from '../api/v2GameApi.js';

function useV2Game() {
  const session = useMemo(() => createV2Session(), []);
  const [snapshot, setSnapshot] = useState({ game: null, busy: false });
  const [error, setError] = useState('');
  useEffect(() => session.subscribe(setSnapshot), [session]);

  async function call(task) {
    setError('');
    try { await task(); } catch (e) { setError(describeV2ApiError(e)); }
  }
  return {
    ...snapshot, error,
    start: () => call(() => session.start()),
    send: command => call(() => session.send(command)),
  };
}

function CarePanel() {
  const { game, busy, error, start, send } = useV2Game();
  if (!game) return <button onClick={start}>開始</button>;
  return (
    <>
      <p>第 {game.state.day} 天，剩餘 AP {game.state.ap}</p>
      <button disabled={busy} onClick={() => send({ type: 'action', id: 'coPlan', patientId: 'A' })}>和沈霧共同制定療程</button>
      {error && <p role="alert">{error}</p>}
    </>
  );
}
```

## client 已處理的事

| 情況 | 行為 |
| --- | --- |
| revision | 每次送出自動帶上最新 `revision`，成功後以回應覆蓋本地狀態 |
| 指令 ID | 每個操作自動產生新的 ID |
| 網路中斷、逾時（預設 8 秒）、代理 502／504 | 以**同一個**指令 ID 與 revision 最多重試 2 次。前一次若已成功，後端回傳 `replayed: true`，不會重複扣 AP 或計分 |
| 重複點擊 | 同一時間只允許一個請求，第二次呼叫立即以 `busy` 拒絕，不會送出 |
| 過期版本（`stale_revision`） | 自動重新讀取最新狀態，但**不會**自動重送，交給玩家重新決定 |
| 規則拒絕、格式錯誤等 | 不重試，本地狀態不變，錯誤附後端說明 |
| 建立遊戲失敗 | 不自動重試，避免重複建立遊戲 |

畫面只需要：處理中時停用按鈕（`busy`），並把 `describeV2ApiError(error)` 顯示給玩家。

## 由後端決定，前端不要傳的欄位

不要傳送 `actor`、人格分數、`isViolation`、`escortedByNurse` 或候選設定，後端會以 `400 invalid_command` 拒絕。說明如下：

- **容器路線的葉眠代理**：後端自動指派。`game.careMode` 為 `nurseProxy` 時，畫面可改用代理照護的演出。
- **人格計分**：由後端映射。正式「選項 → 軸向」表交付前，伺服器不計分，人格維持未判定。
- **強制修剪**：違規認定未核定，目前會回傳 `rule_undecided`。

## 尚未決定、畫面暫時不要假設的事

- 第 15 天前是否隱藏結局名稱或部分數值：目前回應包含完整狀態。正式畫面應自行決定顯示哪些欄位，等團隊核定資訊揭露規則。
- 正式候選規則、人格映射、強制修剪違規、檔案室陪同的劇情條件。
- 存檔：遊戲只在後端記憶體，重啟即消失。

## 測試

```powershell
npm test --workspace frontend        # client 與開發測試台
npm test --workspace backend         # 含前後端串接驗收 V2FrontendClient.test.ts
```

- **前端單元測試**涵蓋 client 的端點與錯誤轉換、revision 與指令 ID、重試沿用同一 ID、重複點擊、過期版本、不自動重試建立遊戲，以及測試台的顯示、停用與錯誤訊息。
- **串接驗收**以前端 client 透過真實 HTTP 走完 06、05、01 三條路線，並驗證兩種情況：
  - 回應遺失後重試，後端只執行一次。
  - 兩個分頁同時操作時，過期的一方會重新讀取。
