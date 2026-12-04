import type { PatientId } from "../game/GameState.js";
import { applyV2NumericEffect, requireV2Candidate, type V2CoreId, type V2GameState, type V2PatientDelta } from "./V2GameState.js";
import type { V2SchedulePolicy } from "./V2Schedule.js";

const patients = ["A", "B", "C"] as const;

interface RescueOption {
  readonly delta: V2PatientDelta;
  readonly core?: V2CoreId;
}

export const V2_RESCUE_OPTIONS = {
  A: {
    openWithConsent: { core: "K1", delta: { R: -30, T: 8 } },
    forceOpen: { delta: { R: -20, T: -15 } },
    wait: { delta: { R: -10, T: 5 } }
  },
  B: {
    releaseIndependently: { core: "K2", delta: { R: -30, D: -20 } },
    cutVine: { delta: { R: -25, T: -15 } },
    acceptClinging: { delta: { R: -15, D: 25 } }
  },
  C: {
    returnPhoto: { core: "K3", delta: { R: -30, T: 8 } },
    sedate: { delta: { R: -25, H: 5, T: -10 } },
    accompany: { delta: { R: -12, T: 8 } }
  }
} as const satisfies Record<PatientId, Record<string, RescueOption>>;

export type V2RescueRequest = {
  [Id in PatientId]: { readonly patientId: Id; readonly choice: keyof typeof V2_RESCUE_OPTIONS[Id] };
}[PatientId];

export type V2MotherPlantPlan = "support" | "shutdown" | "vessel" | "evacuate";

export interface V2CrisisPolicy {
  readonly injuryTiming: "beforeMother" | "afterMother";
  readonly evacuationRequiresBackup: boolean;
  readonly entryClamping: "combined" | "stepwise";
  readonly skillWindow: "anyRescue" | "afterAllRescues";
  readonly motherLoadBounds: Readonly<{ min: number; max: number }> | null;
}

export interface V2CrisisProgress {
  readonly policy: V2CrisisPolicy;
  readonly nightTiming: V2SchedulePolicy["day15Night"];
  readonly rescues: Readonly<Partial<Record<PatientId, string>>>;
  readonly motherPlan?: V2MotherPlantPlan;
  readonly outcome?: {
    readonly R: Readonly<Record<PatientId, number>>;
    readonly irreversibleInjuries: V2GameState["irreversibleInjuries"];
  };
  readonly routes: Readonly<{ support: boolean; vessel: boolean; evacuate: boolean; publish: boolean }>;
}

export function validateV2CrisisPolicy(policy: V2CrisisPolicy): void {
  if (!policy || !["beforeMother", "afterMother"].includes(policy.injuryTiming)
    || typeof policy.evacuationRequiresBackup !== "boolean"
    || !["combined", "stepwise"].includes(policy.entryClamping)
    || !["anyRescue", "afterAllRescues"].includes(policy.skillWindow)) {
    throw new Error("須明確提供完整的 V2 危機候選設定");
  }
  const bounds = policy.motherLoadBounds;
  if (bounds !== null && (!bounds || !Number.isFinite(bounds.min) || !Number.isFinite(bounds.max)
    || bounds.min > 0 || bounds.max < 0)) {
    throw new Error("M 候選上下限須為有限範圍且包含 0");
  }
}

function applyToAll(state: V2GameState, delta: V2PatientDelta): V2GameState {
  return patients.reduce((progress, id) => applyV2NumericEffect(progress, { patient: { id, delta } }), state);
}

export function beginV2Crisis(
  state: V2GameState, policy: V2CrisisPolicy, schedule: Pick<V2SchedulePolicy, "day15Night">
): V2GameState {
  if (state.day !== 15 || state.crisisStage !== "inactive" || state.crisis || state.day15CrisisCompleted) {
    throw new Error("只能在第 15 天首次進入危機");
  }
  if (state.ap !== 0 || !state.personality.locked) throw new Error("進入危機需 0 AP 且人格已鎖定");
  validateV2CrisisPolicy(policy);
  requireV2Candidate(state, "crisis", policy);
  if (state.candidates && schedule.day15Night !== state.candidates.schedule.day15Night) {
    throw new Error("候選設定與本局建立時不一致，遊玩途中不得切換");
  }
  const nightTiming = schedule.day15Night;
  if (!["skip", "beforeCrisis", "afterCrisis"].includes(nightTiming)) {
    throw new Error("須明確提供第 15 天夜間結算候選時機");
  }
  if (state.nightSettled !== (nightTiming === "beforeCrisis")) {
    throw new Error("第 15 天夜間結算與危機入場時機不符");
  }

  const surge = state.M >= 60 ? 10 : 0;
  const isolation = state.midEvents.isolationReady ? -10 : 0;
  let result = state;
  if (policy.entryClamping === "combined") {
    result = applyToAll(result, { R: 25 + surge + isolation });
  } else {
    for (const R of [25, surge, isolation]) result = applyToAll(result, { R });
  }

  return {
    ...result,
    crisisStage: "rescue",
    crisis: {
      policy: { ...policy, motherLoadBounds: policy.motherLoadBounds && { ...policy.motherLoadBounds } },
      nightTiming,
      rescues: {},
      routes: { support: false, vessel: false, evacuate: false, publish: false }
    }
  };
}

function requireStage(state: V2GameState, stage: "rescue" | "motherPlant"): V2CrisisProgress {
  if (state.day !== 15 || state.crisisStage !== stage || !state.crisis || state.day15CrisisCompleted) {
    throw new Error("目前危機階段不允許此行動");
  }
  return state.crisis;
}

export function allV2RescuesComplete(crisis: V2CrisisProgress): boolean {
  return patients.every(id => Object.hasOwn(crisis.rescues, id));
}

export type V2ResolvedCrisis = V2CrisisProgress & Required<Pick<V2CrisisProgress, "motherPlan" | "outcome">>;

export const V2_MOTHER_PLANS: readonly V2MotherPlantPlan[] = ["support", "shutdown", "vessel", "evacuate"];

/**
 * 集中驗證第 15 天危機已完整結算：完成旗標、階段、三人救援、母株方案、結算結果與路線旗標必須一致。
 * 進入第 16 天及之後的所有危機後流程都依此判斷，不只看完成旗標。
 */
export function requireV2CrisisResolved(state: V2GameState): V2ResolvedCrisis {
  const crisis = state.crisis;
  if (!state.day15CrisisCompleted || state.crisisStage !== "complete" || !crisis) {
    throw new Error("第 15 天危機尚未完成，須在危機完成後才能繼續");
  }
  const { motherPlan, outcome, routes, rescues } = crisis;
  if (!motherPlan || !V2_MOTHER_PLANS.includes(motherPlan) || !outcome || !allV2RescuesComplete(crisis)) {
    throw new Error("危機紀錄不完整：缺少三人救援、母株方案或結算結果");
  }
  const sameKeys = (record: unknown) => record !== null && typeof record === "object"
    && Object.keys(record).sort().join() === patients.join();
  if (!sameKeys(outcome.R) || !sameKeys(outcome.irreversibleInjuries) || !sameKeys(state.irreversibleInjuries)) {
    throw new Error("危機結算快照或永久傷害紀錄的欄位不完整");
  }
  for (const id of patients) {
    const options: Readonly<Record<string, RescueOption>> = V2_RESCUE_OPTIONS[id];
    const choice = rescues[id];
    if (typeof choice !== "string" || !Object.hasOwn(options, choice)) throw new Error(`危機救援紀錄無效：${id}`);
    const R = outcome.R[id];
    if (typeof R !== "number" || !Number.isFinite(R) || R < 0 || R > 100) throw new Error(`危機結算快照的 R 值無效：${id}`);
    const recorded = outcome.irreversibleInjuries[id];
    if (typeof recorded !== "boolean" || typeof state.irreversibleInjuries[id] !== "boolean") {
      throw new Error(`永久傷害紀錄無效：${id}`);
    }
    // 危機傷害不可消失，第 16 天起平日結算仍可新增傷害。
    if (recorded !== state.irreversibleInjuries[id] && (state.day === 15 || recorded)) {
      throw new Error(`危機傷害紀錄與目前狀態不一致：${id}`);
    }
  }
  if (!routes || routes.support !== (motherPlan === "support") || routes.vessel !== (motherPlan === "vessel")
    || routes.evacuate !== (motherPlan === "evacuate") || routes.publish !== (motherPlan === "evacuate")) {
    throw new Error("危機路線紀錄與母株方案不一致");
  }
  return { ...crisis, motherPlan, outcome };
}

export function rescueV2Patient(state: V2GameState, request: V2RescueRequest): V2GameState {
  const crisis = requireStage(state, "rescue");
  const { patientId, choice } = request;
  if (!Object.hasOwn(V2_RESCUE_OPTIONS, patientId)) throw new Error("須指定有效救援病患");
  const options: Readonly<Record<string, RescueOption>> = V2_RESCUE_OPTIONS[patientId];
  if (!Object.hasOwn(options, choice)) throw new Error("此病患沒有該救援選項");
  if (Object.hasOwn(crisis.rescues, patientId)) throw new Error("此病患已救援");
  const { delta, core } = options[choice];
  if (core && !state.cores[core]) throw new Error(`此救援需要 ${core}`);
  const result = applyV2NumericEffect(state, { patient: { id: patientId, delta } });
  return { ...result, crisis: { ...crisis, rescues: { ...crisis.rescues, [patientId]: choice } } };
}

// 後端可在最後一次救援後直接呼叫以跳過技能。
export function finishV2Rescues(state: V2GameState): V2GameState {
  const crisis = requireStage(state, "rescue");
  if (!allV2RescuesComplete(crisis)) throw new Error("須先完成三位病患的救援");
  return { ...state, crisisStage: "motherPlant" };
}

function recordInjuries(previous: V2GameState, checkpoint: V2GameState): V2GameState["irreversibleInjuries"] {
  const injuries = { ...previous.irreversibleInjuries };
  for (const id of patients) {
    const { R } = checkpoint.patients[id];
    injuries[id] ||= R === 100 || (checkpoint.M >= 90 && R >= 80);
  }
  return injuries;
}

export function resolveV2MotherPlant(state: V2GameState, plan: V2MotherPlantPlan): V2GameState {
  const crisis = requireStage(state, "motherPlant");
  const { E1, E2, E3, E4 } = state.evidence;
  let delta: V2PatientDelta;
  let motherDelta: number;
  switch (plan) {
    case "support":
      delta = { H: 20, R: -20, T: -10 };
      motherDelta = 30;
      break;
    case "shutdown":
      delta = { R: E3 ? -20 : -10 };
      motherDelta = -20;
      break;
    case "vessel":
      if (!E2 || !E4) throw new Error("容器方案需要 E2 與 E4");
      delta = { R: -35 };
      motherDelta = -state.M;
      break;
    case "evacuate":
      if (!(E1 && E2 && E3 && E4 && state.midEvents.nurseAssistance)) {
        throw new Error("公開並疏散需要 E1–E4 與 L");
      }
      if (crisis.policy.evacuationRequiresBackup && !state.earlyEvents.externalBackupBooked && !state.midEvents.externalBackupBooked) {
        throw new Error("公開並疏散需要預約外援");
      }
      delta = { R: -25 };
      motherDelta = -30;
      break;
    default:
      throw new Error("未知母株方案");
  }

  const effected = applyV2NumericEffect(applyToAll(state, delta), { M: motherDelta });
  const bounds = crisis.policy.motherLoadBounds;
  const result = bounds ? { ...effected, M: Math.max(bounds.min, Math.min(bounds.max, effected.M)) } : effected;
  const checkpoint = crisis.policy.injuryTiming === "beforeMother" ? state : result;
  const irreversibleInjuries = recordInjuries(state, checkpoint);
  return {
    ...result,
    irreversibleInjuries,
    crisisStage: "complete",
    day15CrisisCompleted: true,
    crisis: {
      ...crisis,
      motherPlan: plan,
      outcome: {
        R: { A: result.patients.A.R, B: result.patients.B.R, C: result.patients.C.R },
        irreversibleInjuries
      },
      routes: { support: plan === "support", vessel: plan === "vessel", evacuate: plan === "evacuate", publish: plan === "evacuate" }
    }
  };
}
