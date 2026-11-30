# 植心溫室後端串接

本文件說明 V1 原型 API（`/api/games`）。2.0 的 API 位於 `/api/v2/games`，預設停用，契約與前端串接見 [V2 HTTP API](V2_HTTP_API.md)。

以《植心溫室》遊戲企劃提案為遊戲規格。API 的示範資料只有一個測試互動。

## 在本機啟動

於專案根目錄執行 `npm install`，在 PowerShell 設定 `$env:ENABLE_GAME_DEMO = '1'`，再執行 `npm run dev`。Vite 可使用既有的 `/api` 代理。未開啟示範時，遊戲端點回傳 `503 story_unconfigured`。

| 方法 | 路徑 | 用途 |
| --- | --- | --- |
| POST | `/api/games` | 建立進度，回傳 201 |
| GET | `/api/games/:id` | 讀取進度 |
| POST | `/api/games/:id/actions` | 送出 `{ "type": "choose", "choiceId": "...", "revision": 0 }` 、`{ "type": "advanceDay", "revision": 0 }` 或 `{ "type": "finishDepth", "revision": 0 }` |

成功時回傳 `id`、`revision`、`game`、`pendingDepth` 與目前的 `node`。選項只回傳可用的 ID 與顯示文字。前端用回傳的最新版本號送下一個動作。收到 `409 stale_revision` 時先重新讀取，避免重送已執行的動作。不可用的選項、日期推進或深度劇情完成分別回傳 `409 choice_unavailable`、`409 day_unavailable`、`409 depth_unavailable`；請求格式錯誤回傳 `400 invalid_action`，找不到進度回傳 `404 game_not_found`。

原型以伺服器記憶體保存進度，最多 100 局，重啟即清除。示範暫以用完當天 AP 作為換日條件。前端現有示範畫面仍沿用自己的進度與存檔；首頁的「後端測試模式」透過 `frontend/src/api/gameApi.js` 呼叫上述端點，進度只保存在 React 記憶體，重新整理頁面後需重新建立遊戲。收到 `409 stale_revision` 時會重新讀取最新狀態，不會自動重送動作。

可在後端環境設定 `GAME_STORY_FILE` 指向劇情 JSON（建議使用絕對路徑）。載入時會檢查節點與選項 ID、跳轉目標、條件、效果和深度劇情入口，資料有誤時伺服器會在啟動階段報錯。JSON 包含 `start`、`nodes`，並可用 `depthStarts` 指定病患入口，例如 `{ "A": "patient_a_depth" }`。

`POST /api/games` 建立第 1 天的進度，從 `start` 顯示第一個節點。劇情 JSON 可選填 `dayStarts`，鍵為 `"2"` 到 `"21"`，值為已存在的節點 ID。成功送出 `advanceDay` 後，API 會採用新一天的入口；當天沒有設定時，沿用換日前的節點。若換日觸發深度劇情，回應中的 `node` 會先顯示深度劇情入口。

從專案根目錄執行 `$env:GAME_STORY_FILE = (Resolve-Path backend/stories/depth.example.json).Path` 後，以 `npm start` 啟動後端即可載入測試範本。每天執行五次互動再換日，第 4 天選一次 `cross_threshold`，即可在第 5 天看到病患 A 的測試劇情。範本中的數值和文字用於驗證流程。

交付劇情前可從專案根目錄執行 `npm run story:validate --workspace backend -- ./stories/depth.example.json`。把範本路徑換成要檢查的檔案。相對路徑以 `backend` 為基準，也可使用絕對路徑。深度劇情可以有條件分支，每個節點都要保留一條不需解鎖即可走到結尾的路徑，避免玩家因條件不符而卡住。

第 4～14 天跨過 50 時會記入 `pendingDepth`。一般日期換日後，若只有一位病患當天到期且已配置入口，API 會進入該劇情並回傳 `activeDepth`（病患 ID）。深度劇情使用 `dialogue` 選項，不消耗 AP。到達沒有選項的節點時，`canFinishDepth` 為 true，可送出 `{ "type": "finishDepth", "revision": 目前版本號 }` 回到新一天的日常節點。該天有 `dayStarts` 設定就回到指定入口，否則回到換日前的節點。同一病患完成後不會重播。第 15 天與同日多位到期的排程保留在 `pendingDepth`，等待團隊決定順序。

進入第 15 天會鎖定 MBTI。劇情可用 `lockedPreference` 條件檢查指定傾向是否嚴格高於相反傾向。同分時此條件不成立，正式人格同分規則仍待決定。第 15 天 AP 為 0，`interaction` 選項不會出現；`dialogue` 選項仍可使用，但不再累積 MBTI。劇情作者可指定 `finishCrisis` 選項標記強制事件完成。符合條件的 `finishCrisis` 選項只在第 15 天可用，強制事件只能完成一次，玩家完成後才能換日。引導腳本、正式危機劇情與成功門檻、結局評分和持久化存檔待確認。

執行 `npm run typecheck --workspace backend` 與 `npm test --workspace backend` 驗證。前端後端測試模式的回歸測試以 `npm test --workspace frontend` 執行。

## #35 劇情呈現候選契約

**供前端以 fixture 試接，待團隊核定。** 正式端點仍回傳 `node: { id, text, choices }`。以下預覽由獨立模組產生，HTTP 路由與載入流程維持現行行為。

### 現況與對應

| 來源 | 目前行為 | 正式介面的準備項目 |
| --- | --- | --- |
| `StoryGame.jsx`、`GreenhouseScene.jsx` | 用 `speaker`、`scene`、`avatar`、`background`、`portrait` 呈現單節點。背景省略時使用內建場景，頭像省略時有佔位，立繪省略時不顯示 | 由候選 `presentation` 提供標題與本機素材 ID。場景省略時隱藏場景標題 |
| `App.jsx`、`frontend/src/stories/` | 本機故事索引全圖，靠 `options[].next` 跳轉。存檔與回顧用本機節點與歷史 | 以 API 回傳的目前節點更新畫面。回顧若列入交付，可先評估由客戶端記錄已成功送出選擇的公開文字快照。跨局保存及載入依 #30 |
| `BackendGame.jsx`、`gameApi.js` | 已讀取 `node.id`、`node.text`、`choices[].id/label`、`revision`，處理過期版本重讀 | 沿用 client、請求格式及過期重讀。選項識別以目前節點與選項 ID 組合為準，列表順序與標籤可變 |
| `StorySystem.ts`、`StoryValidation.ts`、`GameRoutes.ts` | 編譯器檢查節點及選項 ID／參照，後端依目前狀態過濾選項。正式驗證器沒有呈現欄位規則，路由只投影當前節點及可用選項 | 保留現有形狀，候選僅在 `node` 加入可省略的 `presentation`。採用後才將檢查與投影接入正式流程 |

### 候選欄位與缺省值

劇情 JSON 的節點可附 `presentation` 物件，回應在當前節點以同樣的物件表示。全部欄位可省略。整個物件省略或為空時，回應省略 `presentation`。換節點要重新套用缺省值。

| 欄位 | 候選型別與用途 | 未提供時 |
| --- | --- | --- |
| `node.id`、`node.text` | 既有節點 ID 與文字 | 仍為必填 |
| `node.choices[].id`、`label` | 既有可用選項 ID 與文字。ID 在節點內唯一，請原樣送出 | 仍為必填 |
| `presentation.speaker` | 顯示名稱，可使用符合劇情進度的稱呼 | 顯示「旁白」 |
| `presentation.scene` | 場景標題 | 隱藏場景標題 |
| `presentation.avatarAssetId` | 對話區小頭像的素材 ID | 使用頭像佔位 |
| `presentation.backgroundAssetId` | 背景素材 ID | 使用內建場景 |
| `presentation.portraitAssetId` | 場景內角色立繪的素材 ID | 隱藏場景立繪 |

候選檢查要求單行非空字串、無前後空白，拒絕 `null`、陣列、未知欄位與無效素材 ID。素材 ID 格式為 `^[a-z0-9]+(?:[-_][a-z0-9]+)*$`。前端從核定素材表查本機資源，遇到未知 ID 或圖片載入失敗時採上述缺省值。素材表、實際檔案及授權仍需 #31／#34 確認。選項照伺服器順序呈現，送出 `{ "type": "choose", "choiceId": "wait", "revision": 0 }`，再用新回應更新畫面。空選項清單本身不代表通關，深度劇情依 `canFinishDepth` 判斷是否可結束。

### 公開邊界

- 只投影目前節點的 `id`、`text`、白名單呈現欄位和目前可用選項的 `id`／`label`。回應應使用當下可公開的文字與素材 ID。
- 完整劇情圖、其他節點、未解鎖選項與其 ID、跳轉 `next`、動作、`condition`、`effect`、隱藏路線及後續素材留在伺服器端。正式前端使用回應 fixture 準備畫面，作者用的劇情 fixture 只供本機開發。
- 樣本保留相容的外層回應。現行 `game` 已公開 `mbti`、`flags`、`history`，外層另有 `pendingDepth`。正式版是否需公開這些既有欄位、哪些 2.0 狀態只能留在後端，需另外確認。未來的隱藏證據、分支旗標與未揭露人名應避免直接放進現行公開欄位或可猜出劇情的素材名稱。

### 可直接使用的樣本

- [中性候選 API 回應 JSON](../backend/src/contracts/presentation-response.fixture.json) 可作 mock 的建立或讀取回應。
- [中性劇情 JSON](../backend/src/contracts/presentation.fixture.json) 示範作者資料與條件分支。第 1 天只有兩個可用選項，抵達下一個旁白節點會回到缺省呈現。素材 ID 為測試字串。
- [獨立預覽測試](../backend/src/contracts/storyPresentationPreview.test.ts) 比對實際投影與樣本、驗證舊資料、局部欄位、無效值及可用選項過濾。從專案根目錄執行 `node --import tsx --test backend/src/contracts/storyPresentationPreview.test.ts`。

請組員確認首輪畫面是否需要背景與立繪、素材表由誰維護、場景標題與旁白的缺省呈現，以及回顧、續玩和原型公開欄位的範圍。正式資料由 #33 追蹤，正式串接與試玩驗收由 #35 追蹤。
