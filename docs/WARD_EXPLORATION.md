# 2.1 走廊、房間與功能配置

這是原生 SVG 製作的 2.5D 透視草圖，供團隊確認空間、動線與功能位置；尚非正式美術交付。未新增 WebGL 或第三方圖像素材。

## 每日流程

今日主線 → 播完選後演出 → 走廊選房 → 房間內照護／核心事件 → 返回走廊 → 結束今日。

- 西側：101 沈霧病房、102 夏藤病房。中央轉角箭頭通往東側。
- 東側：103 赤野病房、B01 設備室。反向箭頭返回西側。
- 進房會切換室內背景，照護選項只顯示該房病患。多選項行動及核心事件另展開選擇；一般照護不再重複呈現「病患 × 行動」清單。
- 主線與待播演出期間不開放走廊，不可跳過劇情直接執行照護。
- 第六天只開放後端回傳的當前救援病房。三人救援完成後才開設備室，處理裝置；危機結算後回走廊進入第七天。

## 功能位置

| 位置 | 功能 |
| --- | --- |
| 左上 | 天數、AP、當前階段 |
| 右上 | 病歷、對話紀錄、選單 |
| 房門 | 點擊／鍵盤 Enter 或空白鍵進入；未開放門保留提示 |
| 走廊轉角 | 箭頭切換東西側 |
| 房間左上 | 返回走廊 |
| 房間右側 | 該病患五種照護與後端允許的核心／救援選項 |
| 畫面下方 | 劇情與頭像；正式台詞沿用資料包，不編造新文本 |
| 走廊右下 | 結束今日／第七天提交評估；有剩餘 AP 時換日需確認 |
| 選單 | 繼續療程、重新同步、返回主選單 |
| 連線異常提示 | 重試連線；結果未確認前鎖定行動 |

手機版另提供房間與轉角文字按鈕，保持可點範圍與可讀性；SVG 房門仍可操作。遊戲選單可用 Escape 開關。

## 狀態與規則

- 走路、轉角、進出房間僅修改前端位置，不呼叫遊戲指令、不扣 AP；照護費用及合法指令仍由七天 API 決定。
- `greenhouse-v21-location-<gameId>` 保存當天走廊與房間；重整可恢復。換日、損壞的存檔或救援對象改變時，位置會回到合法走廊。
- 房間資料不是新遊戲規則。設備室的開放與救援先後由後端可用指令決定，前端不自行解鎖。
- 伺服器進度仍為記憶體會話，重啟會清除；本機位置存檔不等於永久遊戲存檔。

## 六張 SVG 與原始碼

- [西側走廊](../frontend/public/assets/ward-sketches/corridor-west.svg)
- [東側走廊](../frontend/public/assets/ward-sketches/corridor-east.svg)
- [沈霧病房](../frontend/public/assets/ward-sketches/room-a.svg)
- [夏藤病房](../frontend/public/assets/ward-sketches/room-b.svg)
- [赤野病房](../frontend/public/assets/ward-sketches/room-c.svg)
- [設備室](../frontend/public/assets/ward-sketches/room-device.svg)

繪圖來源：[WardScene.jsx](../frontend/src/components/greenhouse/WardScene.jsx)，房間與權限：[wardLayout.js](../frontend/src/components/greenhouse/wardLayout.js)，串接：[V21StoryGame.jsx](../frontend/src/components/greenhouse/V21StoryGame.jsx)。執行 `npm run sketches:export` 重新輸出可供美術同學編輯的 SVG；`npm run build` 會一併輸出。

測試包含位置恢復、換日重設、非法房門、鍵盤進房、走動不送指令，以及 Chrome 桌面／手機七天三結局流程。`scripts/check-v21-release.mjs` 由正式首頁操作病房、轉角與設備室，另斷言走動不產生指令。
