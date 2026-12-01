import { loadV2Story } from "./v2/V2Story.js";

const path = process.argv[2];
if (!path) {
  console.error("用法：npm run story:validate:v2 --workspace backend -- <劇情 JSON 路徑>");
  process.exitCode = 1;
} else {
  try {
    const story = loadV2Story(path);
    const events = [...story.eventsByDay.values()].flat();
    const pendingDialogue = events.filter(event => event.dialogueStatus === "pending").map(event => event.id);
    const pendingAssets = new Set(events.flatMap(event => event.scenes)
      .filter(scene => scene.assetStatus === "pending").map(scene => scene.id));
    console.log(`V2 劇情驗證通過，共 ${events.length} 個事件。`);
    if (pendingDialogue.length) console.log(`台詞待交付：${pendingDialogue.join("、")}`);
    if (pendingAssets.size) console.log(`素材待交付：${[...pendingAssets].join("、")}`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
