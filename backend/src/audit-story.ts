import type { PatientId } from "./game/GameState.js";
import { loadStory } from "./game/loadStory.js";
import { checkStoryPlayability, type StoryWarning } from "./game/StoryPlayability.js";
import { collectReachable, type CompiledStory } from "./game/StorySystem.js";

const patients: readonly PatientId[] = ["A", "B", "C"];
const warningCategories = {
  unreachable_node: "structural",
  ap_blocked: "ap",
  ap_conditional: "ap",
  crisis_blocked: "crisis",
  crisis_conditional: "crisis",
  crisis_missing: "crisis"
} as const satisfies Record<StoryWarning["code"], string>;

function createReport(story: CompiledStory) {
  const dayEntries = Array.from({ length: 21 }, (_, index) => {
    const day = index + 1;
    const nodeId = day === 1 ? story.start : story.dayStarts.get(day) ?? null;
    return { day, source: day === 1 ? "start" : nodeId === null ? "carryOver" : "dayStarts", nodeId };
  });
  const roots = [story.start, ...story.dayStarts.values(), ...Object.values(story.depthStarts)];
  const reachable = collectReachable(story.nodes, roots);
  const depthEntries = patients.map(patientId => {
    const nodeId = story.depthStarts[patientId] ?? null;
    const reachableNodeIds = nodeId === null ? [] : [...collectReachable(story.nodes, [nodeId])];
    return { patientId, nodeId, reachableNodeIds };
  });

  return {
    nodeCount: story.nodes.size,
    choiceCount: [...story.nodes.values()].reduce((total, node) => total + node.choices.length, 0),
    dayEntries,
    structuralReachability: {
      depthEntries,
      unreachableNodeIds: [...story.nodes.keys()].filter(id => !reachable.has(id))
    },
    staticWarnings: checkStoryPlayability(story).map(warning => ({
      ...warning,
      category: warningCategories[warning.code]
    })),
    gameplayReachability: "not_evaluated"
  };
}

function printText(report: ReturnType<typeof createReport>) {
  console.log(`劇情驗收報告：${report.nodeCount} 個節點，${report.choiceCount} 個選項`);
  console.log("每日入口設定");
  for (const { day, source, nodeId } of report.dayEntries) {
    const entry = source === "carryOver" ? "沿用換日前節點" : `${source} 明確設定為 ${nodeId}`;
    console.log(`  第 ${day} 天：${entry}`);
  }

  console.log("結構可達性（只看選項連線）");
  for (const { patientId, nodeId, reachableNodeIds } of report.structuralReachability.depthEntries) {
    const entry = nodeId === null ? "未設定" : `${nodeId} → ${reachableNodeIds.join("、")}`;
    console.log(`  病患 ${patientId}：${entry}`);
  }
  console.log(`  所有入口皆無法抵達：${report.structuralReachability.unreachableNodeIds.join("、") || "無"}`);

  console.log(`靜態檢查警告：${report.staticWarnings.length} 則`);
  for (const { category, code, message } of report.staticWarnings) {
    console.log(`  [${category}/${code}] ${message}`);
  }
  console.log("實際遊戲可達性：本報告未評估，請用後端測試模式試跑。");
}

try {
  const [path, format, ...extra] = process.argv.slice(2);
  if (!path || path.startsWith("--") || (format !== undefined && format !== "--json") || extra.length > 0) {
    throw new Error("用法：npm run story:audit --workspace backend -- <劇情 JSON 路徑> [--json]");
  }
  const report = createReport(loadStory(path));
  if (format === "--json") {
    console.log(JSON.stringify(report, null, 2));
  } else {
    printText(report);
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
