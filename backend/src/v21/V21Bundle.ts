// 本機候選資料交付契約。JSON 僅描述資料，不執行任意程式碼。
import { readFileSync } from "node:fs";
import { ACTIONS, CORES, DAYS, PATIENTS, createCandidateEngine, type CandidateRules, type CandidateState, type EndingRules, type Patient, type Core } from "./V21CandidateEngine.js";
import { createPersonalityEngine, type PersonalityRules } from "./V21Personality.js";
import { compileStory, createStoryTemplate, type StoryInput } from "./V21Story.js";
import { fixture } from "./V21SyntheticFixture.js";
import type { CandidateRouteOptions } from "./V21CandidateRoutes.js";

type Stat = "H" | "T" | "R";
type Comparison = "eq" | "gte" | "lte" | "gt" | "lt";
export type Condition =
  | { kind: "all" | "any"; conditions: Condition[] }
  | { kind: "stat"; patient: Patient; stat: Stat; op: Comparison; value: number }
  | { kind: "core"; core: Core; value: boolean }
  | { kind: "mother"; plan: "support" | "shutdown" };

export interface PreviewBundle {
  schemaVersion: "2.1-candidate-bundle";
  rules: CandidateRules;
  personality: PersonalityRules;
  story: StoryInput;
  endings: { good: Condition; bad: Condition; overlap: "good" | "bad" };
}

type Predicate = (state: CandidateState) => boolean;
function fail(at: string, message: string): never { throw new Error("2.1 交付資料 " + at + "：" + message); }
function object(value: unknown, at: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) fail(at, "須為物件");
  return value as Record<string, unknown>;
}
function exact(row: Record<string, unknown>, keys: string[], at: string) {
  if (Object.keys(row).length !== keys.length || keys.some(key => !Object.hasOwn(row, key))) fail(at, "欄位不符：" + keys.join(", "));
}
function condition(value: unknown, at: string, depth = 0): Predicate {
  if (depth > 12) fail(at, "條件巢狀過深");
  const row = object(value, at);
  switch (row.kind) {
    case "all":
    case "any": {
      exact(row, ["kind", "conditions"], at);
      if (!Array.isArray(row.conditions) || row.conditions.length === 0 || row.conditions.length > 100) fail(at, "須提供 1–100 個子條件");
      const predicates = row.conditions.map((item, i) => condition(item, at + ".conditions[" + i + "]", depth + 1));
      return row.kind === "all" ? state => predicates.every(p => p(state)) : state => predicates.some(p => p(state));
    }
    case "stat": {
      exact(row, ["kind", "patient", "stat", "op", "value"], at);
      if (!PATIENTS.includes(row.patient as Patient) || !["H","T","R"].includes(row.stat as string)
        || !["eq","gte","lte","gt","lt"].includes(row.op as string) || typeof row.value !== "number"
        || !Number.isInteger(row.value) || row.value < 0 || row.value > 100) fail(at, "病患、數值、比較方式或門檻不合法");
      const patient = row.patient as Patient, stat = row.stat as Stat, op = row.op as Comparison, threshold = row.value;
      return state => {
        const n = state.patients[patient][stat];
        switch (op) {
          case "eq": return n === threshold;
          case "gte": return n >= threshold;
          case "lte": return n <= threshold;
          case "gt": return n > threshold;
          case "lt": return n < threshold;
        }
      };
    }
    case "core": {
      exact(row, ["kind","core","value"], at);
      if (!CORES.includes(row.core as Core) || typeof row.value !== "boolean") fail(at, "核心條件不合法");
      const core = row.core as Core, expected = row.value;
      return state => state.cores[core] === expected;
    }
    case "mother": {
      exact(row, ["kind","plan"], at);
      if (row.plan !== "support" && row.plan !== "shutdown") fail(at, "裝置方案不合法");
      const plan = row.plan;
      return state => state.motherPlan === plan;
    }
    default: return fail(at, "未知條件種類");
  }
}

export function compileEndingConfig(value: unknown): EndingRules {
  const row = object(value, "endings");
  exact(row, ["good","bad","overlap"], "endings");
  if (row.overlap !== "good" && row.overlap !== "bad") fail("endings.overlap", "須明定重疊優先序");
  return { good: condition(row.good, "endings.good"), bad: condition(row.bad, "endings.bad"), overlap: row.overlap };
}

/** 評分表鍵必須與後端 personalityKey 的組合完全一致。 */
export function expectedMappingKeys(rules: CandidateRules): string[] {
  const key = (...parts: (string | number)[]) => JSON.stringify(parts);
  return [
    ...DAYS.flatMap(day => rules.mainSteps[day].flatMap(step => Object.keys(step.choices).map(choice => key("main", day, step.id, choice)))),
    ...PATIENTS.flatMap(patient => ACTIONS.flatMap(action => Object.keys(rules.actionChoices[patient][action]).map(choice => key("action", patient, action, choice)))),
    ...CORES.flatMap(core => Object.keys(rules.coreChoices[core]).map(choice => key("core", core, choice))),
    ...PATIENTS.flatMap(patient => Object.keys(rules.rescueChoices[patient]).map(choice => key("rescue", patient, choice))),
    key("mother", "support"), key("mother", "shutdown")
  ];
}

/** 驗證四組資料一致性；不以合成規則補齊任何外部交付資料。 */
export function compileBundle(input: unknown): CandidateRouteOptions {
  const row = object(structuredClone(input), "root");
  exact(row, ["schemaVersion","rules","personality","story","endings"], "root");
  if (row.schemaVersion !== "2.1-candidate-bundle") fail("schemaVersion", "版本不相容");
  const rules = row.rules as CandidateRules;
  const personality = row.personality as PersonalityRules;
  createCandidateEngine(rules);
  createPersonalityEngine(personality);
  const expected = new Set(expectedMappingKeys(rules));
  for (const key of Object.keys(personality.mapping)) {
    if (!expected.has(key)) fail("personality.mapping", "不存在的選項：" + key);
  }
  if (personality.unmapped === "reject") {
    const missing = [...expected].filter(key => !Object.hasOwn(personality.mapping, key));
    if (missing.length) fail("personality.mapping", "缺少 " + missing.length + " 個選項：" + missing.slice(0, 5).join(", "));
  }
  compileStory(row.story, rules);
  const endings = compileEndingConfig(row.endings);
  return { rules, personality, story: row.story, endings, profile: "candidate-import" };
}

export function loadBundle(path: string): CandidateRouteOptions {
  return compileBundle(JSON.parse(readFileSync(path, "utf8").replace(/^\uFEFF/, "")));
}

/** 可直接匯出的合成範例，所有分數及條件皆非正式核定值。 */
export function syntheticBundle(): PreviewBundle {
  const rules = fixture(), story = createStoryTemplate(rules);
  story.source = "synthetic-local-preview";
  story.speakers.push({ id: "fixture", name: "測試旁白" });
  story.scenes.push({
    id: "fixtureAfterMain", name: "合成演出驗收", assetStatus: "pending", background: null, audio: [],
    lines: [{ speaker: "fixture", text: "此段僅用於驗證續玩與演出紀錄。", portrait: null, audio: null }]
  });
  story.events.find(event => event.id === "main-1-daily")!.choices.next.afterScenes = ["fixtureAfterMain"];
  return {
    schemaVersion: "2.1-candidate-bundle", rules, story,
    personality: { mapping: Object.fromEntries(expectedMappingKeys(rules).map(key => [key, null])), unmapped: "reject", tie: "fallback", fallback: ["I","S","F","J"] },
    endings: {
      good: { kind: "all", conditions: CORES.map(core => ({ kind: "core", core, value: true })) },
      bad: { kind: "any", conditions: PATIENTS.map(patient => ({ kind: "stat", patient, stat: "R", op: "eq", value: 100 })) },
      overlap: "bad"
    }
  };
}
