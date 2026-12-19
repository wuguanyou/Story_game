import { randomUUID } from "node:crypto";
import { Router } from "express";
import { ACTIONS, CORES, PATIENTS, createCandidateEngine, type CandidateCommand, type CandidateRules, type CandidateState, type EndingRules } from "./V21CandidateEngine.js";
import { createPersonalityEngine, type PersonalityRules, type PersonalityState } from "./V21Personality.js";
import { compileStory, type StoryPresentation } from "./V21Story.js";

const isRecord = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);
const token = (value: unknown): value is string => typeof value === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(value);
const shapes: Readonly<Record<CandidateCommand["type"], readonly string[]>> = {
  main: ["step", "choice"], action: ["patient", "action", "choice"], core: ["core", "choice"],
  advance: [], rescue: ["patient", "choice"], mother: ["plan"], submit: []
};

function parseCommand(value: unknown): CandidateCommand | null {
  if (!isRecord(value) || typeof value.type !== "string" || !Object.hasOwn(shapes, value.type)) return null;
  const fields = shapes[value.type as CandidateCommand["type"]];
  if (Object.keys(value).length !== fields.length + 1 || fields.some(field => !Object.hasOwn(value, field) || !token(value[field]))) return null;
  if ("patient" in value && !PATIENTS.includes(value.patient as typeof PATIENTS[number])) return null;
  if ("action" in value && !ACTIONS.includes(value.action as typeof ACTIONS[number])) return null;
  if ("core" in value && !CORES.includes(value.core as typeof CORES[number])) return null;
  if ("plan" in value && value.plan !== "support" && value.plan !== "shutdown") return null;
  return value as CandidateCommand;
}

function canonical(command: CandidateCommand): string {
  return JSON.stringify(Object.entries(command).sort(([a], [b]) => a.localeCompare(b)));
}

interface RecordState {
  readonly state: CandidateState;
  readonly personality: PersonalityState;
  readonly revision: number;
  readonly commands: ReadonlyMap<string, string>;
  readonly presentations: readonly StoryPresentation[];
}
export interface CandidateRouteOptions {
  readonly rules: CandidateRules;
  readonly personality: PersonalityRules;
  /** 結局條件只能使用遊戲狀態；不得依人格結果決定結局。回呼必須為純函式。 */
  readonly endings: EndingRules;
  readonly profile: string;
  /** 明確提供劇情資料才啟用演出。 */
  readonly story?: unknown;
  readonly maxGames?: number;
  /** 閒置多久後釋放局次（毫秒）。預設 3 小時，避免記憶體局次永遠累積到上限。 */
  readonly idleMs?: number;
  /** 測試用時鐘。 */
  readonly now?: () => number;
}

/** 本機候選與公開服務共用；公開服務須明確提供 V21_BUNDLE_FILE。 */
export function candidateRoutes(options: CandidateRouteOptions): Router {
  const engine = createCandidateEngine(options.rules);
  const personality = createPersonalityEngine(options.personality);
  const story = options.story === undefined ? undefined : compileStory(options.story, options.rules);
  const endings = { ...options.endings };
  const profile = options.profile;
  const maxGames = options.maxGames ?? 500;
  const idleMs = options.idleMs ?? 3 * 60 * 60 * 1000;
  const now = options.now ?? Date.now;
  if (!token(profile) || !Number.isSafeInteger(maxGames) || maxGames < 1 || !(idleMs > 0)) throw new Error("無效候選 API 設定");
  if (typeof endings.good !== "function" || typeof endings.bad !== "function" || !["good", "bad"].includes(endings.overlap))
    throw new Error("須提供完整結局條件");

  const games = new Map<string, RecordState>();
  const lastSeen = new Map<string, number>();
  const touch = (id: string) => lastSeen.set(id, now());
  /** 釋放閒置超過 idleMs 的局次；仍在進行中的局次不受影響。 */
  function sweep() {
    const cutoff = now() - idleMs;
    for (const [id, seen] of lastSeen) if (seen < cutoff) { lastSeen.delete(id); games.delete(id); }
  }
  const router = Router();
  router.use((_req, res, next) => { res.set("Cache-Control", "no-store"); next(); });

  function transition(record: RecordState, command: CandidateCommand) {
    const state = engine.apply(record.state, command, endings);
    const scored = personality.score(record.personality, record.state, command);
    return { state, personality: state.phase === "finished" ? personality.finish(scored) : scored };
  }
  function view(id: string, record: RecordState, replayed = false) {
    const availableCommands = engine.candidates(record.state).filter(command => {
      if (!parseCommand(command)) return false;
      try { transition(record, command); return true; } catch { return false; }
    });
    return {
      id, schemaVersion: "2.1-candidate", profile, revision: record.revision,
      state: { ...record.state, personality: record.personality },
      availableCommands,
      ...(story ? { story: { source: story.source, events: story.available(record.state, availableCommands), presentations: record.presentations, ending: record.state.ending ? story.ending(record.state.ending) : null } } : {}),
      ...(replayed ? { replayed: true } : {})
    };
  }

  router.post("/", (req, res) => {
    if (req.body !== undefined && (!isRecord(req.body) || Object.keys(req.body).length !== 0)) return res.status(400).json({ error: "invalid_request" });
    if (games.size >= maxGames) sweep();
    if (games.size >= maxGames) return res.status(503).json({ error: "session_limit" });
    const id = randomUUID();
    const record: RecordState = { state: engine.create(), personality: personality.create(), revision: 0, commands: new Map(), presentations: [] };
    const result = view(id, record);
    games.set(id, record);
    touch(id);
    return res.status(201).json(result);
  });
  router.get("/:id", (req, res) => {
    const record = games.get(req.params.id);
    if (record) touch(req.params.id);
    return record ? res.json(view(req.params.id, record)) : res.status(404).json({ error: "game_not_found" });
  });
  router.post("/:id/commands", (req, res) => {
    const id = req.params.id;
    const record = games.get(id);
    if (!record) return res.status(404).json({ error: "game_not_found" });
    touch(id);
    const body: unknown = req.body;
    if (!isRecord(body) || Object.keys(body).length !== 3 || !Object.hasOwn(body, "command") ||
      typeof body.revision !== "number" || !Number.isSafeInteger(body.revision) || body.revision < 0 ||
      typeof body.commandId !== "string" || !/^[A-Za-z0-9._:-]{1,128}$/.test(body.commandId))
      return res.status(400).json({ error: "invalid_command" });
    const command = parseCommand(body.command);
    if (!command) return res.status(400).json({ error: "invalid_command" });
    const previous = record.commands.get(body.commandId);
    const key = canonical(command);
    if (previous !== undefined) return previous === key
      ? res.json(view(id, record, true))
      : res.status(409).json({ error: "command_id_conflict" });
    if (body.revision !== record.revision) return res.status(409).json({ error: "stale_revision", revision: record.revision });
    try {
      const next = transition(record, command);
      const revision = record.revision + 1;
      const scenes = story?.after(record.state, command, next.state) ?? [];
      const uiAction = story?.uiAction(record.state, command);
      const presentations = scenes.length || uiAction ? [...record.presentations, { revision, commandId: body.commandId, scenes, ...(uiAction ? {uiAction, day: record.state.day} : {}) }] : record.presentations;
      const updated: RecordState = { ...next, revision, commands: new Map([...record.commands, [body.commandId, key]]), presentations };
      const result = view(id, updated);
      games.set(id, updated);
      return res.json(result);
    } catch (error) {
      return res.status(409).json({ error: "command_rejected", message: error instanceof Error ? error.message : String(error) });
    }
  });
  return router;
}
