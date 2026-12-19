import { ACTIONS, CORES, DAYS, PATIENTS, type CandidateRules, type CandidateState, type CandidateCommand, type Ending } from "./V21CandidateEngine.js";

type Status = "pending" | "ready";
export type StoryUIAction = "status" | "endDay" | "submitReport";
type Asset = { id: string; kind: "background" | "portrait" | "audio"; path: string };
type Speaker = { id: string; name: string };
type Scene = {
  id: string; name: string; assetStatus: Status; background: string | null; audio: string[];
  lines: { speaker: string; text: string; portrait: string | null; audio: string | null }[];
};
type Event = {
  id: string; title: string; dialogueStatus: Status; scenes: string[];
  choices: Record<string, { label: string; afterScenes: string[]; uiAction?: StoryUIAction }>;
};
type EndingBlock = { title: string; dialogueStatus: Status; scenes: string[] };

export type StoryInput = {
  schemaVersion: "2.1-candidate";
  source: string;
  speakers: Speaker[];
  assets: Asset[];
  scenes: Scene[];
  events: Event[];
  endings: Record<Ending, EndingBlock>;
};

type Group = { id: string; choices: string[] };
type CommandStoryKey = { group: string; choice: string };

function fail(message: string): never { throw new Error("2.1 劇情資料：" + message); }
function object(value: unknown, at: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) fail(at + " 必須為物件");
  return value as Record<string, unknown>;
}
function list(value: unknown, at: string): unknown[] {
  if (!Array.isArray(value)) fail(at + " 必須為陣列");
  return value;
}
function text(value: unknown, at: string): string {
  if (typeof value !== "string" || !value.trim()) fail(at + " 不得為空");
  return value;
}
function identifier(value: unknown, at: string): string {
  const id = text(value, at);
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) fail(at + " ID 不合法");
  return id;
}
function status(value: unknown, at: string): Status {
  if (value !== "pending" && value !== "ready") fail(at + " 須為 pending 或 ready");
  return value;
}
function unique<T>(rows: T[], key: (row: T) => string, at: string): Map<string, T> {
  const result = new Map<string, T>();
  for (const row of rows) {
    const id = key(row);
    if (result.has(id)) fail(at + " 重複 ID：" + id);
    result.set(id, row);
  }
  return result;
}
function exactKeys(value: Record<string, unknown>, expected: readonly string[], at: string) {
  const actual = Object.keys(value);
  if (actual.length !== expected.length || expected.some(key => !Object.hasOwn(value, key))) fail(at + " 欄位不符：" + expected.join(", "));
}

export function storyCatalog(rules: CandidateRules): Group[] {
  return [
    ...DAYS.flatMap(day => rules.mainSteps[day].map(step => ({ id: `main-${day}-${step.id}`, choices: Object.keys(step.choices) }))),
    ...PATIENTS.flatMap(patient => ACTIONS.map(action => ({ id: `action-${patient}-${action}`, choices: Object.keys(rules.actionChoices[patient][action]) }))),
    ...CORES.map(core => ({ id: `core-${core}`, choices: Object.keys(rules.coreChoices[core]) })),
    ...PATIENTS.map(patient => ({ id: `rescue-${patient}`, choices: Object.keys(rules.rescueChoices[patient]) })),
    { id: "mother", choices: ["support", "shutdown"] }
  ];
}

function keyFor(state: CandidateState, command: CandidateCommand): CommandStoryKey | null {
  switch (command.type) {
    case "main": return { group: `main-${state.day}-${command.step}`, choice: command.choice };
    case "action": return { group: `action-${command.patient}-${command.action}`, choice: command.choice };
    case "core": return { group: `core-${command.core}`, choice: command.choice };
    case "rescue": return { group: `rescue-${command.patient}`, choice: command.choice };
    case "mother": return { group: "mother", choice: command.plan };
    default: return null;
  }
}

/** 只產生空白交付架構，不生成正式台詞或評分；可由文本組直接填寫。 */
export function createStoryTemplate(rules: CandidateRules): StoryInput {
  return {
    schemaVersion: "2.1-candidate", source: "candidate-template",
    speakers: [], assets: [], scenes: [],
    events: storyCatalog(rules).map(group => ({
      id: group.id, title: group.id, dialogueStatus: "pending", scenes: [],
      choices: Object.fromEntries(group.choices.map(choice => [choice, { label: choice, afterScenes: [] }]))
    })),
    endings: {
      good: { title: "good", dialogueStatus: "pending", scenes: [] },
      normal: { title: "normal", dialogueStatus: "pending", scenes: [] },
      bad: { title: "bad", dialogueStatus: "pending", scenes: [] }
    }
  };
}

/** 以規則目錄檢查選項完整性，並解析所有素材、角色、場景引用。 */
export function compileStory(input: unknown, rules: CandidateRules) {
  const root = object(input, "root");
  exactKeys(root, ["schemaVersion", "source", "speakers", "assets", "scenes", "events", "endings"], "root");
  if (root.schemaVersion !== "2.1-candidate") fail("schemaVersion 不相容");
  const source = text(root.source, "source");
  const speakers = unique(list(root.speakers, "speakers").map((raw, i): Speaker => {
    const row = object(raw, `speakers[${i}]`);
    exactKeys(row, ["id", "name"], "speaker");
    return { id: identifier(row.id, "speaker.id"), name: text(row.name, "speaker.name") };
  }), row => row.id, "speakers");
  const assets = unique(list(root.assets, "assets").map((raw, i): Asset => {
    const row = object(raw, `assets[${i}]`);
    exactKeys(row, ["id", "kind", "path"], "asset");
    const id = identifier(row.id, "asset.id");
    if (row.kind !== "background" && row.kind !== "portrait" && row.kind !== "audio") fail(id + " 素材類型不符");
    const path = text(row.path, "asset.path");
    if (!/^\/assets\/(?:[A-Za-z0-9_][A-Za-z0-9_.-]*\/)*[A-Za-z0-9_][A-Za-z0-9_.-]*$/.test(path)) fail(id + " 素材路徑不合法");
    return { id, kind: row.kind, path };
  }), row => row.id, "assets");
  function asset(value: unknown, kind: Asset["kind"], at: string): Asset | null {
    if (value === null) return null;
    const id = identifier(value, at);
    const result = assets.get(id);
    if (!result || result.kind !== kind) fail(at + " 找不到相符素材：" + id);
    return result;
  }
  const scenes = unique(list(root.scenes, "scenes").map((raw, i) => {
    const row = object(raw, `scenes[${i}]`);
    exactKeys(row, ["id", "name", "assetStatus", "background", "audio", "lines"], "scene");
    const id = identifier(row.id, "scene.id");
    return {
      id, name: text(row.name, "scene.name"), assetStatus: status(row.assetStatus, "assetStatus"),
      background: asset(row.background, "background", id + ".background"),
      audio: list(row.audio, id + ".audio").map(value => {
        const found = asset(value, "audio", id + ".audio");
        if (!found) fail(id + " audio 不得為 null");
        return found;
      }),
      lines: list(row.lines, id + ".lines").map(rawLine => {
        const line = object(rawLine, "line");
        exactKeys(line, ["speaker", "text", "portrait", "audio"], "line");
        const speakerId = identifier(line.speaker, "line.speaker");
        const speaker = speakers.get(speakerId);
        if (!speaker) fail(id + " 未知角色：" + speakerId);
        return { speaker, text: text(line.text, "line.text"), portrait: asset(line.portrait, "portrait", id + ".portrait"), audio: asset(line.audio, "audio", id + ".line.audio") };
      })
    };
  }), row => row.id, "scenes");
  function refs(value: unknown, at: string) {
    return list(value, at).map(item => {
      const id = identifier(item, at);
      const scene = scenes.get(id);
      if (!scene) fail(at + " 未知場景：" + id);
      return scene;
    });
  }
  function readiness(delivery: Status, rows: ReturnType<typeof refs>, at: string) {
    if (delivery === "ready" && (!rows.length || rows.some(scene => !scene.lines.length))) fail(at + " 標記 ready 但缺少完整台詞場景");
  }
  const catalog = unique(storyCatalog(rules), row => row.id, "規則目錄");
  const events = unique(list(root.events, "events").map(raw => {
    const row = object(raw, "event");
    exactKeys(row, ["id", "title", "dialogueStatus", "scenes", "choices"], "event");
    const id = text(row.id, "event.id");
    const group = catalog.get(id);
    if (!group) fail("未知事件：" + id);
    const delivery = status(row.dialogueStatus, id + ".dialogueStatus");
    const before = refs(row.scenes, id + ".scenes");
    // 照護行動可只提供選後台詞（進房時不強制先讀一段對話）；其餘事件須有選前場景。
    const afterOnly = id.startsWith("action-") && before.length === 0;
    if (!afterOnly) readiness(delivery, before, id);
    const choices = object(row.choices, id + ".choices");
    exactKeys(choices, group.choices, id + ".choices");
    const resolved = new Map(group.choices.map(choice => {
      const option = object(choices[choice], id + "." + choice);
      exactKeys(option, Object.hasOwn(option, "uiAction") ? ["label", "afterScenes", "uiAction"] : ["label", "afterScenes"], "choice");
      const uiAction = option.uiAction;
      if (uiAction !== undefined && !["status", "endDay", "submitReport"].includes(uiAction as string)) fail(id + " 未知畫面操作");
      if (uiAction !== undefined) {
        const day = Number(/^main-([1-7])-/.exec(id)?.[1]);
        if (!day) fail(id + " 畫面操作只可設定於每日主線");
        if (uiAction !== "status") {
          const last = rules.mainSteps[day as keyof typeof rules.mainSteps].at(-1)!;
          if (id !== `main-${day}-${last.id}` || (uiAction === "submitReport" ? day !== 7 : day === 7)) fail(id + " 結算操作須位於對應日期最後主線");
        }
      }
      const afterScenes = refs(option.afterScenes, id + "." + choice + ".afterScenes");
      if (delivery === "ready" && afterScenes.some(scene => !scene.lines.length)) fail(id + "." + choice + " 標記 ready 但選後場景缺少台詞");
      return [choice, { label: text(option.label, "choice.label"), afterScenes, ...(uiAction ? { uiAction: uiAction as StoryUIAction } : {}) }];
    }));
    if (afterOnly && delivery === "ready" && [...resolved.values()].some(option => !option.afterScenes.length))
      fail(id + " 標記 ready 但缺少選後台詞場景");
    return { id, title: text(row.title, id + ".title"), dialogueStatus: delivery, scenes: before, choices: resolved };
  }), row => row.id, "events");
  for (const id of catalog.keys()) if (!events.has(id)) fail("缺少事件：" + id);
  const rawEndings = object(root.endings, "endings");
  exactKeys(rawEndings, ["good", "normal", "bad"], "endings");
  const endings = new Map((["good", "normal", "bad"] as const).map(id => {
    const row = object(rawEndings[id], id);
    exactKeys(row, ["title", "dialogueStatus", "scenes"], id);
    const delivery = status(row.dialogueStatus, id);
    const content = refs(row.scenes, id + ".scenes");
    readiness(delivery, content, id);
    return [id, { title: text(row.title, id + ".title"), dialogueStatus: delivery, scenes: content }];
  }));

  function available(state: CandidateState, commands: CandidateCommand[]) {
    const grouped = new Map<string, { id: string; title: string; dialogueStatus: Status; scenes: ReturnType<typeof refs>; options: { label: string; command: CandidateCommand }[] }>();
    for (const command of commands) {
      const key = keyFor(state, command);
      if (!key) continue;
      const event = events.get(key.group)!;
      const option = event.choices.get(key.choice)!;
      const group = grouped.get(key.group) ?? { id: event.id, title: event.title, dialogueStatus: event.dialogueStatus, scenes: event.scenes, options: [] };
      group.options.push({ label: option.label, command });
      grouped.set(key.group, group);
    }
    return [...grouped.values()];
  }

  function after(before: CandidateState, command: CandidateCommand, next: CandidateState) {
    if (command.type === "submit" && next.ending) return endings.get(next.ending)!.scenes;
    const key = keyFor(before, command);
    return key ? events.get(key.group)!.choices.get(key.choice)!.afterScenes : [];
  }
  function uiAction(before: CandidateState, command: CandidateCommand): StoryUIAction | undefined {
    const key = keyFor(before, command);
    return key ? events.get(key.group)!.choices.get(key.choice)!.uiAction : undefined;
  }
  return { source, available, after, uiAction, ending: (id: Ending) => endings.get(id)! };
}

export type CompiledStory = ReturnType<typeof compileStory>;
export type StoryPresentation = { revision: number; commandId: string; scenes: ReturnType<CompiledStory["after"]>; uiAction?: StoryUIAction; day?: number };
