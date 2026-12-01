import { readFileSync } from "node:fs";
import { v2CommandCandidates } from "./V2AvailableCommands.js";
import { createInitialV2GameState } from "./V2GameState.js";
import type { V2ClientCommand } from "./V2Routes.js";

type Delivery = "pending" | "ready";
type AssetKind = "background" | "portrait" | "audio";
type Asset = { id: string; kind: AssetKind; path: string };
type Speaker = { id: string; name: string };
type Line = { speaker: Speaker; text: string; portrait: Asset | null; audio: Asset | null };
type Scene = {
  id: string; name: string; assetStatus: Delivery;
  background: Asset | null; audio: Asset[]; lines: Line[];
};
type StoryOption = { id: string; label: string; command: V2ClientCommand };
type StoryEvent = {
  id: string; day: number; title: string; summary: string;
  sourcePages: number[]; dialogueStatus: Delivery; scenes: Scene[]; options: StoryOption[];
};

export type V2Story = {
  source: string;
  eventsByDay: ReadonlyMap<number, readonly StoryEvent[]>;
};

function fail(at: string, reason: string): never {
  throw new Error(`${at}: ${reason}`);
}

function record(value: unknown, at: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) fail(at, "須為物件");
  return value as Record<string, unknown>;
}

function fields(value: unknown, names: string[], at: string) {
  const object = record(value, at);
  for (const key of names) if (!Object.hasOwn(object, key)) fail(`${at}.${key}`, "缺少欄位");
  for (const key of Object.keys(object)) if (!names.includes(key)) fail(`${at}.${key}`, "未知欄位");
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

function indexById<T extends { id: string }>(items: readonly T[], at: string): Map<string, T> {
  const index = new Map<string, T>();
  for (const item of items) {
    if (index.has(item.id)) fail(at, `重複 ID：${item.id}`);
    index.set(item.id, item);
  }
  return index;
}

function reference<T>(index: ReadonlyMap<string, T>, value: unknown, at: string): T {
  const key = id(value, at);
  return index.get(key) ?? fail(at, `未知引用：${key}`);
}

function commandKey(command: Record<string, unknown>): string {
  return JSON.stringify(Object.keys(command).sort().map(key => [key, command[key]]));
}

export function compileV2Story(input: unknown): V2Story {
  const root = fields(input, ["schemaVersion", "source", "speakers", "assets", "scenes", "events"], "story");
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
  const events = list(root.events, "events", (entry, at): StoryEvent => {
    const item = fields(entry, ["id", "day", "title", "summary", "sourcePages", "dialogueStatus", "scenes", "options"], at);
    const day = numberIn(item.day, 1, 21, `${at}.day`);
    const candidates = new Map(v2CommandCandidates({ ...initial, day }).map(command => [commandKey(command), command]));
    const options = list(item.options, `${at}.options`, (value, path): StoryOption => {
      const option = fields(value, ["id", "label", "command"], path);
      const key = commandKey(record(option.command, `${path}.command`));
      const command = candidates.get(key);
      if (!command) fail(`${path}.command`, "不存在的 V2 指令、參數或事件日期");
      const binding = `${day}:${key}`;
      if (bindings.has(binding)) fail(`${path}.command`, "當日指令重複綁定");
      bindings.add(binding);
      return { id: id(option.id, `${path}.id`), label: text(option.label, `${path}.label`), command };
    });
    indexById(options, `${at}.options`);
    const eventScenes = list(item.scenes, `${at}.scenes`, (value, path) => reference(scenes, value, path));
    indexById(eventScenes, `${at}.scenes`);
    const sourcePages = list(item.sourcePages, `${at}.sourcePages`, (value, path) => numberIn(value, 1, Number.MAX_SAFE_INTEGER, path));
    const dialogueStatus = delivery(item.dialogueStatus, `${at}.dialogueStatus`);
    if (!options.length || !eventScenes.length || !sourcePages.length) fail(at, "須提供至少一個選項、場景及來源頁");
    if (dialogueStatus === "ready" && !eventScenes.some(scene => scene.lines.length > 0)) {
      fail(`${at}.dialogueStatus`, "ready 事件須有台詞");
    }
    return {
      id: id(item.id, `${at}.id`), day, title: text(item.title, `${at}.title`),
      summary: text(item.summary, `${at}.summary`), sourcePages, dialogueStatus, scenes: eventScenes, options
    };
  });
  if (!events.length) fail("events", "須提供至少一個事件");
  indexById(events, "events");

  const eventsByDay = new Map<number, StoryEvent[]>();
  for (const event of events) {
    const today = eventsByDay.get(event.day);
    if (today) today.push(event);
    else eventsByDay.set(event.day, [event]);
  }
  return { source, eventsByDay };
}

export function loadV2Story(path: string): V2Story {
  try {
    return compileV2Story(JSON.parse(readFileSync(path, "utf8").replace(/^\uFEFF/, "")));
  } catch (error) {
    throw new Error(`V2 劇情檔 ${path}：${error instanceof Error ? error.message : String(error)}`, { cause: error });
  }
}

export function getV2StoryView(story: V2Story, day: number, availableCommands: readonly V2ClientCommand[]) {
  const available = new Set(availableCommands.map(commandKey));
  const events = (story.eventsByDay.get(day) ?? []).flatMap(event => {
    const options = event.options.filter(option => available.has(commandKey(option.command)));
    return options.length ? [{ ...event, options }] : [];
  });
  return { source: story.source, events };
}
