import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmdirSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { loadStory } from "./game/loadStory.js";
import { checkStoryPlayability } from "./game/StoryPlayability.js";

const cli = fileURLToPath(new URL("./audit-story.ts", import.meta.url));
const backend = fileURLToPath(new URL("../", import.meta.url));

function runAudit(...args: string[]) {
  const result = spawnSync(process.execPath, ["--import", "tsx", cli, ...args], {
    cwd: backend,
    encoding: "utf8",
    timeout: 30_000
  });
  assert.ifError(result.error);
  return result;
}

function readReport(path: string) {
  const result = runAudit(path, "--json");
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, "");
  return JSON.parse(result.stdout);
}

function withStory(contents: string, check: (path: string) => void) {
  const folder = mkdtempSync(join(tmpdir(), "story-audit-"));
  const path = join(folder, "story sample.json");
  try {
    writeFileSync(path, contents);
    check(path);
  } finally {
    try {
      unlinkSync(path);
    } finally {
      rmdirSync(folder);
    }
  }
}

test("story:audit 報告 21 天 fixture 的數量、每日沿用設定與缺少深度入口", () => {
  const report = readReport("./stories/day-1-21.fixture.json");
  assert.equal(report.nodeCount, 1);
  assert.equal(report.choiceCount, 3);
  assert.deepEqual(report.dayEntries, [
    { day: 1, source: "start", nodeId: "daily" },
    ...Array.from({ length: 20 }, (_, index) => ({
      day: index + 2, source: "carryOver", nodeId: null
    }))
  ]);
  assert.deepEqual(report.structuralReachability, {
    depthEntries: ["A", "B", "C"].map(patientId => ({
      patientId, nodeId: null, reachableNodeIds: []
    })),
    unreachableNodeIds: []
  });
  assert.deepEqual(report.staticWarnings, []);
  assert.equal(report.gameplayReachability, "not_evaluated");
});

test("story:audit 保留深度範本的驗證器警告，並提供文字與 JSON 輸出", () => {
  const path = "./stories/depth.example.json";
  const report = readReport(path);
  assert.equal(report.nodeCount, 3);
  assert.equal(report.choiceCount, 3);
  assert.deepEqual(report.structuralReachability.depthEntries[0], {
    patientId: "A", nodeId: "depth_a", reachableNodeIds: ["depth_a", "depth_end"]
  });
  assert.deepEqual(report.staticWarnings, checkStoryPlayability(loadStory(join(backend, path)))
    .map(warning => ({ ...warning, category: "crisis" })));
  assert.deepEqual(report.staticWarnings.map(({ code }: { code: string }) => code),
    ["crisis_blocked", "crisis_missing"]);

  const result = runAudit(path);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /第 21 天：沿用換日前節點/);
  assert.match(result.stdout, /病患 B：未設定/);
  assert.match(result.stdout, /\[crisis\/crisis_missing\]/);
  assert.match(result.stdout, /實際遊戲可達性：本報告未評估/);
});

test("story:audit 深度循環與條件分支只計一次，並計入獨立的每日與深度入口", () => {
  withStory(JSON.stringify({
    start: "daily",
    dayStarts: { 2: "day_two" },
    depthStarts: { A: "a", B: "b" },
    nodes: [
      { id: "daily", text: "", choices: [] },
      { id: "day_two", text: "", choices: [] },
      { id: "a", text: "", choices: [
        { id: "next", label: "下一節", next: "loop", action: "dialogue", condition: { type: "day", value: 21 } },
        { id: "end", label: "結束", next: "end", action: "dialogue" }
      ] },
      { id: "loop", text: "", choices: [{ id: "back", label: "返回", next: "a", action: "dialogue" }] },
      { id: "end", text: "", choices: [] },
      { id: "b", text: "", choices: [] },
      { id: "orphan", text: "", choices: [] }
    ]
  }), path => {
    const report = readReport(path);
    assert.equal(report.nodeCount, 7);
    assert.equal(report.choiceCount, 3);
    assert.deepEqual(report.dayEntries[1], { day: 2, source: "dayStarts", nodeId: "day_two" });
    assert.deepEqual(report.structuralReachability, {
      depthEntries: [
        { patientId: "A", nodeId: "a", reachableNodeIds: ["a", "loop", "end"] },
        { patientId: "B", nodeId: "b", reachableNodeIds: ["b"] },
        { patientId: "C", nodeId: null, reachableNodeIds: [] }
      ],
      unreachableNodeIds: ["orphan"]
    });
    assert.deepEqual(report.staticWarnings.map(({ code, category }: { code: string; category: string }) =>
      [code, category]), [
      ["unreachable_node", "structural"],
      ["ap_blocked", "ap"],
      ["ap_blocked", "ap"],
      ["crisis_missing", "crisis"]
    ]);
  });
});

test("story:audit 拒絕無效 JSON 與缺失的入口參照，JSON 模式不輸出部分報告", () => {
  for (const [contents, message] of [
    ["{", /無法載入劇情檔/],
    [JSON.stringify({ start: "daily", dayStarts: { 2: "missing" }, nodes: [
      { id: "daily", text: "", choices: [] }
    ] }), /找不到第 2 天的劇情入口節點：missing/]
  ] as const) {
    withStory(contents, path => {
      const result = runAudit(path, "--json");
      assert.equal(result.status, 1, result.stderr);
      assert.match(result.stderr, message);
      assert.equal(result.stdout, "");
    });
  }
});

test("story:audit 缺少路徑或傳入未知選項時顯示用法", () => {
  for (const args of [[], ["./stories/day-1-21.fixture.json", "--unknown"]]) {
    const result = runAudit(...args);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /用法：npm run story:audit/);
    assert.equal(result.stdout, "");
  }
});
