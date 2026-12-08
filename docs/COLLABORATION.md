# GitHub 小組協作

- 前端：`frontend/src/App.jsx`、`frontend/src/components/`、`frontend/src/api/`、`frontend/src/styles.css`
- 劇情：正式劇情為後端劇情 JSON，放在 `backend/stories/`；`frontend/src/stories/` 只放本機示範資料（先讀 `docs/STORY_GUIDE.md`）
- 美術：`frontend/public/assets/`
- 後端：`backend/src/`（遊戲系統在 `backend/src/game/`）
- 文件：`README.md`、`docs/`

## 版本協作（2026-12-09）

- `main` 保留目前 2.0 公開試玩；2.1 候選基礎集中 [Draft #93](https://github.com/wuguanyou/Story_game/pull/93)，未核定前不合併／部署。正式交付範圍依 #37 確認。
- 2.1 文本／評分交付以[候選資料包操作](https://github.com/wuguanyou/Story_game/blob/49210956efc719ddf88bd26c7ee63bcc64e66b83/docs/V21_LOCAL_PREVIEW.md)及[整合準備](V21_INTEGRATION_READINESS.md)為參考。正式素材維持原 Credits 流程；不得將合成範例當核定資料。
- 目前待辦與狀態統一以 Issues 為準；舊版紀錄保留供追溯。各組員先確認相依與分支，避免同時修改相同正式資料。

## 分支流程

1. `git pull origin main`
2. `git switch -c feat/story-ch01`（名稱依工作調整）
3. 修改並測試，使用 `git add .`、`git commit -m "feat: add story nodes"`。
4. `git push -u origin feat/story-ch01`
5. GitHub 建 Pull Request，至少一位其他組員確認後合併。

每項工作先開 Issue，分支與 PR 引用 Issue。不要直接推送未審核的修改到 main。

README 記錄「怎麼用」，DEVLOG 記錄「做了什麼」，DECISIONS 記錄「為何這樣決定」，Issue 記錄「誰要做什麼」，請避免同一件事重複寫五份。

不要提交 `.env`、密碼、Token、真實個資、`node_modules`。

## 美術素材與 Credits

- 優先使用組員自製圖片，並記錄製作者。
- 使用外部圖片前，先確認授權允許預定用途。記錄原作者、來源網址及授權方式。二次修改仍須保留原始來源，並確認授權允許修改。
- AI 生成圖片須記錄生成模型與版本（版本可取得時）。
- 所有圖片由新增素材的人登記在團隊既有的 Google Docs Credits 頁面。二次修改時也在同一頁保留原始來源。
- 新增圖片素材的 PR 須確認 Credits 已更新，讓審查者能核對登記與授權。
- 未確認使用權限的素材不得納入正式版本。
