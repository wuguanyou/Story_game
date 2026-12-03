# V2 劇情資料交付指南

V2 劇情 JSON 提供演出資料與玩家可見的選項文字。AP、數值效果、事件排程、選項條件及人格計分由 V2 引擎處理。V1 的 `GAME_STORY_FILE` 與 [STORY_GUIDE](STORY_GUIDE.md) 仍適用於 V1。

## 正式累積劇情與測試 Fixture

累積式正式 V2 劇情資料位於 [v2-story.json](../backend/stories/v2-story.json)，目前已整合**序章至第 21 天**完整 21 天主線、滿月危機、16 種人格技能、六種結局＋普通後備與 15 項個人後日談。逐句台詞與選項標籤取自《植心溫室_2.0_完整修訂企劃_字體與文字校正版.pdf》第 4、7、8、9～25 頁。場景名與摘要用來整理企劃所載情節，供組員辨認段落；未提供的正式台詞與素材一律標記 `pending`。

既有的測試 fixture（[v2-prologue-day02.json](../backend/stories/v2-prologue-day02.json) 與 [v2-crisis-ending.fixture.json](../backend/stories/v2-crisis-ending.fixture.json)）保留用於契約回歸驗證。

| 批次 | 來源頁 | 已錄入 | 待交付 |
| --- | --- | --- | --- |
| 序章 | 4 | 新聞、P-017 監視器、林序房間共 5 句引文，3 個選項，選後巴士轉場（`afterScenes`），錄影帶曝光延遲後果（`outcomes`） | 完整逐鏡台詞、巴士轉場正式台詞與音效、背景／立繪、新聞雜訊／警報／植物摩擦音檔與觸發點 |
| 第 1 天 | 9 | 入院考核 1 句白衡台詞，3 個選項與選後場景掛鉤，`after: ["prologue"]` 同日順序，深夜窗邊白花夜間結果 | 葉眠的提醒與選後對話、窗邊白花演出台詞、入院場景素材 |
| 第 2 天 | 9 | 沈霧 1 句台詞，3 個選項與選後場景掛鉤，夜間玻璃破裂的兩種結果（主動求助／葉眠代處置） | 各選項後續台詞、夜間兩種照護正式台詞、場景與音效素材 |
| 第 3 天 | 10 | 夏藤 1 句台詞（「你走了以後，還會回來嗎？」），3 個選項與選後場景掛鉤 | 赤野在隔壁砸壞水壺的旁白／音效演出、各選項後續台詞、場景與素材 |
| 第 4 天 | 10、21 | 葉眠 1 句台詞（「數字下降，不代表他們真的好起來。」），3 個選項與選後場景掛鉤；第 4 天夜間約定守約／失約結果（`night_day4_promise_kept`／`missed`） | 白衡展示資金報表的台詞、各選項後續台詞、約定守約／失約夜間台詞、場景與素材 |
| 第 5 天 | 11 | 赤野 1 句台詞（「誰准你們翻我的東西？」），3 個選項與選後場景掛鉤；T≥25 透露妹妹與信任不足收起照片兩項延遲後果（`day5_sisterDisclosed`／`day5_needsTrustFollowup`） | 各選項後續台詞、透露妹妹與收起照片詳細對話、捕蠅草音效與場景素材 |
| 第 6 天 | 11 | 夏藤的信 1 句引文（「我會變乖，請不要走」），3 個選項與選後場景掛鉤 | 夏藤互動與各選項後續台詞、場景與素材 |
| 第 7 天 | 4、12、21 | 白衡 1 句台詞（「你沒有閱讀權限。」），`day7` 3 個選項及 `backupE1`（西翼監視器備份）與選後場景掛鉤；夜間共振（`night_resonance`）與 R≥80 警報（`night_alarm_A/B/C`） | 西翼監視器與 P-000 病歷花紋演出、白衡局部說明及各選項後續台詞、檔案室陪同演出、場景與素材 |
| 第 8 天 | 12 | 沈霧 1 句台詞（「我不想再把自己交給任何人。」），`day8` 3 個選項與選後場景掛鉤，`makeupCoreDay8`（補做 K1）於完成或略過主事件後銜接 | 被撕毀日記的完整演出、各選項後續台詞、過度保護拒絕其他照護者差分、場景與素材 |
| 第 9 天 | 13 | `day9` 3 個選項（陪整天／安排獨處任務／請葉眠陪伴）與選後場景掛鉤，`makeupCoreDay9`（補做 K1，不因 `day9` 受阻）／`makeupCoreK2Day9`（基準設定下補做 K2） | 夏藤想取消其他工作與藤蔓向宿舍延伸演出、各選項後續台詞、K2 達標／未達標區分演出、場景與素材 |
| 第 10 天 | 13、21 | 赤野 1 句台詞（「我活著，她卻不在。」），`day10` 3 個選項與選後場景掛鉤、`makeupCoreDay10`（補做 K1／K2，不因 `day10` 受阻）／`makeupCoreK3Day10`（基準設定下補做 K3），以及 `trustFollowupDay10` 與 `day10_trustFollowup`（僅於 `acceptanceMidCandidate` 等啟用候選規則時出現） | 赤野道別信與妹妹最後一通電話演出、各選項後續台詞、補信任觸發事件正式台詞、場景與素材 |
| 第 11 天 | 14、21 | 白花 1 句引文（「你終於回來了」），`day11` 5 個選項（安置三名病患、追查電源 `E3`、觸碰白花）與選後場景，`day11_childhoodFlashback` 結果演出、`makeupCoreDay11`（不因 `day11` 受阻）及 `trustFollowupDay11` | 停電與植物朝中央溫室生長演出、各選項後續台詞、童年閃回詳細記憶畫面、補信任對話台詞、場景與素材 |
| 第 12 天 | 14、21 | 葉眠 1 句台詞（「我曾經也是病患。痛苦沒有消失，只是被集中起來。」），`day12` 3 個選項與選後場景掛鉤、`makeupCoreDay12`（不因 `day12` 受阻）及 `trustFollowupDay12` | 葉眠手臂紋路演出、無 E1/E2 遭拒作證差分、各選項後續台詞、鑰匙與協助 L 交付演出、補信任對話台詞、場景與素材 |
| 第 13 天 | 15、21 | 白衡 1 句台詞（「我等你回來，已經等了很多年。」），`day13` 3 個選項、`day13_originExplained` 身世資訊結果演出、`backupE3`（補查 E3 設備圖）、`makeupCoreDay13`（不因 `day13` 受阻）及 `trustFollowupDay13` | 地下研究室找到 P-000 童年照片演出、白衡邀請接替母株與各選項後續台詞、W≥3 無鑰匙遭拒差分、補信任對話台詞、場景與素材 |
| 第 14 天 | 7、15 | `day14`（補做 K1／K2／K3、`prepareIsolation` 準備隔離設備、`bookBackup` 預約外援）與選後場景掛鉤，及 `trustFollowupDay14`（截止至第 14 天） | 沈霧交備用鑰匙／夏藤送紙花／赤野修緊急燈、未完成核心之疏離或焦慮差分、「備份資料」分支、補信任對話台詞、場景與素材 |
| 第 15 天（滿月危機） | 8、16、20 | 赤野 1 句台詞（「我不值得被救」）、進入危機警報 `crisis_alarm`（對應 `crisis.stages.inactive`）、`crisisBegin`／`crisisRescueA/B/C`／`crisisPersonalitySkill`／`crisisProceedMotherPlant`／`crisisMotherPlant`、危機 4 階段・9 救援・4 母株專用區塊、16 個人格技能 `crisis_skill_*` 與 3 項不可逆傷害 `crisis_injury_*` | 滿月危機警報與走廊根系演出、三人救援各路線與藤蔓優先纏住主角差分、16 個人格技能觸發演出、母株四方案與不可逆傷害台詞、場景與暗紅警報／心跳音效 |
| 第 16 天 | 16 | `day16` 3 類選項（優先治療傷者 A／B／C、修復設備、聯絡外部照護取得轉診安排）與選後場景掛鉤 | 溫室玻璃破碎與葉眠清點病患、林序首次在病歷寫下名字、不可逆植物化痕跡差分、各選項後續台詞、場景與素材 |
| 第 17 天 | 17 | `day17` 3 類選項（共同活動、個別專業治療 A／B／C、安排其他照護者 A／B／C）與選後場景掛鉤 | 沈霧主動開門／夏藤獨自吃飯／赤野修窗框與核心未完成時之拒絕交流／依附／沉默差分、各選項後續台詞、場景與素材 |
| 第 18 天 | 14、17、21 | `day18` 3 個選項（公開錄音取得 E5、私下要求白衡停研、保留紀錄換取資源）與 `makeupL`（補取葉眠作證 L）及選後場景掛鉤 | 顧岑錄音與林序養母協助離院揭露、白衡動機獨白、保留紀錄後失去當日公開 E5 限制演出、補作證 L 對話、場景與素材 |
| 第 19 天 | 18 | `day19` 3 類選項（協助規劃 A／B／C、承諾永遠陪伴 A／B／C、安排轉診 A／B／C）與選後場景掛鉤 | 三人願望演出與低 H 者只敢寫在紙上差分、各選項後續台詞、場景與素材 |
| 第 20 天 | 18 | 沈霧／夏藤／赤野 3 句原文台詞、`day20` 3 類選項（告別 A／B／C、申請留院 `Stay`、完成外部證據移交 `Publish`）與選後場景掛鉤 | 低信任者僅留簡短便條差分、容器路線三人承諾持續研究演化、各選項後續台詞、場景與素材 |
| 第 21 天・結局與後日談 | 19、22～25 | 葉眠 1 句原文台詞（「你找到自己想成為的植心師了嗎？」）、`day21`（整理證據、最後道別 A／B／C）與 `day21SubmitReport`、`endings` 6 種結局（含 PDF pp.22–24 全部 8 句原文台詞）＋`fallback_ordinary`、`epilogues` 3×5 共 15 筆個人後日談 | 結局 02 過多轉移記憶損失差分、結局 03 三病患專屬版本、結局 04 單人失敗仍保留他人後日談演出、6 結局專屬色調與配樂、UI／音效與正式素材 |

## 格式

> [!IMPORTANT]
> `summary` 僅供企劃與開發對照，可寫入觸發條件、隱藏數值與後續天數劇情，正式畫面不會顯示。玩家看得到的欄位只有台詞 `lines`、事件／結果 `title`、選項 `label` 與場景 `name`；這四類文字不要寫入數值門檻、`K1`～`K3`／`E1`～`E5`／`L` 等代號、「延遲後果」或「待核定」字樣（企劃 p.6、p.7）。場景尚無台詞時，正式畫面顯示「（本段正式台詞製作中）」。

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
npm run story:validate:v2 --workspace backend -- ./stories/v2-story.json
$env:V2_CANDIDATE_PROFILE = 'acceptance'
$env:V2_STORY_FILE = (Resolve-Path 'backend/stories/v2-story.json').Path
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
- 驗證器禁止同一引擎結果事件同時綁定專用區塊（`crisis.*`／`endings`／`epilogues`）、`outcomes` 或危機選項的 `afterScenes`（包含第 14→15 天換日自動發出的警報事件 `crisis_alarm` 與 `crisis.stages.inactive`、以及 `personalitySkill` 選項 `afterScenes` 與 `outcomes.crisis_skill_*` 之互斥）。解析結果演出時以專用區塊優先、`outcomes` 為後備。

試跑可依序選序章（觸發巴士轉場 `busTransition`）、第 1 天（觸發選後場景），花完當天 AP 後換日（觸發第 1 天深夜白花），再選第 2 天（結夜觸發主動求助或葉眠代處置）、第 3～4 天（驗證守約／失約與設備／病歷解鎖）、第 5 天（驗證信任門檻分支）、第 6～7 天（驗證 `E1` 備份與 `E2`／`showTape`）、第 8～10 天（驗證 K1–K3 與 `needsTrustFollowup` 補核心）、第 11～13 天（驗證 `day11_childhoodFlashback`、`E3`／`L`／鑰匙、`W≥3` 地下室門檻與 `day13_originExplained`）、第 14 天（驗證 `prepareIsolation`、`bookBackup` 與進第 15 天自動發出 `crisis_alarm`）、第 15 天（危機階段進度、三人救援、可選技能與母株方案）、第 16～20 天（包含第 18 天 `makeupL`）以及第 21 天（最終日行動與 `submitReport`）。交付下一批正式台詞／素材時附上覆蓋與試跑結果。

## 引擎與正式企劃差異清單（不擅自修改規則）

核對《植心溫室_2.0_完整修訂企劃_字體與文字校正版.pdf》與現有 V2 引擎（`acceptance` 候選設定，目前維持既有規則不變，待規則差異分析完成後再決定調整）時，發現以下差異並記錄如下：

1. **第 4 天「轉移療法的母株代價暫不直接顯示」（企劃 p.10）**：API 回應 `state.M` 目前直接回傳完整數值，尚未於第 15 天前遮罩；建議待團隊核定資訊揭露規則後由 API 遮罩或前端於第 15 天前隱藏。
2. **第 5 天赤野信任判定時點與第 10 天補信任事件（企劃 p.11）**：原 `acceptance` 仍採 `day5TrustTiming: "beforeChoice"` 與 `day10TrustFollowup: "disabled"`（不更動既有基準）；[v2-story.json](../backend/stories/v2-story.json) 已預先掛入 `trustFollowupDay10`～`trustFollowupDay14` 與 `day10_trustFollowup`（標記 `pending`），僅於 `acceptanceMidCandidate` 等明確啟用 `day10TrustFollowup: "freeDialogue"` 的候選設定時才會出現（待團隊核定）。
3. **K2 補做（企劃 p.7、11、13）**　兩組候選均允許未選獨立練習者依各自窗口補做，維持 1 AP 與 T≥50。第 9 天直接取得 K2 仍須曾選獨立練習及選擇前 T≥50。已在獨處任務取得 H+8／T+8／R−8／D−20 者，補做時只取得 K2。
4. **第 7 天檔案室限制與葉眠陪同（企劃 p.4、p.12）**：`W >= 3`（或 `earlyArchiveRestriction: "requireEscort"`）需 `archiveEscort` 陪同，但 `server.js` 預設未提供 `archiveEscort` 回呼且尚無玩家請求陪同指令；建議待團隊確認陪同觸發條件與 API 指令。
5. **第 1 天追問西翼「取得調查入口」與序章錄影帶曝光（企劃 p.4、p.9）**：`westWingInquiry` 目前僅記錄旗標而不阻擋第 7 天進檔案室，`exposeV2PrologueTape` 亦尚未接入 HTTP 自動觸發時機；建議待團隊確認為演出差分或硬性門檻及曝光觸發點。
6. **第 8、10 天信任門檻作用範圍（`trustGateScope`，企劃 p.12、p.13）**：`acceptance` 採 `"coreChoice"`（`T<50` 仍露出主事件與非核心選項），與企劃「T≥50 時」觸發主劇情的條件範圍（`coreChoice`／`wholeEvent`）尚待團隊核定。
7. **第 8 天過度保護與第 9 天高依賴的後續旗標／差分（企劃 p.12、p.13）**：`day8/keepSecret` 尚無「拒絕其他照護者」專用旗標；`day9/alone` 未達 K2 門檻時目前沒有區分取得／未取得 K2 的引擎事件 ID；`B.D≥60` 於第 15 天「藤蔓優先纏住主角」尚無專屬事件或救援順序限制（均標記 `pending`）。
8. **第 9 天「陪整天（額外 2 AP）」成本（企劃 p.13）**：`acceptance` 採 `day9AllDayCost: 3`（另一候選為 `2`，見 Issue #28），尚待團隊核定。
9. **第 12 天無證據拒絕作證分支與「失去當日協助」（企劃 p.14）**：無 `E1`/`E2` 時引擎直接拒絕 `askTestimony`（無法觸發「否則她拒絕」的選擇與演出，標記 `pending`）；`deferToDirector` 目前僅扣 `W-2`，尚無「失去當日協助」的狀態或自由行動限制。
10. **第 13 天地下室重檢與切斷支根效果（企劃 p.14、p.15）**：`acceptance` 採 `basementAccess: "recheck"`（無鑰匙且 `W=2` 先選 `backupE4` 升到 `W=3` 會阻擋同日 `backupE3`）與 `cutRootsBlocksE3Backup: true`（已具 E3 時無其他調查機會可扣除）；`W≥3` 且無鑰匙遭封鎖時目前僅不露出事件，無對應遭拒演出（標記 `pending`）。
11. **核心補做次數／窗口與第 14 天「備份資料」、外援成本及核心差分（企劃 p.7、p.15）**：`acceptance` 採 `coreMakeupLimit: "perCoreOnce"`、`coreMakeupWindow: "days8To14"`（目前於劇情檔採逐日綁定避免主事件日前提前露出 K2／K3）與 `bookBackupCost: 1`；第 14 天尚無「備份資料」指令（標記 `pending`）及依核心狀態切換「疏離或焦慮」場景變體的契約欄位；`evacuationRequiresBackup: true` 仍屬候選未核定（見 Issue #25／#29）。

12. **第 17～20 天與結局 02／03 狀態變體尚未實作（企劃 p.17～18、22～23）**：第 17 天核心未完成之拒絕交流／依附／沉默、第 18 天保留紀錄換取資源時「失去 E5 當日公開機會」、第 19 天低 H 者只敢寫在紙上、第 20 天低信任簡短便條與容器路線三人承諾、結局 02 過多轉移之記憶損失以及結局 03 依高依附對象區分之三病患專屬版本，目前尚無引擎場景變體切換契約，均標記 `pending`、不更動既有規則。

## 正式交付阻礙與危機驗收

- 第 15 天夜間仍採用兩組候選的危機後結算。企劃 p.25 數值可由略過夜間的測試重現，夜間與救援探訪口徑待 #25／#28 決議。見 [數值對照](V2_RULES_DECISION_CASES.md#9-第-15-天夜間結算a2)。
- MBTI 選項計分表（#27）與強制修剪違規判準（#28）優先交付。正式入口缺少選項計分表與修剪違規判定，因此第 15 天技能與強制修剪仍需依正式規格重新驗收。
