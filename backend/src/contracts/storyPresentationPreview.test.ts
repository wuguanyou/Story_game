import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { createInitialGameState } from "../game/GameState.js";
import { loadStory } from "../game/loadStory.js";
import { compileStory, selectStoryChoice, type StoryProgress } from "../game/StorySystem.js";
import { createPresentationPreview } from "./storyPresentationPreview.js";

function initialProgress(node: string): StoryProgress {
  return { node, game: createInitialGameState(), pendingDepth: {} };
}

test("候選回應與前端 fixture 一致，且只公開當前節點及可用選項的呈現資料", () => {
  const story = loadStory(fileURLToPath(new URL("./presentation.fixture.json", import.meta.url)));
  const progress = initialProgress(story.start);
  const preview = createPresentationPreview(story);
  const node = preview(progress);
  const response = {
    id: "preview-session",
    revision: 0,
    game: progress.game,
    pendingDepth: progress.pendingDepth,
    activeDepth: null,
    canFinishDepth: false,
    node
  };
  const expected = JSON.parse(readFileSync(new URL("./presentation-response.fixture.json", import.meta.url), "utf8"));
  assert.deepEqual(response, expected);
  assert.deepEqual(node.choices.map(choice => Object.keys(choice)), [["id", "label"], ["id", "label"]]);
  assert.doesNotMatch(JSON.stringify(response), /restricted|sample-unrevealed|另一項安排|"(?:condition|effect|next|action)"/);

  const dayTwo = { ...progress, game: { ...progress.game, day: 2 } };
  assert.deepEqual(preview(dayTwo).choices[2], { id: "restricted", label: "確認另一項安排" });
  const later = selectStoryChoice(story, dayTwo, "restricted");
  assert.ok(later);
  assert.deepEqual(preview(later).presentation, { scene: "候場區", portraitAssetId: "sample-unrevealed" });
});

test("沒有呈現欄位時保持舊節點形狀，換節點時不沿用前一節點的呈現資料", () => {
  const story = loadStory(fileURLToPath(new URL("./presentation.fixture.json", import.meta.url)));
  const progress = initialProgress(story.start);
  const next = selectStoryChoice(story, progress, "wait");
  assert.ok(next);
  assert.deepEqual(createPresentationPreview(story)(next), {
    id: "quiet",
    text: "走廊安靜下來。",
    choices: [{ id: "wait", label: "返回" }]
  });
});

test("舊劇情、空物件及僅設定部分呈現欄位均可使用", () => {
  const legacy = loadStory(fileURLToPath(new URL("../../stories/day-1-21.fixture.json", import.meta.url)));
  assert.deepEqual(Object.keys(createPresentationPreview(legacy)(initialProgress(legacy.start))),
    ["id", "text", "choices"]);

  const story = compileStory({ start: "empty", nodes: [
    { id: "empty", text: "", choices: [], presentation: {} },
    { id: "partial", text: "", choices: [], presentation: { speaker: "值班人員" } }
  ] });
  const preview = createPresentationPreview(story);
  assert.deepEqual(preview(initialProgress("empty")), { id: "empty", text: "", choices: [] });
  assert.deepEqual(preview(initialProgress("partial")).presentation, { speaker: "值班人員" });
});

test("離線候選檢查拒絕非法物件、欄位和素材參照，包含尚未抵達的節點", () => {
  for (const [presentation, error] of [
    [null, /presentation 必須是物件/],
    [[], /presentation 必須是物件/],
    ["會客室", /presentation 必須是物件/],
    [{ speaker: 1 }, /presentation\.speaker/],
    [{ speaker: " " }, /presentation\.speaker/],
    [{ scene: "會客室\n二樓" }, /presentation\.scene/],
    [{ avatarAssetId: "https://example.test/avatar.png" }, /presentation\.avatarAssetId 必須是素材 ID/],
    [{ backgroundAssetId: "../sample.png" }, /presentation\.backgroundAssetId 必須是素材 ID/],
    [{ portraitAssetId: "" }, /presentation\.portraitAssetId/],
    [{ condition: { type: "day", value: 2 } }, /未支援欄位：condition/]
  ] as const) {
    const story = compileStory({ start: "entry", nodes: [
      { id: "entry", text: "", choices: [] },
      { id: "future", text: "", choices: [], presentation }
    ] });
    assert.throws(() => createPresentationPreview(story), error);
  }
});

test("候選預覽沿用既有編譯與選項過濾，包括 AP 和深度劇情限制", () => {
  assert.throws(() => compileStory({ start: "missing", nodes: [] }), /缺少起始節點/);

  const story = loadStory(fileURLToPath(new URL("../../stories/day-1-21.fixture.json", import.meta.url)));
  const progress = initialProgress(story.start);
  const preview = createPresentationPreview(story);
  assert.deepEqual(preview(progress).choices.map(choice => choice.id), ["practice", "talk"]);
  assert.deepEqual(preview({ ...progress, game: { ...progress.game, ap: 0 } }).choices.map(choice => choice.id), ["talk"]);
  assert.deepEqual(preview({ ...progress, activeDepth: { patient: "A", resumeNode: story.start } })
    .choices.map(choice => choice.id), ["talk"]);
});
