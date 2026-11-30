# 植心溫室前端介面示範模板

這份模板供前端同學試用與討論，包含起始畫面、拉繩開燈、設定、劇情閱讀、選項與頭像區。範例劇情及圖片不是已確認的正式遊戲內容。

## 啟動

在專案根目錄執行：

```powershell
npm ci
npm run dev --workspace frontend
```

開啟終端顯示的 Local 網址，預設為[本機首頁](http://127.0.0.1:5173/)。拉繩開燈後可開始本機示範，僅需前端開發伺服器。

## 修改位置

| 檔案 | 用途 |
| --- | --- |
| `../../App.jsx` | 畫面切換、本機存檔與設定 |
| `TitleScreen.jsx` | 拉繩、光源、主選單與設定 |
| `StoryGame.jsx` | 頭像、逐字對話、選項、紀錄及暫停 |
| `GreenhouseScene.jsx` | 既有背景場景 |
| `styles/` | 模板樣式 |
| `../../stories/` | 本機示範劇情 |
| `../../../public/assets/` | 預覽素材 |

現行 V2 串接見[前端交接說明](../../../../docs/V2_FRONTEND_INTEGRATION.md)。獨立模板的歷史說明保存在[原型分支](https://github.com/wuguanyou/Story_game/blob/prototype/greenhouse-ui/docs/FRONTEND_UI_HANDOFF.md)。

## 驗證

```powershell
npm run build
npm test --workspace frontend
```

本機示範以靜態分支劇情運作。畫面試用與採用決議由 [Issue #7](https://github.com/wuguanyou/Story_game/issues/7) 追蹤，正式 API 整合由 [Issue #35](https://github.com/wuguanyou/Story_game/issues/35) 追蹤。
