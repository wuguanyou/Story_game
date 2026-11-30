# GitHub 小組協作

- 前端：`frontend/src/App.jsx`、`frontend/src/components/`、`frontend/src/api/`、`frontend/src/styles.css`
- 劇情：正式劇情為後端劇情 JSON，放在 `backend/stories/`；`frontend/src/stories/` 只放本機示範資料（先讀 `docs/STORY_GUIDE.md`）
- 美術：`frontend/public/assets/`
- 後端：`backend/src/`（遊戲系統在 `backend/src/game/`）
- 文件：`README.md`、`docs/`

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
