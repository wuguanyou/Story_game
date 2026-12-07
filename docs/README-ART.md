# 植心溫室 V2｜劇情插圖說明

文案組只需編輯 `backend/stories/v2-story.json`，即可指定角色立繪、表情與背景，不需要修改前端程式。

## 1. 角色與表情

目前三位角色皆有 `i`（默認）、`s`（微笑）、`h`（憎惡）三種表情。

| 角色 | speaker | 默認 i | 微笑 s | 憎惡 h |
| --- | --- | --- | --- | --- |
| 沈霧（A） | `shenWu` | `A-i` | `A-s` | `A-h` |
| 夏藤（B） | `xiaTeng` | `B-i` | `B-s` | `B-h` |
| 赤野（C） | `chiYe` | `C-i` | `C-s` | `C-h` |

## 2. 插入立繪

在 `scenes` 中找到對應場景，於 `lines` 的台詞內填入 `portrait`：

```json
{
  "speaker": "shenWu",
  "text": "……你來了。",
  "portrait": "A-s",
  "audio": null
}
```

此例會顯示沈霧的微笑立繪。更換 `portrait` 即可切換表情；填 `null` 則不顯示角色。中央立繪與左下角頭像共用圖片，無須另外裁切。

> 逐句演出會切換立繪；目前一般事件畫面只顯示第一句的立繪。

## 3. 插入背景

在場景的 `background` 欄位填入背景圖片 ID。例如圖片為 `corridor.PNG`：

```json
"background": "corridor"
```

背景作用於整個場景；填 `null` 則使用預設溫室畫面。請依實際已交付的圖片名稱填寫。

## 4. 新增素材

| 素材 | 放置位置 |
| --- | --- |
| 角色立繪 | `frontend/public/assets/characters/` |
| 場景背景 | `frontend/public/assets/backgrounds/` |

圖片 ID 即檔名（不含副檔名），注意大小寫。請直接放在對應資料夾內，避免重複檔名。執行 `npm run art:sync` 或已設定自動同步的 `npm run dev` 即可登記新圖片，不需手動修改 `assets` 清單。

提交前請確認圖片與劇情 JSON 一併提交。序章巴士轉場的三人立繪測試台詞僅供展示，正式劇情完成後可移除。
