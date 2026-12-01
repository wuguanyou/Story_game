import { loadV2Story } from "./v2/V2Story.js";

const path = process.argv[2];
if (!path) {
  console.error("用法：npm run story:validate:v2 --workspace backend -- <劇情 JSON 路徑>");
  process.exitCode = 1;
} else {
  try {
    const story = loadV2Story(path);
    const events = [...story.eventsByDay.values()].flat();
    const outcomes = [...story.outcomes.values()];
    const crisisBlocks = [
      ...story.crisis.stages.values(),
      ...story.crisis.rescues.values(),
      ...story.crisis.motherPlants.values()
    ];
    const endings = [...story.endings.values()];
    const epilogues = [...story.epilogues.values()];

    const pendingDialogue = [
      ...events.filter(event => event.dialogueStatus === "pending").map(event => event.id),
      ...outcomes.filter(outcome => outcome.dialogueStatus === "pending").map(outcome => `outcome:${outcome.id}`),
      ...[...story.crisis.stages.values()].filter(item => item.dialogueStatus === "pending").map(item => `crisis.stage:${item.stage}`),
      ...[...story.crisis.rescues.values()].filter(item => item.dialogueStatus === "pending").map(item => `crisis.rescue:${item.patientId}:${item.choice}`),
      ...[...story.crisis.motherPlants.values()].filter(item => item.dialogueStatus === "pending").map(item => `crisis.motherPlant:${item.plan}`),
      ...endings.filter(item => item.dialogueStatus === "pending").map(item => `ending:${item.id}`),
      ...epilogues.filter(item => item.dialogueStatus === "pending").map(item => `epilogue:${item.patientId}:${item.epilogueId}`)
    ];
    const allScenes = [
      ...events.flatMap(event => [...event.scenes, ...event.options.flatMap(option => option.afterScenes)]),
      ...outcomes.flatMap(outcome => outcome.scenes),
      ...crisisBlocks.flatMap(block => block.scenes),
      ...endings.flatMap(item => item.scenes),
      ...epilogues.flatMap(item => item.scenes)
    ];
    const pendingAssets = new Set(allScenes.filter(scene => scene.assetStatus === "pending").map(scene => scene.id));

    console.log(
      `V2 劇情驗證通過，共 ${events.length} 個事件、${outcomes.length} 個結果演出、${crisisBlocks.length} 個危機段落、${endings.length} 個結局、${epilogues.length} 個後日談。`
    );
    if (pendingDialogue.length) console.log(`台詞待交付：${pendingDialogue.join("、")}`);
    if (pendingAssets.size) console.log(`素材待交付：${[...pendingAssets].join("、")}`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
