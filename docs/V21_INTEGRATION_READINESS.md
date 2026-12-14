# 2.1 期末展示版｜後端整合準備（候選，非核定規格）

- 原始遷移盤點：2026-12-09；本文件現況更新：2026-12-14，基準 main `0114193`。
- 來源：[團隊 2.1 精簡版企劃](https://docs.google.com/document/d/1RkgPCrzp30jZFTjfqep-FQwj-KWUxV3ju1Rpe-djOmY/edit?tab=t.q88tbmalbzni)。
- 本文件為技術交接與驗收計畫，不代替文本／評分組決策，也不宣告 2.1 已採用。2026-12-14 重查 12/13 更新的企劃後，內容仍是梗概與功能範圍，並要求評分組重平衡初始數值、行動分數及結局門檻，尚非可匯入的正式劇情／評分資料。
- 期末展示：12/21。公開試玩改接 2.1 七天引擎，正式資料仍待交付；不得把合成路線當成正式規則與結局驗收。

## 0. 目前整合狀態（2026-12-14）

PR #93 已合併，PR #95 美術更新已合併至 main `0114193`。溫室首頁已串接七天 API，Render 目前以 2.1 合成資料 live；詳細設定及部署驗收見 [DEPLOYMENT](DEPLOYMENT.md)。獨立開發頁仍不包含於正式建置。以下保留候選基準及原始遷移盤點，合併／部署不代表正式規則已核定。

[#93](https://github.com/wuguanyou/Story_game/pull/93) 已完成獨立 7 天候選引擎、MBTI、HTTP、多段主線、劇情驗證、開發頁、JSON 資料包匯入與素材預檢。最新 `4921095` [CI](https://github.com/wuguanyou/Story_game/actions/runs/48112487427) 4/4，324 後端、55 前端、5 素材測試，Chrome 三條合成 Day 7 路線皆通過。PR #95 加入七張場景背景與 2.1 探索視覺更新；本次驗收另確認七天引擎及 `v21-demo.json` 未受影響。公開 UI 已整合，正式資料／計分仍待交付；下方保留原始遷移盤點與正式驗收標準。操作見[候選本機試玩文件](V21_LOCAL_PREVIEW.md)。

## 1. 已可沿用、無須重做

| 項目 | 現有位置／驗收 |
| --- | --- |
| HTTP 建立、讀取及指令提交；伺服器決定合法指令 | [V2Routes.ts](../backend/src/v2/V2Routes.ts)、[V2_HTTP_API.md](V2_HTTP_API.md) |
| revision、commandId 冪等、並行操作隔離 | PR #90；沿用三局隔離、同局競爭及重送案例 |
| 前端重試、逾時、回應不明的同步鎖定 | PR #91；保留同 ID 重試、同步失敗鎖定等測試 |
| 瀏覽器遊戲 ID、續玩及演出追蹤 | PR #89；已在線上重整測得 Day 1 / AP 4 不變 |
| 劇情演出、素材 ID 與安全路徑 | [V2Story.ts](../backend/src/v2/V2Story.ts)、[素材說明](README-ART.md)、PR #90 素材檢查 |
| 角色基本數值及五種 1 AP 行動定義 | [V2Actions.ts](../backend/src/v2/V2Actions.ts)：五種 H/T/R 暫定差值與 2.1 草案相同；舊額外警戒等效果不應直接搬入新規則 |
| Render 同源部署、health、建置及 CI | PR #88；[render.yaml](../render.yaml)；目前公開首頁由 2.1 七天 API 提供，狀態與備援方式見 [DEPLOYMENT](DEPLOYMENT.md) |

**限制：** 遊戲保存在伺服器記憶體（上限 100 局）；重啟／重新部署會遺失。資料庫、帳號、長期存檔留 #30 另議，不列為期末展示必要項。A-i 檔案存在，但先前顯示異常的原因未確認；test-background 指向缺少的 test.PNG，仍是 pending 素材警告。

## 2. 2.1 草案的確定文字與未定規則

草案已列明但仍需團隊採用：Day 1–7、每日 5 AP（Day 6 危機除外）、免費主線、15 個角色／通用行動組合、特殊事件 Day 2/3/4 起至 Day 5 每輪一次、H/T/R 0–100、四組人格軸向、Day 6 三人順序救援與兩種裝置決策、Day 7 三種結局。證據、D/M/W、人格技能、個別後日談等取消或暫緩。

以下資料不能從舊版門檻自動推定，應由相關組員提供一份可直接實作的規則表；不要求另外寫長篇企劃。

| 負責面向 / Issue | 必須交付的最少資料 |
| --- | --- |
| 文本 #24、#33 | Day 1–7 主線順序、事件 ID、選項 ID、角色、台詞及選後演出；主線完成是否必須才能換日；15 組通用互動選項是否共享效果或各自獨立 |
| AP / 數值 #28 | 三名病患初始 H/T/R、五種行動最終差值、是否可用剩餘 AP 換日、忽略懲罰與何謂探訪、Day 6/7 結算時點、特殊事件成本、是否保留其他不可逆傷害 |
| 核心 #26 | K1/K2/K3 的取得選項／條件；失敗是否能在期限內重試；「每輪限完成一次」是否也包括未取得核心的選項；明確截止 Day 5 |
| 人格 #27 | 每個選項的四軸分數；重複行動是否計分；同分及零分如何得到完整 16 型；何時鎖定（草案寫最終顯示，不代表一定在 Day 6 鎖定）；人格分析文案 |
| 危機 #25 | A→B→C 救援順序及各選項 H/T/R 差值、核心特殊選項的精確前置；支持／關閉裝置各自效果；是否有全局失敗標記；危機結算如何進 Day 7 |
| 結局 #29 | Good／Normal／Bad 精確布林條件、數值等號邊界、重疊優先序及完整後備分支；第 7 天告別是否消耗 AP；報告要顯示哪些欄位 |
| 美術 #31、#34 | 六個主要背景的實際素材 ID、九張立繪交付確認、必要音效與使用授權；待交付維持 pending |
| 分工 #37 | 文本、評分、前端、美術交付與最終採用版次；一位負責核對規則表 |

### 可直接填寫的交付格式（對齊候選 bundle schema；範例均未核定）

文本組與評分組**沿用同一份** `backend/stories/v21-demo.json` 對應結構，不要另外另建一份欄位名稱不同的表。`v21-demo.json` 是合成驗收 fixture，禁止直接把其中數值、文字、人格 fallback、門檻或政策複製成正式資料。建議先在 repo 根目錄產生空白檔，再由文本組填 `story`、評分組填 `rules`、`personality`、`endings`，共同核對事件／選項 ID：

```sh
npm run v21:bundle -w backend -- template ../v21-official-candidate.json
```

完稿後把 `source` 改成可追溯的企劃／核定紀錄識別，再執行 `check`。完成模板後轉換不需改引擎程式，只需填同 schema 的欄位；若正式規則超出目前支援的條件語法，先補正式規格與 schema，不能用近似規則代填。

標記定義：**必填**＝正式資料不可缺；**選填**＝可留空但須採用其欄位規格；**待核定**＝欄位雖須填入合法值才可驗收，值必須由負責組員／團隊決議，本文件不代選。`pending` 可供未完成交付留白，正式展示路線的內容須由負責組確認後改為 `ready`。以下各列的範例都只是格式示意，不得當成核定內容或直接匯入正式包。

#### A. 規則 `rules`（評分組主責；#25、#26、#28、#29）

事件 ID 由規則鍵自動對應；命名格式：`main-{day}-{stepId}`、`action-{A|B|C}-{actionId}`、`core-{K1|K2|K3}`、`rescue-{A|B|C}`、`mother`。選項 ID 必須符合 `^[A-Za-z0-9_-]{1,64}$`。例：`main-1-daily`、`action-A-rationalAnalysis`、`core-K1`、`rescue-A`、`mother`；這些是程式骨架識別碼，不表示正式事件標題或選項已定。

| JSON 欄位 | 狀態 | 中文說明／合法格式 | 對應事件 ID | 格式範例（僅範例） |
| --- | --- | --- | --- | --- |
| `rules.initial.{A,B,C}.{H,T,R}` | 必填／待核定 | 三病患各自起始值；各為 0–100 整數。三個病患、三個指標都需填。 | 全局，影響全部事件及結局 | 範例：`"A":{"H":<待核定整數>,"T":<待核定整數>,"R":<待核定整數>}`；角括號需以核定整數替換。 |
| `rules.actionChoices.{patient}.{action}.{choice}.{H,T,R}` | 必填／待核定 | 五種 action：`rationalAnalysis`、`gentleCompanion`、`forcedPruning`、`coPlan`、`listenMemory`；A/B/C 每一個 action 至少一個 choice。choice 值為 H/T/R 部分差值物件，鍵可省略代表該指標不變，填入值須為整數（可正、負或 0）。AP 成本由候選引擎固定為每次 1；不要在 JSON 另造 AP 欄位。效果與每角色差異由評分組核定。 | 15 組 `action-{patient}-{actionId}`；對應 #24/#28 | 範例鍵：`"action-A-rationalAnalysis":{"EXAMPLE_choice":{"H":<待核定整數>}}`。ID／數值都須由組員替換；不是建議方向。 |
| `rules.mainSteps.{1..7}[].id` | 必填 | 每日一個以上主線節點，依陣列順序執行；同一天 ID 不重複，格式同識別碼。每個 step 的 choice 表不可為空。 | 每日 `main-{day}-{stepId}`，#24 | 範例：`{"id":"EXAMPLE_step","choices":{"EXAMPLE_choice":{"effects":{}}}}`（範例識別碼不可原樣交付）。 |
| `rules.mainSteps.{day}[].choices.{choiceId}.effects` | 必填／待核定 | 主線選項效果；物件可空，否則鍵為 A/B/C，值為各自 H/T/R 部分整數差值。只有核定會改數值時才填效果。 | 該日 `main-{day}-{stepId}` | 範例：`"EXAMPLE_choice":{"effects":{}}`；空物件表示此範例不示範數值效果，不是正式決策。 |
| `rules.coreChoices.{K1,K2,K3}.{choiceId}.cost` | 必填／待核定 | 核心選項 AP 成本只接受 `0` 或 `1`。 | `core-K1`、`core-K2`、`core-K3`，#26/#28 | 範例：`"cost":<0或1，依核定替換>`。 |
| `...grantsCore`、`...effects`、`...countsAsVisit` | 必填／待核定 | 分別為是否取得核心（boolean）、病患 H/T/R 效果物件、是否計探訪（boolean）。每個核心至少一個選項 `grantsCore:true`；失敗選項仍須填效果及探訪值。 | 三個 `core-*`，#26/#28 | 範例：`{"grantsCore":<true或false，依核定>,"effects":{},"countsAsVisit":<true或false，依核定>}`。 |
| `rules.failedCoreCanRetry` | 必填／待核定 | 核心失敗後能否重試，JSON boolean。要和最早開放日、截止日政策一致；不可由範例推定。 | K1/K2/K3 | 範例：`<true或false，依核定>`。 |
| `rules.neglect.{H,T,R}` | 必填／待核定 | 漏掉當日探訪時的夜間差值；整數部分差值物件。未定要填什麼時保留 TODO，不得把空白解讀為 0。 | 每日結算，#28 | 範例：`{"H":<待核定整數>}`。 |
| `rules.remainingAP`、`rules.finalRemainingAP` | 必填／待核定 | 一般日／Day 7 剩餘 AP 政策，各選 `allow`（可保留）或 `requireEmpty`（需用完）；分開核定。 | Day 1–5 / Day 7 換日提交，#28/#29 | 範例：`"remainingAP":"<allow 或 requireEmpty，由組員決定>"`。 |
| `rules.rescueChoices.{A,B,C}.{choiceId}.requiresCore`、`.delta` | 必填／待核定 | 每名病患的危機救援選項；核心前置 boolean、該病患 H/T/R 部分整數差值物件。每人至少有一個 `requiresCore:false` 的可用選項。 | `rescue-A`、`rescue-B`、`rescue-C`，順序依引擎 A→B→C；#25/#28 | 範例：`"EXAMPLE_rescue":{"requiresCore":<boolean，依核定>,"delta":{}}`。 |
| `rules.rescueCountsAsVisit`、`rules.crisisNight` | 必填／待核定 | 救援是否算探訪（boolean）；危機夜間是否結算（`skip`/`apply`）。 | Day 6 `rescue-*`，#25/#28 | 範例：`"rescueCountsAsVisit":<boolean>,"crisisNight":"<skip 或 apply>"`。 |
| `rules.motherEffects.{support,shutdown}` | 必填／待核定 | 支持／關閉裝置決策各自套用的病患 H/T/R 部分效果物件；物件可空，否則以 A/B/C 作鍵。 | `mother`，#25 | 範例：`"support":{},"shutdown":{}`；僅示意空物件形狀，效果尚未核定。 |
| `rules.finalNight` | 必填／待核定 | Day 7 最後夜間結算政策，僅 `skip` 或 `apply`。 | Day 7 `main-7-*` 後結算，#28/#29 | 範例：`"finalNight":"<skip 或 apply，由組員決定>"`。 |

#### B. 人格評分 `personality`（評分組主責；#27，依 #24 ID）

| JSON 欄位 | 狀態 | 中文說明／合法格式 | 對應事件 ID | 格式範例（僅範例） |
| --- | --- | --- | --- | --- |
| `personality.mapping` 的鍵 | 必填 | 以 JSON 字串化的鍵精確識別所有規則選項：`["main",day,stepId,choiceId]`、`["action",patient,actionId,choiceId]`、`["core",coreId,choiceId]`、`["rescue",patient,choiceId]`、`["mother",plan]`。選項 ID 改動須同步此表。完整鍵清單可由產生的 template／bundle check 對照。 | 所有主線、15 組 action、三核心、三救援及 `mother` | 範例鍵（只看形狀）：`["main",1,"EXAMPLE_step","EXAMPLE_choice"]`；實際 JSON 物件鍵需保留跳脫引號。 |
| `personality.mapping.{key}` | 必填／待核定 | 每個鍵填 `null`（明確不計分），或 `{scores,repeat}`。`scores` 可只列受影響軸；軸為 E/I、S/N、T/F、J/P，每個已列分數為正安全整數。同一軸不可同時加兩側。`repeat` 選 `always` 或 `once`。不得自行核定分數或重複計分政策。 | 鍵所指事件／選項，#27 | 範例：`{"scores":{"<核定軸>":<正整數>},"repeat":"<always或once，待核定>"}`；不計分範例：`null`（需由評分組明確核定不計）。 |
| `personality.unmapped` | 必填／待核定 | 未映射選項政策：`reject`（漏任何鍵即驗證失敗）或 `unscored`（允許漏鍵）；正式交付需由評分組明確選定。 | 全部人格映射鍵，#27 | 範例：`"<reject或unscored，待核定>"`。 |
| `personality.tie` | 必填／待核定 | 軸向同分政策：`lastChoice`、`fallback` 或 `unresolved`。與 `fallback` 一起核定。 | 結算人格 | 範例：`"<lastChoice|fallback|unresolved，待核定>"`。 |
| `personality.fallback[0..3]` | 必填／待核定 | 依序對應 E/I、S/N、T/F、J/P；每格填該軸其中一側或 `null`。共四格；不得沿用 fixture fallback。 | 結算人格，#27 | 範例：`["<E或I>","<S或N>","<T或F>","<J或P>"]`；只示意型別，請勿照填。 |

#### C. 劇情 `story`（文本組主責；#24/#25/#26/#29）

根節點固定為 `schemaVersion:"2.1-candidate"`、`source`、`speakers`、`assets`、`scenes`、`events`、`endings`；欄位不得增刪或改名。`source` 為非空字串，填交付版本／企劃核定依據識別，不代表自行核定。

| JSON 欄位 | 狀態 | 中文說明／合法格式 | 對應事件 ID | 格式範例（僅範例） |
| --- | --- | --- | --- | --- |
| `story.speakers[]` | 選填（使用角色時必填） | 每列只有 `id`、`name`；ID 為 1–64 字英數／底線／連字號、不得重複；name 為非空顯示名稱。場景台詞 speaker 必須能引用此 ID。 | 所有使用發言者的場景 | 範例：`{"id":"EXAMPLE_speaker","name":"範例角色（範例）"}`。 |
| `story.assets[]` | 選填（引用素材時必填） | 每列只有 `id`,`kind`,`path`；kind 為 `background`/`portrait`/`audio`；ID 合法且唯一；path 是 `frontend/public` 內相對安全路徑，實際存在、大小寫相符及授權另依素材驗收。 | 場景背景、立繪、語音 | 範例：`{"id":"EXAMPLE_BG","kind":"background","path":"assets/EXAMPLE_ONLY.png"}`；此路徑只是格式樣本。 |
| `story.scenes[]` 的 `id`,`name` | 必填（被引用場景） | ID 合法且唯一；name 非空。 | 任一 event 的 `scenes` 或 choice 的 `afterScenes`、結局場景 | 範例：`{"id":"EXAMPLE_scene","name":"範例場景（範例）"}`。 |
| `assetStatus`、`background`、`audio` | 必填 | `assetStatus` 為 `pending`/`ready`；background 為已登錄背景 asset ID 或 `null`；audio 是已登錄 audio asset ID 陣列。標記 ready 時要有完整台詞場景；素材 ready 的實際資產檢查按素材工具執行。 | 引用該 scene 的事件／結局 | 範例：`"assetStatus":"pending","background":null,"audio":[]`；pending 表示尚未驗收。 |
| `lines[]` 的 `speaker`,`text`,`portrait`,`audio` | 必填（場景台詞可為空陣列只限 pending） | 每列四欄：speaker 為登錄 speaker ID；text 非空台詞；portrait 為 portrait asset ID 或 null；audio 為 audio asset ID 或 null。ready 場景至少一行；語句不可用範例替代正式台詞。 | 該 scene 所屬事件／結局 | 範例：`{"speaker":"EXAMPLE_speaker","text":"範例台詞（不得作正式台詞）","portrait":null,"audio":null}`。 |
| `story.events[]` 的 `id`,`title`,`dialogueStatus`,`scenes` | 每個規則目錄事件皆必填 | ID 必須與 A 節事件 ID 完全一致；title 非空；status `pending`/`ready`；scenes 為已定義 scene ID 陣列。`ready` 事件需至少一個有台詞 scene；未完成用 `pending` 與空陣列，不得捏造內容。 | 每日 `main-*`、15 組 `action-*`、`core-K1..K3`、`rescue-A..C`、`mother`；#24–26 | 範例：`{"id":"main-1-EXAMPLE_step","title":"範例事件（範例）","dialogueStatus":"pending","scenes":[]}`。 |
| `events[].choices.{choiceId}.label`,`afterScenes` | 每個 rules choice 必填 | choiceId 必須與 rules 完全一致；label 為非空選項文字；afterScenes 為 scene ID 陣列，可空。不可額外增刪 choice。 | 對應同一 event ID；分支演出屬該選項 | 範例：`"EXAMPLE_choice":{"label":"範例選項（範例）","afterScenes":[]}`。 |
| `story.endings.{good,normal,bad}` 的 `title`,`dialogueStatus`,`scenes` | 必填 | 三種 key 固定；title 非空；status 為 `pending`/`ready`；scenes 引用場景陣列。ready 必須至少一個含台詞場景。正式結局名稱與文字由文本組交付、團隊採用。 | Good/Normal/Bad，#29 | 範例：`"good":{"title":"範例結局名（範例）","dialogueStatus":"pending","scenes":[]}`。 |

#### D. 結局判定 `endings`（評分組主責；#29，對齊 #25/#28）

| JSON 欄位 | 狀態 | 中文說明／合法格式 | 對應事件 ID | 格式範例（僅範例） |
| --- | --- | --- | --- | --- |
| `endings.good`、`endings.bad` | 必填／待核定 | 各為條件樹。條件可用 `{"kind":"all"或"any","conditions":[1–100個條件]}`、`{"kind":"stat","patient":"A|B|C","stat":"H|T|R","op":"eq|gte|lte|gt|lt","value":0–100整數}`、`{"kind":"core","core":"K1|K2|K3","value":true|false}`、`{"kind":"mother","plan":"support|shutdown"}`。巢狀深度最多 12。完整邊界與不同路線案例須由評分組交付；不接受把 fixture 條件當正式設定。 | Day 7 提交與三結局，#25/#28/#29 | 格式例（禁止採用）：`{"kind":"stat","patient":"A","stat":"H","op":"gte","value":<待核定整數>}`。 |
| `endings.overlap` | 必填／待核定 | Good 與 Bad 同時成立時選擇 `good` 或 `bad`，由評分組明定；Normal 是兩者皆不成立時的候選後備，不另填門檻。 | Day 7 結算，#29 | 範例：`"<good或bad，待核定>"`。 |

**交付／轉換順序：** 先由文本組固定 event/choice/scene/speaker/asset ID 並填 `story`；評分組依同一批 ID 填 `rules`、完整 `personality.mapping` 及 `endings`；核定缺口在來源 Issues 記錄決定人、日期與依據後才填，不得以空值推成 0/false。之後跑：

```sh
npm run v21:bundle -w backend -- check stories/v21-official-candidate.json
```

check 會驗證欄位形狀、事件／選項／人格映射交叉引用與結局語法。它不驗證分數平衡、結局品質／可達性、正式採用或素材授權；未完成交付不得標 ready，也不能把合成資料驗收當正式內容驗收。標為正式前，需由文本／評分組及團隊各自確認版本。空白或 TODO 一律是**待交付**，不是 0、false、沿用 2.0 或允許工程自行決定。

## 3. 具體程式差異（不宜直接全域替換 15/21）

| 模組 | 必須調整 | 可保留 |
| --- | --- | --- |
| V2GameState.ts、V2Schedule.ts | 7 天、危機日 6、每日結算／AP 重設，移除共振、延遲承諾等舊機制；新狀態只保留必要欄位 | 不可變更新、數值範圍、訪問紀錄、AP 扣除 |
| V2Actions.ts、V2ActionEngine.ts | 五種行動；forcedPruning 舊違規回呼會拒絕未核定行動，需按新規則處理；不可保留舊 D/M/W 代價 | 共用效果定義與合法性判斷模式 |
| V2EarlyEvents.ts、V2MidEvents.ts、V2PostCrisisEvents.ts | 改為新版主線、一次性核心事件及截止日；不能只搬動舊 day8/9/10 核心，舊前置與效果均需核對 | 事件識別碼、原子套用與重複阻擋概念 |
| V2Crisis.ts、V2Care.ts、V2PersonalitySkills.ts | Day 6、順序救援、兩種裝置方案；移除舊技能、容器／代理照護、撤離方案及證據門檻 | 救援階段完整性驗證 |
| V2Personality.ts | 現行 Day 15 鎖定，須移至新版核定時點；同分策略待確認 | 8 軸累積、命令防重複計分 |
| V2FinalReport.ts | Day 7，三種互斥完備結局；舊 Good H≥80、T≥80、R<30 等不能照搬；新版 Bad ID 編號由 04 改為 03，避免沿用舊 03_entangled | 一次提交、終局鎖定、最終數值快照 |
| V2Game.ts、V2AvailableCommands.ts、V2Routes.ts | 新指令種類/欄位與事件表；舊 router 只接受特定欄位，通用行動 choiceId 若需加入要同步契約；合法指令仍以後端判斷 | commandId、revision、不可竄改的候選設定、HTTP 形式 |
| V2Story.ts、validate-v2-story.ts、劇情 JSON | 新版日程、事件 ID、結果演出、危機、結局契約；舊 compiler 含 1–21 天、舊指令及結局 ID 驗證 | speakers/assets/scenes/lines、引用驗證、pending、presentation 追蹤 |
| frontend/src/api/v2GameApi.js | 目前強制檢查 D/M/W/evidence；新版不能直接刪除後端欄位而不改驗證 | client、重試、同步鎖、演出 tracker |
| V2StoryGame.jsx、TitleScreen.jsx、V2DevConsole.jsx | 21 天文案、15 天危機樣式、人格鎖定、技能、舊報告及證據顯示；配合新的 API view | 主選單、續玩、演出、素材、通用選項與狀態畫面 |

## 4. 建議整合順序

1. 核定 2.1 規則及交付表，保留 2.0 基準 commit；以獨立分支進行新規格，禁止改現行公開 demo 的設定直到驗收。
2. 建立最小新版引擎與測試資料：日程、行動、主線／核心、人格、危機、報告；只使用明確核定規則，不使用舊候選代替。可用明確標記的合成 fixture 測試，不當作正式台詞。
3. 串接新版 HTTP/view 與劇情驗證；前端同步調整契約。若採版本化路由或 profile，必須明確區分舊新存檔；不做舊存檔自動轉換。部署方式需視最終改動量選定，避免同時維護兩套正式系統。
4. 整合文本組交付 JSON、素材與計分表；不要在另一分支先重寫同一份正式劇情。先驗證舊測試可保留的基礎行為，再以新版 fixtures 驗收。
5. 獨立 PR 審查，測試全部通過後才更新 Render。合併前確認組員有無同時改相同檔案；必要時於展示前凍結內容。

## 5. 期末展示必要驗收（正式 2.1 資料尚未驗收）

| 案例 | 預期 |
| --- | --- |
| 建立新局 | Day 1、AP5、核定初始數值；版本正確 |
| 主線 | 每日固定順序、只觸發一次、0AP；不漏演出 |
| 一般行動 | 每位病患五種、每次 1AP、效果對應核定表、0–100 邊界；AP0 不得再扣 |
| 核心事件 | K1 Day2、K2 Day3、K3 Day4 起；Day5 截止；各自一次性及核定重試政策 |
| 換日 | Day1–5、Day7 AP 與結算正確；剩餘 AP 行為照核定政策；忽略不重複 |
| 人格 | 八軸分數一致、同分與零分依核定規則、16 種可判定、重送不重計；人格不得直接決定結局 |
| Day6 | 不出現一般行動；三人依序救援；有／無核心分支；只允許支持／關閉；不得提前換日 |
| Day7 | 最後治療與告別，結算後只能有 Good/Normal/Bad 之一；門檻等號、重疊、後備、最低最高數值均測試 |
| 終局 | 重送提交不改變結局，其他指令拒絕，沒有舊個別後日談或技能 |
| 多人與網路 | 三局隔離、同 revision 競爭、同 ID 重送、同步失敗鎖定、刷新恢復；舊 ID 不誤認新版 |
| 畫面 | 主線與選後演出依序播放，素材實際可載入，非正式 placeholder 不出現在展示路線 |
| 三種路線 | 各以真實 HTTP 指令 Day1→7 走完，記錄 route、最終 H/T/R、K、MBTI、結局；再各自以瀏覽器走完 |
| 部署 | Render 啟動、health、首頁、新版 API、版本確認；部署後重整續玩、試玩至少一條完整路線 |

### 現在可執行的通用檢查（現行 2.0）

```sh
npm ci
npm run typecheck --workspace backend
npm test --workspace backend
npm test --workspace frontend
npm run build
npm run story:validate:v2 --workspace backend -- ./stories/v2-story.json
node --test scripts/check-v2-assets.test.cjs
node scripts/check-v2-assets.cjs
```

完整矩陣及部署 smoke test 以 [.github/workflows/ci.yml](../.github/workflows/ci.yml) 為準。2.1 的驗收需替換為核定的新 fixture 與路線；舊版通過不能代表新版完成。

## 6. 展示操作／回復

- 確認 Render 自動部署成功的提交與 GitHub main 相符；若無法查 Render dashboard，至少驗證可辨識新版功能的實際操作，不把單純 HTTP 200 當新版驗收。
- 展示前開啟網站、健康檢查並建立新局；免費主機冷啟動可能延遲，重新部署可能清除會話。不要在實際展示使用正在測試的他人存檔。
- 預備本機備援：依版本 README 設定環境變數、執行 npm ci / npm run build / npm start；本機與公開站分開建立測試局。
- 如新版阻擋展示，優先修復可重現的必要流程；需回復時由團隊確認回復至先前已驗收的部署及對應劇情，不能聲稱 2.0 就是 2.1。
- 建議交付節點（非團隊承諾）：先凍結規則，再整合，再進行三條全程驗收，最後保留展示彩排與修正時間。
