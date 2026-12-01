// V2 HTTP API 最小可用版本。遊戲操作只經由 createV2Game 與 applyV2Command。
// 候選設定、人格映射、代理照護身分、違規判定與檔案室陪同都由後端決定，前端不得指定。
// 遊戲只保存在記憶體，伺服器重啟後清空。
import { randomUUID } from "node:crypto";
import { Router, type Request, type Response } from "express";
import type { PatientId } from "../game/GameState.js";
import { v2CommandCandidates } from "./V2AvailableCommands.js";
import { getV2CareMode } from "./V2Care.js";
import { applyV2Command, createV2Game, getV2TransitionEventIds, type V2Candidates, type V2Command } from "./V2Game.js";
import type { V2GameState } from "./V2GameState.js";
import { getV2StoryView, resolveV2TransitionPresentation, type V2Story, type V2StoryPresentation, type V2StoryTransition } from "./V2Story.js";
import type { V2PersonalityChoice } from "./V2Personality.js";

const PATIENTS: readonly string[] = ["A", "B", "C"];
// Outside the public ID grammar, so it can never match a committed HTTP command.
const PREVIEW_COMMAND_ID = "~availability";
const COMMAND_ID = /^[A-Za-z0-9._:-]{1,128}$/;
const TOKEN = /^[A-Za-z0-9]{1,40}$/;

type Field = "id" | "choice" | "patientId" | "core" | "target" | "plan";
const shapes: Readonly<Record<string, { required: readonly Field[]; optional: readonly Field[] }>> = {
  action: { required: ["id", "patientId"], optional: [] },
  earlyEvent: { required: ["id", "choice"], optional: [] },
  midEvent: { required: ["id"], optional: ["choice", "patientId", "core"] },
  postCrisisEvent: { required: ["id"], optional: ["choice", "patientId"] },
  finalDayAction: { required: ["id"], optional: ["patientId"] },
  freeDialogue: { required: ["patientId"], optional: [] },
  rescue: { required: ["patientId", "choice"], optional: [] },
  personalitySkill: { required: [], optional: ["target"] },
  resolveMotherPlant: { required: ["plan"], optional: [] },
  settleNight: { required: [], optional: [] },
  advanceDay: { required: [], optional: [] },
  beginCrisis: { required: [], optional: [] },
  finishRescues: { required: [], optional: [] },
  submitReport: { required: [], optional: [] }
};

/** 前端可送出的指令。只含玩家選擇，不含 actor、人格分數、違規判定或陪同等後端欄位。 */
export type V2ClientCommand = { readonly type: string } & Partial<Record<Field, string>>;

const scoredTypes = new Set(["action", "earlyEvent", "midEvent", "postCrisisEvent", "finalDayAction", "freeDialogue"]);
const careTypes = new Set(["action", "postCrisisEvent", "finalDayAction", "freeDialogue"]);

/** Rule callbacks must be pure: the router also calls them during read-only command previews. */
export interface V2RouteOptions {
  /** 伺服器選用的候選設定檔名稱，僅供顯示與除錯。 */
  readonly profile: string;
  readonly candidates: V2Candidates;
  readonly story?: V2Story;
  /** 後端的人格映射。正式「選項 → 軸向」表核定前，可不提供（不計分）或在測試中提供暫定映射。 */
  readonly personality?: (command: V2ClientCommand, state: V2GameState) => Omit<V2PersonalityChoice, "commandId"> | undefined;
  /** 強制修剪是否違規。認定規則尚未核定；未提供時拒絕強制修剪。 */
  readonly forcedPruningViolation?: (state: V2GameState, patientId: PatientId) => boolean;
  /** 第 7 天進檔案室時葉眠是否陪同，由後端劇情流程決定。未提供時視為未陪同。 */
  readonly archiveEscort?: (state: V2GameState) => boolean;
  readonly maxGames?: number;
}

class RuleUndecided extends Error {}

function parseCommand(input: unknown): V2ClientCommand | undefined {
  if (!input || typeof input !== "object" || Array.isArray(input)) return undefined;
  const record = input as Record<string, unknown>;
  const type = record.type;
  if (typeof type !== "string" || !Object.hasOwn(shapes, type)) return undefined;
  const { required, optional } = shapes[type];
  const allowed = new Set<string>(["type", ...required, ...optional]);
  if (Object.keys(record).some(key => !allowed.has(key))) return undefined;
  const command: Record<string, string> = { type };
  for (const field of [...required, ...optional]) {
    const value = record[field];
    if (value === undefined) {
      if (required.includes(field)) return undefined;
      continue;
    }
    if (typeof value !== "string" || !TOKEN.test(value)) return undefined;
    if ((field === "patientId" || field === "target") && !PATIENTS.includes(value)) return undefined;
    command[field] = value;
  }
  return command as V2ClientCommand;
}

function canonical(command: V2ClientCommand): string {
  return JSON.stringify(Object.keys(command).sort().map(key => [key, command[key as keyof V2ClientCommand]]));
}

function toV2Command(state: V2GameState, input: V2ClientCommand, commandId: string, options: V2RouteOptions): V2Command {
  const actor = careTypes.has(input.type) && getV2CareMode(state) === "nurseProxy" ? { actor: "nurse" as const } : {};
  const personality = scoredTypes.has(input.type) ? options.personality?.(input, state) : undefined;
  const envelope = { commandId, ...actor, ...(personality ? { personality } : {}) };
  const patientId = input.patientId as PatientId;
  const pick = (...fields: Field[]) => Object.fromEntries(fields.filter(field => input[field] !== undefined).map(field => [field, input[field]]));
  switch (input.type) {
    case "action": {
      if (input.id === "forcedPruning") {
        if (!options.forcedPruningViolation) throw new RuleUndecided("強制修剪的違規認定尚未核定");
        return { ...envelope, type: "action", request: { id: "forcedPruning", patientId, isViolation: options.forcedPruningViolation(state, patientId) } };
      }
      return { ...envelope, type: "action", request: { id: input.id, patientId } as never };
    }
    case "earlyEvent":
      return { ...envelope, type: "earlyEvent", request: pick("id", "choice") as never, escortedByNurse: options.archiveEscort?.(state) };
    case "midEvent": return { ...envelope, type: "midEvent", request: pick("id", "choice", "patientId", "core") as never };
    case "postCrisisEvent": return { ...envelope, type: "postCrisisEvent", request: pick("id", "choice", "patientId") as never };
    case "finalDayAction": return { ...envelope, type: "finalDayAction", action: pick("id", "patientId") as never };
    case "freeDialogue": return { ...envelope, type: "freeDialogue", patientId };
    case "rescue": return { commandId, type: "rescue", request: { patientId, choice: input.choice } as never };
    case "personalitySkill": return { commandId, type: "personalitySkill", target: input.target as PatientId | undefined };
    case "resolveMotherPlant": return { commandId, type: "resolveMotherPlant", plan: input.plan as never };
    default: return { commandId, type: input.type as "settleNight" };
  }
}

interface GameRecord {
  readonly revision: number;
  readonly state: V2GameState;
  /** 成功套用的指令識別碼與其內容，用來辨識重送與衝突。 */
  readonly commands: ReadonlyMap<string, string>;
  /** 最近一次成功轉換的演出紀錄，供 POST、冪等重送與 GET 一致呈現。 */
  readonly lastTransition?: V2StoryTransition;
  /** 本局所有產生演出段落（beats 非空）的有序紀錄，依 revision 遞增，避免後續指令覆蓋未播演出。 */
  readonly presentations: readonly V2StoryPresentation[];
}

export function v2GameRoutes(options?: V2RouteOptions): Router {
  const router = Router();
  const games = new Map<string, GameRecord>();
  const maxGames = options?.maxGames ?? 100;

  function view(id: string, record: GameRecord, extra: Record<string, unknown> = {}) {
    const { candidates: _candidates, commandIds: _commandIds, ...state } = record.state;
    const availableCommands = record.state.finalReport ? [] : v2CommandCandidates(record.state).filter(command => {
      const parsed = parseCommand(command);
      if (!parsed) return false;
      try {
        // The transition returns a new state. Discard it and keep the stored session untouched.
        applyV2Command(record.state, toV2Command(record.state, parsed, PREVIEW_COMMAND_ID, options!));
        return true;
      } catch {
        return false;
      }
    });
    const story = options!.story && getV2StoryView(
      options!.story, record.state, availableCommands, record.revision, record.lastTransition, record.presentations
    );
    return {
      id, revision: record.revision, profile: options!.profile,
      careMode: getV2CareMode(record.state), state, availableCommands, ...(story ? { story } : {}), ...extra
    };
  }

  router.use((_req, res, next) => {
    if (!options) return res.status(503).json({ error: "v2_unconfigured" });
    res.set("Cache-Control", "no-store");
    next();
  });

  router.post("/", (req: Request, res: Response) => {
    const body = req.body;
    if (body !== undefined && (typeof body !== "object" || Array.isArray(body) || Object.keys(body).length > 0)) {
      return res.status(400).json({ error: "invalid_request", message: "建立遊戲不接受參數，候選設定由後端決定" });
    }
    if (games.size >= maxGames) return res.status(503).json({ error: "session_limit" });
    const id = randomUUID();
    const record: GameRecord = { revision: 0, state: createV2Game(options!.candidates), commands: new Map(), presentations: [] };
    games.set(id, record);
    return res.status(201).json(view(id, record));
  });

  router.get("/:id", (req, res) => {
    const record = games.get(req.params.id);
    return record ? res.json(view(req.params.id, record)) : res.status(404).json({ error: "game_not_found" });
  });

  router.post("/:id/commands", (req, res) => {
    const record = games.get(req.params.id);
    if (!record) return res.status(404).json({ error: "game_not_found" });
    const body = req.body;
    const valid = body && typeof body === "object" && !Array.isArray(body)
      && Object.keys(body).every(key => ["revision", "commandId", "command"].includes(key));
    const command = valid ? parseCommand(body.command) : undefined;
    if (!valid || !Number.isSafeInteger(body.revision) || body.revision < 0
      || typeof body.commandId !== "string" || !COMMAND_ID.test(body.commandId) || !command) {
      return res.status(400).json({ error: "invalid_command" });
    }
    const { commandId, revision } = body as { commandId: string; revision: number };

    const previous = record.commands.get(commandId);
    if (previous !== undefined) {
      return previous === canonical(command)
        ? res.json(view(req.params.id, record, { replayed: true }))
        : res.status(409).json({ error: "command_id_conflict" });
    }
    if (revision !== record.revision) return res.status(409).json({ error: "stale_revision", revision: record.revision });

    let next: V2GameState;
    let v2Command: V2Command;
    try {
      v2Command = toV2Command(record.state, command, commandId, options!);
      next = applyV2Command(record.state, v2Command);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return res.status(409).json({ error: error instanceof RuleUndecided ? "rule_undecided" : "command_rejected", message });
    }
    if (next === record.state) return res.json(view(req.params.id, record, { changed: false }));
    const nextRevision = record.revision + 1;
    const lastTransition: V2StoryTransition = {
      revision: nextRevision,
      commandId,
      day: record.state.day,
      command,
      outcomeEventIds: getV2TransitionEventIds(record.state, next, v2Command)
    };
    const resolved = options!.story ? resolveV2TransitionPresentation(options!.story, lastTransition) : undefined;
    const presentations = resolved && resolved.beats.length > 0
      ? [...record.presentations, resolved]
      : record.presentations;
    const updated: GameRecord = {
      revision: nextRevision, state: next,
      commands: new Map([...record.commands, [commandId, canonical(command)]]),
      lastTransition,
      presentations
    };
    games.set(req.params.id, updated);
    return res.json(view(req.params.id, updated));
  });

  return router;
}
