import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { loadStory } from "./loadStory.js";
import { compileStory, type StoryDefinition } from "./StorySystem.js";

const baseDefinition: StoryDefinition = {
  start: "start",
  nodes: [
    {
      id: "start",
      text: "起始節點",
      choices: [
        {
          id: "act",
          label: "互動",
          next: "end",
          action: "interaction"
        }
      ]
    },
    { id: "end", text: "結束節點", choices: [] }
  ]
};

function storyWithChoice(patch: Record<string, unknown>) {
  return {
    ...baseDefinition,
    nodes: [
      {
        ...baseDefinition.nodes[0],
        choices: [{ ...baseDefinition.nodes[0].choices[0], ...patch }]
      },
      baseDefinition.nodes[1]
    ]
  };
}

function buildNestedCondition(type: "all" | "any", depth: number): Record<string, unknown> {
  let condition: Record<string, unknown> = { type: "day", value: 1 };
  for (let i = 0; i < depth; i++) {
    condition = { type, conditions: [condition] };
  }
  return condition;
}

test("拒絕無效頂層結構、節點、選項、動作與深度劇情非對話選項", () => {
  for (const invalidRoot of [null, [], "story", 123, {}, { start: " ", nodes: [] }, { start: "start", nodes: "bad" }]) {
    assert.throws(() => compileStory(invalidRoot), /劇情資料必須包含起始節點與節點清單/);
  }

  assert.throws(() => compileStory({ ...baseDefinition, start: "missing" }), /缺少起始節點/);

  for (const invalidDepthStarts of [null, [], { D: "end" }, { A: "   " }, { A: 123 }]) {
    assert.throws(() => compileStory({ ...baseDefinition, depthStarts: invalidDepthStarts }), /深度劇情入口資料無效/);
  }

  for (const invalidNode of [null, { id: " ", text: "x", choices: [] }, { id: "n1", text: 123, choices: [] }, { id: "n1", text: "x", choices: "bad" }]) {
    assert.throws(() => compileStory({ start: "start", nodes: [invalidNode] }), /節點資料無效：nodes\[0\]/);
  }

  for (const invalidChoice of [
    null,
    { id: " ", label: "a", next: "end", action: "interaction" },
    { id: "c1", label: " ", next: "end", action: "interaction" },
    { id: "c1", label: "a", next: " ", action: "interaction" }
  ]) {
    assert.throws(() => compileStory({
      start: "start",
      nodes: [{ id: "start", text: "x", choices: [invalidChoice] }, baseDefinition.nodes[1]]
    }), /選項資料無效：start\/choices\[0\]/);
  }

  // 同一節點內重複選項 ID
  assert.throws(() => compileStory({
    ...baseDefinition,
    nodes: [
      {
        id: "start",
        text: "重複選項",
        choices: [
          { id: "dup", label: "一", next: "end", action: "interaction" },
          { id: "dup", label: "二", next: "end", action: "dialogue" }
        ]
      },
      baseDefinition.nodes[1]
    ]
  }), /選項 ID 無效或重複：start/);

  // 缺少或非法 action
  for (const badAction of [undefined, "invalid", "move", 1]) {
    assert.throws(() => compileStory(storyWithChoice({ action: badAction })), /選項必須指定有效的動作：start\/act/);
  }

  // 深度劇情包含非 dialogue 選項
  for (const badDepthAction of ["interaction", "finishCrisis"] as const) {
    assert.throws(() => compileStory({
      ...baseDefinition,
      depthStarts: { A: "depth" },
      nodes: [
        ...baseDefinition.nodes,
        {
          id: "depth",
          text: "深度",
          choices: [{ id: "bad", label: "不可用", next: "depthEnd", action: badDepthAction }]
        },
        { id: "depthEnd", text: "結尾", choices: [] }
      ]
    }), /深度劇情只能使用對話選項：depth\/bad/);
  }
});

test("拒絕各類非法條件並接受合法邊界條件", () => {
  const invalidConditions: unknown[] = [
    null,
    [],
    "day",
    123,
    {},
    { type: "unknown", value: 1 },
    // day
    { type: "day", value: 0 },
    { type: "day", value: 22 },
    { type: "day", value: -1 },
    { type: "day", value: 1.5 },
    { type: "day", value: Number.NaN },
    { type: "day", value: Number.POSITIVE_INFINITY },
    { type: "day", value: "1" },
    { type: "day", value: null },
    // flag
    { type: "flag", value: "" },
    { type: "flag", value: "   " },
    { type: "flag", value: 123 },
    { type: "flag" },
    // slot
    { type: "slot", value: "midnight" },
    { type: "slot", value: "Morning" },
    { type: "slot", value: "" },
    { type: "slot", value: 5 },
    // lockedPreference
    { type: "lockedPreference", value: "X" },
    { type: "lockedPreference", value: "e" },
    { type: "lockedPreference", value: "" },
    { type: "lockedPreference", value: null },
    // patient
    { type: "patient", patientId: "D", field: "trust", minimum: 10 },
    { type: "patient", patientId: "", field: "trust", minimum: 10 },
    { type: "patient", patientId: "A", field: "hp", minimum: 10 },
    { type: "patient", patientId: "A", field: "trust", minimum: Number.NaN },
    { type: "patient", patientId: "A", field: "healing", minimum: Number.POSITIVE_INFINITY },
    { type: "patient", patientId: "A", field: "healing", minimum: Number.NEGATIVE_INFINITY },
    { type: "patient", patientId: "A", field: "trust", minimum: "50" },
    // all / any
    { type: "all" },
    { type: "all", conditions: null },
    { type: "any", conditions: {} },
    { type: "any", conditions: ["bad"] },
    { type: "any", conditions: [{ type: "day", value: 1 }, { type: "slot", value: "invalid" }] }
  ];

  for (const condition of invalidConditions) {
    assert.throws(
      () => compileStory(storyWithChoice({ condition })),
      /選項條件無效：start\/act/,
      `應拒絕條件：${String(condition && typeof condition === "object" ? JSON.stringify(condition) : condition)}`
    );
  }

  // 合法邊界條件應通過編譯
  const validConditions: unknown[] = [
    { type: "day", value: 1 },
    { type: "day", value: 21 },
    { type: "flag", value: "day15_event_completed" },
    ...["morning", "lateMorning", "afternoon", "evening", "night"].map(value => ({ type: "slot", value })),
    ...["E", "I", "S", "N", "T", "F", "J", "P"].map(value => ({ type: "lockedPreference", value })),
    { type: "patient", patientId: "C", field: "healing", minimum: 0 },
    { type: "all", conditions: [] },
    { type: "any", conditions: [] }
  ];

  for (const condition of validConditions) {
    assert.doesNotThrow(() => compileStory(storyWithChoice({ condition })));
  }
});

test("拒絕各類非法效果並接受合法邊界效果", () => {
  const invalidEffects: unknown[] = [
    null,
    [],
    "effect",
    123,
    { flag: "x" },
    { patient: { id: "A", trust: 1 }, extra: 1 },
    // patient
    { patient: null },
    { patient: [] },
    { patient: {} },
    { patient: { id: "D", trust: 1 } },
    { patient: { id: "A", trust: Number.NaN } },
    { patient: { id: "A", healing: Number.POSITIVE_INFINITY } },
    { patient: { id: "A", healing: Number.NEGATIVE_INFINITY } },
    { patient: { id: "A", trust: "10" } },
    { patient: { id: "A", trust: undefined } },
    { patient: { id: "A", bonus: 5 } },
    // mbti
    { mbti: null },
    { mbti: [] },
    { mbti: { X: 1 } },
    { mbti: { e: 1 } },
    { mbti: { E: -0.5 } },
    { mbti: { E: Number.NaN } },
    { mbti: { E: Number.POSITIVE_INFINITY } },
    { mbti: { E: Number.NEGATIVE_INFINITY } },
    { mbti: { E: "1" } },
    { mbti: { E: undefined } }
  ];

  for (const effect of invalidEffects) {
    assert.throws(
      () => compileStory(storyWithChoice({ effect })),
      /選項效果無效：start\/act/
    );
  }

  const validEffects: unknown[] = [
    {},
    { patient: { id: "A" } },
    { patient: { id: "B", trust: -10, healing: 0 } },
    { mbti: {} },
    { mbti: { E: 0, F: 2.5 } },
    { patient: { id: "C", healing: 15 }, mbti: { J: 1, N: 0 } }
  ];

  for (const effect of validEffects) {
    assert.doesNotThrow(() => compileStory(storyWithChoice({ effect })));
  }
});

test("條件巢狀深度上限為 32 層：32 層允許，33 層拒絕", () => {
  for (const type of ["all", "any"] as const) {
    assert.doesNotThrow(
      () => compileStory(storyWithChoice({ condition: buildNestedCondition(type, 32) })),
      `${type} 深度 32 應通過`
    );
    assert.throws(
      () => compileStory(storyWithChoice({ condition: buildNestedCondition(type, 33) })),
      /選項條件無效：start\/act/,
      `${type} 深度 33 應被拒絕`
    );
  }
});

test("loadStory 支援 UTF-8 BOM，並妥善包裝無效 JSON、空檔、缺檔與驗證錯誤", () => {
  const folder = mkdtempSync(join(tmpdir(), "story-loader-test-"));
  try {
    // 含 UTF-8 BOM 的合法劇情 JSON
    const bomFile = join(folder, "bom.json");
    const jsonBytes = Buffer.from(JSON.stringify(baseDefinition), "utf8");
    writeFileSync(bomFile, Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), jsonBytes]));
    const loaded = loadStory(bomFile);
    assert.equal(loaded.start, "start");
    assert.equal(loaded.nodes.size, 2);

    // 無效 JSON
    const badJsonFile = join(folder, "bad.json");
    writeFileSync(badJsonFile, "{ \"start\": ", "utf8");
    assert.throws(
      () => loadStory(badJsonFile),
      (error: unknown) => {
        assert(error instanceof Error);
        assert.match(error.message, /無法載入劇情檔/);
        assert(error.cause instanceof SyntaxError);
        return true;
      }
    );

    // 空檔
    const emptyFile = join(folder, "empty.json");
    writeFileSync(emptyFile, "", "utf8");
    assert.throws(
      () => loadStory(emptyFile),
      (error: unknown) => {
        assert(error instanceof Error);
        assert.match(error.message, /無法載入劇情檔/);
        assert(error.cause instanceof SyntaxError);
        return true;
      }
    );

    // 合法 JSON 但劇情驗證失敗
    const invalidStoryFile = join(folder, "invalid-story.json");
    writeFileSync(invalidStoryFile, JSON.stringify(storyWithChoice({ condition: { type: "day", value: 99 } })), "utf8");
    assert.throws(
      () => loadStory(invalidStoryFile),
      /無法載入劇情檔[\s\S]*選項條件無效：start\/act/
    );

    // 檔案不存在
    const missingFile = join(folder, "missing.json");
    assert.throws(
      () => loadStory(missingFile),
      (error: unknown) => {
        assert(error instanceof Error);
        assert.match(error.message, /無法載入劇情檔/);
        assert.equal((error.cause as NodeJS.ErrnoException)?.code, "ENOENT");
        return true;
      }
    );
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});
