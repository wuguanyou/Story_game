import { readFileSync } from "node:fs";
import type { PatientId } from "../game/GameState.js";
import { v2CommandCandidates } from "./V2AvailableCommands.js";
import { V2_MOTHER_PLANS, V2_RESCUE_OPTIONS, type V2MotherPlantPlan } from "./V2Crisis.js";
import { V2_ENDING_IDS, V2_EPILOGUE_IDS, type V2EndingId, type V2EpilogueId } from "./V2FinalReport.js";
import { isKnownV2OutcomeEventId } from "./V2Game.js";
import { createInitialV2GameState, type V2GameState } from "./V2GameState.js";
import type { V2ClientCommand } from "./V2Routes.js";

type Delivery = "pending" | "ready";
type AssetKind = "background" | "portrait" | "audio";
type CrisisStage = V2GameState["crisisStage"];
type Asset = { id: string; kind: AssetKind; path: string };
type Speaker = { id: string; name: string };
type Line = { speaker: Speaker; text: string; portrait: Asset | null; audio: Asset | null };
type Scene = {
  id: string; name: string; assetStatus: Delivery;
  background: Asset | null; audio: Asset[]; lines: Line[];
};
type StoryBlock = {
  title: string; summary: string; sourcePages: number[];
  dialogueStatus: Delivery; scenes: Scene[];
};
type StoryOption = {
  id: string; label: string; command: V2ClientCommand; afterScenes: Scene[];
};
type StoryEvent = StoryBlock & {
  id: string; day: number; after: string[]; options: StoryOption[];
};
type StoryOutcome = StoryBlock & { id: string };
type StoryCrisisStage = StoryBlock & { stage: CrisisStage };
type StoryCrisisRescue = StoryBlock & { patientId: PatientId; choice: string };
type StoryCrisisMotherPlant = StoryBlock & { plan: V2MotherPlantPlan };
type StoryEnding = StoryBlock & { id: V2EndingId };
type StoryEpilogue = StoryBlock & { patientId: PatientId; epilogueId: V2EpilogueId };

export interface V2StoryTransition {
  readonly revision: number;
  readonly commandId: string;
  readonly day: number;
  readonly command: V2ClientCommand;
  readonly outcomeEventIds: readonly string[];
}

export interface V2StoryBeat extends StoryBlock {
  readonly id: string;
  readonly kind: "choice" | "outcome";
  readonly sourceId: string;
}

export interface V2StoryPresentation {
  readonly id: string;
  readonly revision: number;
  readonly commandId: string | null;
  readonly outcomeEventIds: readonly string[];
  readonly beats: readonly V2StoryBeat[];
}

export type V2Story = {
  source: string;
  eventsByDay: ReadonlyMap<number, readonly StoryEvent[]>;
  optionByDayCommand: ReadonlyMap<string, { event: StoryEvent; option: StoryOption }>;
  outcomes: ReadonlyMap<string, StoryOutcome>;
  crisis: {
    stages: ReadonlyMap<CrisisStage, StoryCrisisStage>;
    rescues: ReadonlyMap<string, StoryCrisisRescue>;
    motherPlants: ReadonlyMap<V2MotherPlantPlan, StoryCrisisMotherPlant>;
  };
  endings: ReadonlyMap<V2EndingId, StoryEnding>;
  epilogues: ReadonlyMap<string, StoryEpilogue>;
};

const PATIENTS: readonly PatientId[] = ["A", "B", "C"];
const CRISIS_STAGES: readonly CrisisStage[] = ["inactive", "rescue", "motherPlant", "complete"];

function fail(at: string, reason: string): never {
  throw new Error(`${at}: ${reason}`);
}

function record(value: unknown, at: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) fail(at, "須為物件");
  return value as Record<string, unknown>;
}

function fields(value: unknown, required: string[], at: string, optional: string[] = []) {
  const object = record(value, at);
  for (const key of required) if (!Object.hasOwn(object, key)) fail(`${at}.${key}`, "缺少欄位");
  for (const key of Object.keys(object)) {
    if (!required.includes(key) && !optional.includes(key)) fail(`${at}.${key}`, "未知欄位");
  }
  return object;
}

function list<T>(value: unknown, at: string, parse: (entry: unknown, at: string) => T): T[] {
  if (!Array.isArray(value)) fail(at, "須為陣列");
  return value.map((entry, index) => parse(entry, `${at}[${index}]`));
}

function text(value: unknown, at: string): string {
  if (typeof value !== "string" || !value.trim()) fail(at, "須為非空白文字");
  return value;
}

function id(value: unknown, at: string): string {
  const token = text(value, at);
  if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(token)) fail(at, "無效的 ID");
  return token;
}

function numberIn(value: unknown, from: number, to: number, at: string): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < from || value > to) {
    fail(at, `須為 ${from}～${to} 的整數`);
  }
  return value;
}

function delivery(value: unknown, at: string): Delivery {
  if (value !== "pending" && value !== "ready") fail(at, "須為 pending 或 ready");
  return value;
}

function patientId(value: unknown, at: string): PatientId {
  if (value !== "A" && value !== "B" && value !== "C") fail(at, "須為 A、B 或 C");
  return value;
}

function indexByKey<T>(items: readonly T[], keyOf: (item: T) => string, at: string): Map<string, T> {
  const index = new Map<string, T>();
  for (const item of items) {
    const key = keyOf(item);
    if (index.has(key)) fail(at, `重複 ID：${key}`);
    index.set(key, item);
  }
  return index;
}

function indexById<T extends { id: string }>(items: readonly T[], at: string): Map<string, T> {
  return indexByKey(items, item => item.id, at);
}

function reference<T>(index: ReadonlyMap<string, T>, value: unknown, at: string): T {
  const key = id(value, at);
  return index.get(key) ?? fail(at, `未知引用：${key}`);
}

function commandKey(command: Record<string, unknown>): string {
  return JSON.stringify(Object.keys(command).sort().map(key => [key, command[key]]));
}

function parseStoryBlock(item: Record<string, unknown>, scenes: ReadonlyMap<string, Scene>, at: string): StoryBlock {
  const blockScenes = list(item.scenes, `${at}.scenes`, (value, path) => reference(scenes, value, path));
  indexById(blockScenes, `${at}.scenes`);
  const sourcePages = list(item.sourcePages, `${at}.sourcePages`, (value, path) => numberIn(value, 1, Number.MAX_SAFE_INTEGER, path));
  const dialogueStatus = delivery(item.dialogueStatus, `${at}.dialogueStatus`);
  if (!blockScenes.length || !sourcePages.length) fail(at, "須提供至少一個場景及來源頁");
  if (dialogueStatus === "ready" && !blockScenes.some(scene => scene.lines.length > 0)) {
    fail(`${at}.dialogueStatus`, "ready 事件須有台詞");
  }
  return {
    title: text(item.title, `${at}.title`),
    summary: text(item.summary, `${at}.summary`),
    sourcePages,
    dialogueStatus,
    scenes: blockScenes
  };
}

function validateSameDayOrder(events: readonly StoryEvent[]): void {
  const byId = new Map(events.map(event => [event.id, event]));
  for (const event of events) {
    const seen = new Set<string>();
    for (const dep of event.after) {
      if (dep === event.id) fail(`events.${event.id}.after`, "事件不可依賴自己");
      if (seen.has(dep)) fail(`events.${event.id}.after`, `重複依賴：${dep}`);
      seen.add(dep);
      const target = byId.get(dep);
      if (!target) fail(`events.${event.id}.after`, `未知同日依賴：${dep}`);
      if (target.day !== event.day) fail(`events.${event.id}.after`, `依賴事件須在同一天：${dep}`);
    }
  }
  const visiting = new Set<string>();
  const visited = new Set<string>();
  function visit(eventId: string) {
    if (visited.has(eventId)) return;
    if (visiting.has(eventId)) fail(`events.${eventId}.after`, "同日事件順序出現循環依賴");
    visiting.add(eventId);
    for (const dep of byId.get(eventId)!.after) visit(dep);
    visiting.delete(eventId);
    visited.add(eventId);
  }
  for (const event of events) visit(event.id);
}

function crisisCommandOutcomeEventId(command: V2ClientCommand): string | undefined {
  switch (command.type) {
    case "beginCrisis": return "crisis_begin";
    case "rescue": return command.patientId && command.choice ? `crisis_rescue_${command.patientId}_${command.choice}` : undefined;
    case "finishRescues": return "crisis_motherPlant_ready";
    case "resolveMotherPlant": return command.plan ? `crisis_motherPlant_${command.plan}` : undefined;
    default: return undefined;
  }
}

function resolveOutcomeBlock(story: V2Story, eventId: string): StoryBlock | undefined {
  if (eventId === "crisis_alarm") return story.crisis.stages.get("inactive") ?? story.outcomes.get(eventId);
  if (eventId === "crisis_begin") return story.crisis.stages.get("rescue") ?? story.outcomes.get(eventId);
  if (eventId === "crisis_motherPlant_ready") return story.crisis.stages.get("motherPlant") ?? story.outcomes.get(eventId);
  if (eventId === "crisis_complete") return story.crisis.stages.get("complete") ?? story.outcomes.get(eventId);
  const rescueMatch = /^crisis_rescue_([ABC])_(.+)$/.exec(eventId);
  if (rescueMatch) {
    return story.crisis.rescues.get(`${rescueMatch[1]}:${rescueMatch[2]}`) ?? story.outcomes.get(eventId);
  }
  if (eventId.startsWith("crisis_motherPlant_")) {
    const plan = eventId.slice("crisis_motherPlant_".length) as V2MotherPlantPlan;
    return story.crisis.motherPlants.get(plan) ?? story.outcomes.get(eventId);
  }
  if (eventId.startsWith("ending_")) {
    const endingId = eventId.slice("ending_".length) as V2EndingId;
    return story.endings.get(endingId) ?? story.outcomes.get(eventId);
  }
  const epilogueMatch = /^epilogue_([ABC])_(.+)$/.exec(eventId);
  if (epilogueMatch) {
    return story.epilogues.get(`${epilogueMatch[1]}:${epilogueMatch[2]}`) ?? story.outcomes.get(eventId);
  }
  return story.outcomes.get(eventId);
}

function validateNoDuplicateOutcomeBindings(
  events: readonly StoryEvent[],
  outcomes: ReadonlyMap<string, StoryOutcome>,
  crisis: V2Story["crisis"],
  endings: ReadonlyMap<V2EndingId, StoryEnding>,
  epilogues: ReadonlyMap<string, StoryEpilogue>
): void {
  const dedicatedByEventId = new Map<string, string>();
  if (crisis.stages.has("inactive")) dedicatedByEventId.set("crisis_alarm", "crisis.stages.inactive");
  if (crisis.stages.has("rescue")) dedicatedByEventId.set("crisis_begin", "crisis.stages.rescue");
  if (crisis.stages.has("motherPlant")) dedicatedByEventId.set("crisis_motherPlant_ready", "crisis.stages.motherPlant");
  if (crisis.stages.has("complete")) dedicatedByEventId.set("crisis_complete", "crisis.stages.complete");
  for (const [key, entry] of crisis.rescues) {
    dedicatedByEventId.set(`crisis_rescue_${entry.patientId}_${entry.choice}`, `crisis.rescues.${key}`);
  }
  for (const plan of crisis.motherPlants.keys()) {
    dedicatedByEventId.set(`crisis_motherPlant_${plan}`, `crisis.motherPlants.${plan}`);
  }
  for (const endingId of endings.keys()) {
    dedicatedByEventId.set(`ending_${endingId}`, `endings.${endingId}`);
  }
  for (const [key, entry] of epilogues) {
    dedicatedByEventId.set(`epilogue_${entry.patientId}_${entry.epilogueId}`, `epilogues.${key}`);
  }

  for (const [eventId, dedicatedLabel] of dedicatedByEventId) {
    if (outcomes.has(eventId)) {
      fail(`outcomes.${eventId}`, `與專用演出區塊重複綁定（${dedicatedLabel}）`);
    }
  }

  for (const event of events) {
    for (const option of event.options) {
      if (option.afterScenes.length === 0) continue;
      if (option.command.type === "personalitySkill") {
        const skillConflict = [...outcomes.keys()].find(key => key.startsWith("crisis_skill_"));
        if (skillConflict) {
          fail(`events.${event.id}.options.${option.id}.afterScenes`, `與結果演出重複綁定（outcomes.${skillConflict}）`);
        }
      }
      const outcomeId = crisisCommandOutcomeEventId(option.command);
      if (!outcomeId) continue;
      const conflict = dedicatedByEventId.get(outcomeId) ?? (outcomes.has(outcomeId) ? `outcomes.${outcomeId}` : undefined);
      if (conflict) {
        fail(`events.${event.id}.options.${option.id}.afterScenes`, `與結果演出重複綁定（${conflict}）`);
      }
    }
  }
}

export function compileV2Story(input: unknown): V2Story {
  const root = fields(
    input,
    ["schemaVersion", "source", "speakers", "assets", "scenes", "events"],
    "story",
    ["outcomes", "crisis", "endings", "epilogues"]
  );
  if (root.schemaVersion !== 1) fail("story.schemaVersion", "僅支援版本 1");
  const source = text(root.source, "story.source");

  const speakers = indexById(list(root.speakers, "speakers", (entry, at) => {
    const item = fields(entry, ["id", "name"], at);
    return { id: id(item.id, `${at}.id`), name: text(item.name, `${at}.name`) };
  }), "speakers");

  const assets = indexById(list(root.assets, "assets", (entry, at): Asset => {
    const item = fields(entry, ["id", "kind", "path"], at);
    const kind = item.kind;
    if (kind !== "background" && kind !== "portrait" && kind !== "audio") fail(`${at}.kind`, "未知素材類型");
    const path = text(item.path, `${at}.path`);
    if (!/^\/assets\/(?:[A-Za-z0-9_][A-Za-z0-9_.-]*\/)*[A-Za-z0-9_][A-Za-z0-9_.-]*$/.test(path)) {
      fail(`${at}.path`, "須為 /assets/ 下的本機素材路徑");
    }
    return { id: id(item.id, `${at}.id`), kind, path };
  }), "assets");

  function asset(value: unknown, kind: AssetKind, at: string): Asset {
    const found = reference(assets, value, at);
    if (found.kind !== kind) fail(at, `素材類型須為 ${kind}`);
    return found;
  }

  const scenes = indexById(list(root.scenes, "scenes", (entry, at): Scene => {
    const item = fields(entry, ["id", "name", "assetStatus", "background", "audio", "lines"], at);
    return {
      id: id(item.id, `${at}.id`),
      name: text(item.name, `${at}.name`),
      assetStatus: delivery(item.assetStatus, `${at}.assetStatus`),
      background: item.background === null ? null : asset(item.background, "background", `${at}.background`),
      audio: list(item.audio, `${at}.audio`, (value, path) => asset(value, "audio", path)),
      lines: list(item.lines, `${at}.lines`, (value, path) => {
        const line = fields(value, ["speaker", "text", "portrait", "audio"], path);
        return {
          speaker: reference(speakers, line.speaker, `${path}.speaker`),
          text: text(line.text, `${path}.text`),
          portrait: line.portrait === null ? null : asset(line.portrait, "portrait", `${path}.portrait`),
          audio: line.audio === null ? null : asset(line.audio, "audio", `${path}.audio`)
        };
      })
    };
  }), "scenes");

  const initial = createInitialV2GameState();
  const bindings = new Set<string>();
  const optionByDayCommand = new Map<string, { event: StoryEvent; option: StoryOption }>();

  const events = list(root.events, "events", (entry, at): StoryEvent => {
    const item = fields(
      entry,
      ["id", "day", "title", "summary", "sourcePages", "dialogueStatus", "scenes", "options"],
      at,
      ["after"]
    );
    const day = numberIn(item.day, 1, 21, `${at}.day`);
    const candidates = new Map(v2CommandCandidates({ ...initial, day }).map(command => [commandKey(command), command]));
    const options = list(item.options, `${at}.options`, (value, path): StoryOption => {
      const option = fields(value, ["id", "label", "command"], path, ["afterScenes"]);
      const key = commandKey(record(option.command, `${path}.command`));
      const command = candidates.get(key);
      if (!command) fail(`${path}.command`, "不存在的 V2 指令、參數或事件日期");
      const binding = `${day}:${key}`;
      if (bindings.has(binding)) fail(`${path}.command`, "當日指令重複綁定");
      bindings.add(binding);
      const afterScenes = option.afterScenes === undefined
        ? []
        : list(option.afterScenes, `${path}.afterScenes`, (sceneId, scenePath) => reference(scenes, sceneId, scenePath));
      indexById(afterScenes, `${path}.afterScenes`);
      return { id: id(option.id, `${path}.id`), label: text(option.label, `${path}.label`), command, afterScenes };
    });
    indexById(options, `${at}.options`);
    if (!options.length) fail(at, "須提供至少一個選項、場景及來源頁");
    const block = parseStoryBlock(item, scenes, at);
    const after = item.after === undefined
      ? []
      : list(item.after, `${at}.after`, (value, path) => id(value, path));
    const event: StoryEvent = { id: id(item.id, `${at}.id`), day, after, ...block, options };
    for (const option of options) {
      optionByDayCommand.set(`${day}:${commandKey(option.command)}`, { event, option });
    }
    return event;
  });
  if (!events.length) fail("events", "須提供至少一個事件");
  indexById(events, "events");
  validateSameDayOrder(events);

  const outcomes = indexById(
    root.outcomes === undefined
      ? []
      : list(root.outcomes, "outcomes", (entry, at): StoryOutcome => {
          const item = fields(entry, ["id", "title", "summary", "sourcePages", "dialogueStatus", "scenes"], at);
          const eventId = id(item.id, `${at}.id`);
          if (!isKnownV2OutcomeEventId(eventId)) fail(`${at}.id`, `未知的 V2 引擎結果事件 ID：${eventId}`);
          return { id: eventId, ...parseStoryBlock(item, scenes, at) };
        }),
    "outcomes"
  );

  const crisisRaw = root.crisis === undefined
    ? {}
    : fields(root.crisis, [], "crisis", ["stages", "rescues", "motherPlants"]);

  const crisisStages = indexByKey(
    crisisRaw.stages === undefined
      ? []
      : list(crisisRaw.stages, "crisis.stages", (entry, at): StoryCrisisStage => {
          const item = fields(entry, ["stage", "title", "summary", "sourcePages", "dialogueStatus", "scenes"], at);
          const stage = item.stage;
          if (typeof stage !== "string" || !(CRISIS_STAGES as readonly string[]).includes(stage)) {
            fail(`${at}.stage`, "無效的危機階段");
          }
          return { stage: stage as CrisisStage, ...parseStoryBlock(item, scenes, at) };
        }),
    item => item.stage,
    "crisis.stages"
  ) as Map<CrisisStage, StoryCrisisStage>;

  const crisisRescues = indexByKey(
    crisisRaw.rescues === undefined
      ? []
      : list(crisisRaw.rescues, "crisis.rescues", (entry, at): StoryCrisisRescue => {
          const item = fields(entry, ["patientId", "choice", "title", "summary", "sourcePages", "dialogueStatus", "scenes"], at);
          const pid = patientId(item.patientId, `${at}.patientId`);
          const choice = id(item.choice, `${at}.choice`);
          if (!Object.hasOwn(V2_RESCUE_OPTIONS[pid], choice)) {
            fail(`${at}.choice`, `病患 ${pid} 無此危機救援選項：${choice}`);
          }
          return { patientId: pid, choice, ...parseStoryBlock(item, scenes, at) };
        }),
    item => `${item.patientId}:${item.choice}`,
    "crisis.rescues"
  );

  const crisisMotherPlants = indexByKey(
    crisisRaw.motherPlants === undefined
      ? []
      : list(crisisRaw.motherPlants, "crisis.motherPlants", (entry, at): StoryCrisisMotherPlant => {
          const item = fields(entry, ["plan", "title", "summary", "sourcePages", "dialogueStatus", "scenes"], at);
          const plan = item.plan;
          if (typeof plan !== "string" || !(V2_MOTHER_PLANS as readonly string[]).includes(plan)) {
            fail(`${at}.plan`, "無效的母株方案");
          }
          return { plan: plan as V2MotherPlantPlan, ...parseStoryBlock(item, scenes, at) };
        }),
    item => item.plan,
    "crisis.motherPlants"
  ) as Map<V2MotherPlantPlan, StoryCrisisMotherPlant>;

  const endings = indexById(
    root.endings === undefined
      ? []
      : list(root.endings, "endings", (entry, at): StoryEnding => {
          const item = fields(entry, ["id", "title", "summary", "sourcePages", "dialogueStatus", "scenes"], at);
          const endingId = id(item.id, `${at}.id`);
          if (!(V2_ENDING_IDS as readonly string[]).includes(endingId)) {
            fail(`${at}.id`, `未知的結局 ID：${endingId}`);
          }
          return { id: endingId as V2EndingId, ...parseStoryBlock(item, scenes, at) };
        }),
    "endings"
  ) as Map<V2EndingId, StoryEnding>;

  const epilogues = indexByKey(
    root.epilogues === undefined
      ? []
      : list(root.epilogues, "epilogues", (entry, at): StoryEpilogue => {
          const item = fields(entry, ["patientId", "epilogueId", "title", "summary", "sourcePages", "dialogueStatus", "scenes"], at);
          const pid = patientId(item.patientId, `${at}.patientId`);
          const epilogueId = id(item.epilogueId, `${at}.epilogueId`);
          if (!(V2_EPILOGUE_IDS as readonly string[]).includes(epilogueId)) {
            fail(`${at}.epilogueId`, `未知的個人後日談 ID：${epilogueId}`);
          }
          return { patientId: pid, epilogueId: epilogueId as V2EpilogueId, ...parseStoryBlock(item, scenes, at) };
        }),
    item => `${item.patientId}:${item.epilogueId}`,
    "epilogues"
  );

  const crisis = { stages: crisisStages, rescues: crisisRescues, motherPlants: crisisMotherPlants };
  validateNoDuplicateOutcomeBindings(events, outcomes, crisis, endings, epilogues);

  const eventsByDay = new Map<number, StoryEvent[]>();
  for (const event of events) {
    const today = eventsByDay.get(event.day);
    if (today) today.push(event);
    else eventsByDay.set(event.day, [event]);
  }

  return {
    source,
    eventsByDay,
    optionByDayCommand,
    outcomes,
    crisis,
    endings,
    epilogues
  };
}

export function loadV2Story(path: string): V2Story {
  try {
    return compileV2Story(JSON.parse(readFileSync(path, "utf8").replace(/^\uFEFF/, "")));
  } catch (error) {
    throw new Error(`V2 劇情檔 ${path}：${error instanceof Error ? error.message : String(error)}`, { cause: error });
  }
}

type StoryViewState = Pick<V2GameState, "day" | "crisisStage" | "crisis" | "irreversibleInjuries" | "finalReport">;

/** 依單次成功轉換解析對應的選後與引擎結果演出段落。 */
export function resolveV2TransitionPresentation(
  story: V2Story,
  transition: V2StoryTransition
): V2StoryPresentation {
  const beats: V2StoryBeat[] = [];
  const chosen = story.optionByDayCommand.get(`${transition.day}:${commandKey(transition.command)}`);
  if (chosen && chosen.option.afterScenes.length > 0) {
    beats.push({
      id: `rev-${transition.revision}:choice:${chosen.event.id}:${chosen.option.id}`,
      kind: "choice",
      sourceId: `${chosen.event.id}/${chosen.option.id}`,
      title: chosen.event.title,
      summary: chosen.event.summary,
      sourcePages: chosen.event.sourcePages,
      dialogueStatus: chosen.event.dialogueStatus,
      scenes: chosen.option.afterScenes
    });
  }
  for (const eventId of transition.outcomeEventIds) {
    const outcome = resolveOutcomeBlock(story, eventId);
    if (outcome) {
      beats.push({
        id: `rev-${transition.revision}:outcome:${eventId}`,
        kind: "outcome",
        sourceId: eventId,
        title: outcome.title,
        summary: outcome.summary,
        sourcePages: outcome.sourcePages,
        dialogueStatus: outcome.dialogueStatus,
        scenes: outcome.scenes
      });
    }
  }
  return {
    id: `rev-${transition.revision}:${transition.commandId}`,
    revision: transition.revision,
    commandId: transition.commandId,
    outcomeEventIds: [...transition.outcomeEventIds],
    beats
  };
}

export function getV2StoryView(
  story: V2Story,
  state: StoryViewState,
  availableCommands: readonly V2ClientCommand[],
  revision = 0,
  lastTransition?: V2StoryTransition,
  presentationHistory?: readonly V2StoryPresentation[]
) {
  const available = new Set(availableCommands.map(commandKey));
  const matched = (story.eventsByDay.get(state.day) ?? []).flatMap(event => {
    const options = event.options
      .filter(option => available.has(commandKey(option.command)))
      .map(({ id: optionId, label, command }) => ({ id: optionId, label, command }));
    return options.length ? [{ event, options }] : [];
  });

  // 同日順序：若前置事件仍為可用狀態，暫不露出依賴它的後續事件，避免 UI 意外跳過序章等前置演出。
  const activeEventIds = new Set(matched.map(entry => entry.event.id));
  const events = matched
    .filter(entry => !entry.event.after.some(dep => activeEventIds.has(dep)))
    .map(({ event: { after: _after, ...rest }, options }) => ({ ...rest, options }));

  const presentation: V2StoryPresentation = lastTransition
    ? resolveV2TransitionPresentation(story, lastTransition)
    : { id: `rev-${revision}:initial`, revision, commandId: null, outcomeEventIds: [], beats: [] };

  const presentations: readonly V2StoryPresentation[] = presentationHistory !== undefined
    ? [...presentationHistory]
    : (presentation.beats.length > 0 ? [presentation] : []);

  const crisisPatient = (pid: PatientId) => {
    const choice = state.crisis?.rescues[pid] ?? null;
    return {
      rescued: choice !== null,
      choice,
      irreversibleInjury: state.irreversibleInjuries[pid],
      presentation: choice ? (story.crisis.rescues.get(`${pid}:${choice}`) ?? null) : null
    };
  };

  /** 唯讀危機狀態／結果查閱快照，供畫面顯示進度與記錄；一次性自動播放請統一讀取 presentation / presentations。 */
  const crisis = state.day === 15
    ? {
        stage: state.crisisStage,
        stagePresentation: story.crisis.stages.get(state.crisisStage) ?? null,
        patients: { A: crisisPatient("A"), B: crisisPatient("B"), C: crisisPatient("C") },
        motherPlant: state.crisis?.motherPlan
          ? {
              plan: state.crisis.motherPlan,
              presentation: story.crisis.motherPlants.get(state.crisis.motherPlan) ?? null
            }
          : null
      }
    : undefined;

  const epiloguesFor = (pid: PatientId) => state.finalReport!.epilogues[pid].map(epilogueId => ({
    id: epilogueId,
    presentation: story.epilogues.get(`${pid}:${epilogueId}`) ?? null
  }));

  /** 唯讀結局與個人後日談查閱快照，供最終報告畫面顯示；一次性自動播放請統一讀取 presentation / presentations。 */
  const ending = state.finalReport
    ? {
        id: state.finalReport.ending,
        achievementId: state.finalReport.achievementId,
        confinedToGreenhouse: state.finalReport.confinedToGreenhouse,
        presentation: story.endings.get(state.finalReport.ending) ?? null,
        epilogues: { A: epiloguesFor("A"), B: epiloguesFor("B"), C: epiloguesFor("C") }
      }
    : undefined;

  return {
    source: story.source,
    revision,
    events,
    presentation,
    presentations,
    ...(crisis ? { crisis } : {}),
    ...(ending ? { ending } : {})
  };
}
