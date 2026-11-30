// V2 遊戲的後端入口：建立遊戲時固定整局候選設定，並以指令為單位原子套用行動、人格計分與進度。
// 尚未接入正式 HTTP API。
import type { PatientId } from "../game/GameState.js";
import { executeV2Action, type V2ActionRequest } from "./V2ActionEngine.js";
import { validateV2CarePolicy } from "./V2Care.js";
import {
  beginV2Crisis, finishV2Rescues, rescueV2Patient, resolveV2MotherPlant, validateV2CrisisPolicy,
  type V2CrisisPolicy, type V2MotherPlantPlan, type V2RescueRequest
} from "./V2Crisis.js";
import {
  executeV2EarlyEvent, exposeV2PrologueTape, validateV2EarlyEventPolicy,
  type V2EarlyEventPolicy, type V2EarlyEventRequest
} from "./V2EarlyEvents.js";
import {
  executeV2FinalDayAction, submitV2FinalReport, validateV2FinalDayPolicy, validateV2ReportPolicy,
  type V2FinalDayAction, type V2FinalDayPolicy, type V2ReportPolicy
} from "./V2FinalReport.js";
import { createInitialV2GameState, type V2GameState } from "./V2GameState.js";
import { executeV2MidEvent, validateV2MidEventPolicy, type V2MidEventPolicy, type V2MidEventRequest } from "./V2MidEvents.js";
import { recordV2PersonalityChoice, type V2PersonalityChoice } from "./V2Personality.js";
import { useV2PersonalitySkill } from "./V2PersonalitySkills.js";
import {
  executeV2PostCrisisEvent, validateV2PostCrisisPolicy, type V2PostCrisisPolicy, type V2PostCrisisRequest
} from "./V2PostCrisisEvents.js";
import { advanceV2Day, recordV2FreeDialogue, settleV2Night, validateV2SchedulePolicy, type V2SchedulePolicy } from "./V2Schedule.js";

/** 同一局固定的一組候選設定。由後端在建立遊戲時選定，遊玩途中不得切換。 */
export interface V2Candidates {
  readonly schedule: V2SchedulePolicy;
  readonly early: V2EarlyEventPolicy;
  readonly mid: V2MidEventPolicy;
  readonly crisis: V2CrisisPolicy;
  readonly post: V2PostCrisisPolicy;
  readonly finalDay: V2FinalDayPolicy;
  readonly report: V2ReportPolicy;
}

const candidateKeys = ["schedule", "early", "mid", "crisis", "post", "finalDay", "report"] as const;

export function validateV2Candidates(candidates: V2Candidates): void {
  if (!candidates || typeof candidates !== "object") throw new Error("須提供完整的整局候選設定");
  const extra = Object.keys(candidates).filter(key => !(candidateKeys as readonly string[]).includes(key));
  if (extra.length > 0) throw new Error(`未知的候選設定：${extra.join("、")}`);
  validateV2SchedulePolicy(candidates.schedule);
  validateV2EarlyEventPolicy(candidates.early);
  validateV2MidEventPolicy(candidates.mid);
  validateV2CrisisPolicy(candidates.crisis);
  validateV2CarePolicy(candidates.post);
  validateV2PostCrisisPolicy(candidates.post);
  validateV2FinalDayPolicy(candidates.finalDay);
  validateV2ReportPolicy(candidates.report);
}

function deepFreeze<Value>(value: Value): Value {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    for (const child of Object.values(value)) deepFreeze(child);
    Object.freeze(value);
  }
  return value;
}

/** 建立新遊戲，並保存驗證過、不可變的整局候選設定。 */
export function createV2Game(candidates: V2Candidates): V2GameState {
  validateV2Candidates(candidates);
  return { ...createInitialV2GameState(), candidates: deepFreeze(structuredClone(candidates)), commandIds: [] };
}

type ScoredCommand =
  | { readonly type: "action"; readonly request: V2ActionRequest }
  | { readonly type: "earlyEvent"; readonly request: V2EarlyEventRequest; readonly escortedByNurse?: boolean }
  | { readonly type: "midEvent"; readonly request: V2MidEventRequest }
  | { readonly type: "postCrisisEvent"; readonly request: V2PostCrisisRequest }
  | { readonly type: "finalDayAction"; readonly action: V2FinalDayAction }
  | { readonly type: "freeDialogue"; readonly patientId: PatientId };

type FlowCommand =
  | { readonly type: "exposePrologueTape" }
  | { readonly type: "settleNight" }
  | { readonly type: "advanceDay" }
  | { readonly type: "beginCrisis" }
  | { readonly type: "rescue"; readonly request: V2RescueRequest }
  | { readonly type: "personalitySkill"; readonly target?: PatientId }
  | { readonly type: "finishRescues" }
  | { readonly type: "resolveMotherPlant"; readonly plan: V2MotherPlantPlan }
  | { readonly type: "submitReport" };

interface CommandEnvelope {
  /** 由呼叫端為每次操作產生的唯一識別碼。同一識別碼重送時不會再次套用。 */
  readonly commandId: string;
  readonly actor?: "protagonist" | "nurse";
}

export type V2Command =
  | (ScoredCommand & CommandEnvelope & {
    /** 已接受選項的人格映射。與選項效果在同一次指令中提交。 */
    readonly personality?: Omit<V2PersonalityChoice, "commandId">;
  })
  | (FlowCommand & CommandEnvelope & { readonly personality?: never });

function execute(state: V2GameState, command: V2Command, candidates: V2Candidates): V2GameState {
  const context = command.actor ? { actor: command.actor } : {};
  switch (command.type) {
    case "action": return executeV2Action(state, command.request, { ...context, policy: candidates.post });
    case "earlyEvent":
      return executeV2EarlyEvent(state, command.request, candidates.early, { escortedByNurse: command.escortedByNurse });
    case "midEvent": return executeV2MidEvent(state, command.request, candidates.mid);
    case "postCrisisEvent": return executeV2PostCrisisEvent(state, command.request, candidates.post, context);
    case "finalDayAction": return executeV2FinalDayAction(state, command.action, candidates.finalDay, context);
    case "freeDialogue": return recordV2FreeDialogue(state, command.patientId, candidates.schedule, context);
    case "exposePrologueTape": return exposeV2PrologueTape(state);
    case "settleNight": return settleV2Night(state, candidates.schedule);
    case "advanceDay": return advanceV2Day(state, candidates.schedule);
    case "beginCrisis": return beginV2Crisis(state, candidates.crisis, candidates.schedule);
    case "rescue": return rescueV2Patient(state, command.request);
    case "personalitySkill": return useV2PersonalitySkill(state, command.target);
    case "finishRescues": return finishV2Rescues(state);
    case "resolveMotherPlant": return resolveV2MotherPlant(state, command.plan);
    case "submitReport": return submitV2FinalReport(state, candidates.schedule, candidates.report);
    default: throw new Error("未知的 V2 指令");
  }
}

/**
 * 原子套用一個指令：行動效果、人格計分與指令紀錄一起成功，否則回傳前的狀態完全不變。
 * 已處理的指令識別碼重送時原樣回傳目前狀態，不會再扣 AP 或計分。不同識別碼的相同通用行動照常執行。
 */
export function applyV2Command(state: V2GameState, command: V2Command): V2GameState {
  const { candidates, commandIds } = state;
  if (!candidates || !commandIds) throw new Error("須由 createV2Game 建立遊戲");
  const { commandId } = command;
  if (typeof commandId !== "string" || !commandId.trim() || commandId.length > 128) {
    throw new Error("指令需要 1～128 字元的識別碼");
  }
  if (commandIds.includes(commandId)) return state;
  if (command.personality !== undefined && !["action", "earlyEvent", "midEvent", "postCrisisEvent", "finalDayAction", "freeDialogue"].includes(command.type)) {
    throw new Error("此指令不能附帶人格計分");
  }
  // 報告提交後狀態已鎖定：其他指令由各模組拒絕，重送報告則原樣回傳，不再寫入任何紀錄。
  if (state.finalReport) return execute(state, command, candidates);

  let next = execute(state, command, candidates);
  if (command.personality) next = recordV2PersonalityChoice(next, { ...command.personality, commandId });
  if (next.candidates !== candidates) throw new Error("指令不得更換本局候選設定");
  return { ...next, commandIds: [...commandIds, commandId] };
}
