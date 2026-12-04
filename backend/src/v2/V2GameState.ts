import { isDeepStrictEqual } from "node:util";
import type { PatientId } from "../game/GameState.js";
import type { V2Candidates } from "./V2Game.js";
import { createV2Personality, type V2PersonalityState } from "./V2Personality.js";

import type { V2CrisisProgress } from "./V2Crisis.js";

import type { V2FinalReport } from "./V2FinalReport.js";

export type V2EvidenceId = "E1" | "E2" | "E3" | "E4" | "E5";
export type V2CoreId = "K1" | "K2" | "K3";

export interface V2PatientStats {
  readonly H: number;
  readonly T: number;
  readonly R: number;
  readonly D: number;
}

export type V2EarlyEventId = "prologue" | "day1" | "day2" | "day3" | "day4" | "day5" | "day6" | "day7" | "backupE1" | "archiveEscort";

export interface V2EarlyEventState {
  readonly choices: Readonly<Partial<Record<V2EarlyEventId, string>>>;
  readonly hasRecords: boolean;
  readonly hasTransferDevice: boolean;
  readonly externalBackupBooked: boolean;
  readonly earlyArchiveRestriction: boolean;
  readonly tapeExposed: boolean;
  readonly westWingInquiry: boolean;
  readonly nightWarningHeard: boolean;
  readonly day2RespectfulChoice?: boolean;
  readonly day2NightOutcome?: "askedForHelp" | "nurseIntervened";
  readonly promiseMode?: "stackWithNeglect" | "replaceNeglect";
  readonly promiseOutcome?: "kept" | "missed";
  readonly sisterDisclosed: boolean;
  readonly needsTrustFollowup: boolean;
  readonly practicedIndependence: boolean;
  readonly tapeExplanationHeard: boolean;
}

export interface V2MidEventState {
  readonly choices: Readonly<Partial<Record<"day8" | "day9" | "day10" | "day11" | "day12" | "day13" | "backupE3", string>>>;
  readonly coreMakeups: readonly V2CoreId[];
  readonly nurseAssistance: boolean;
  readonly basementKey: boolean;
  readonly isolationReady: boolean;
  readonly externalBackupBooked: boolean;
  readonly childhoodFlashback: boolean;
  readonly originExplained: boolean;
  readonly trustFollowupCompleted?: boolean;
}

export interface V2PostCrisisState {
  readonly choices: Readonly<Partial<Record<"day16" | "day17" | "day18" | "day19" | "day20", string>>>;
  readonly referralArranged: boolean;
  readonly referredPatient?: PatientId;
  readonly alternateCarePatient?: PatientId;
  readonly stay: boolean;
  readonly publish: boolean;
  readonly professionalTreatment?: { readonly day: number; readonly counts: Readonly<Partial<Record<PatientId, number>>> };
  readonly proxyCare?: { readonly day: number; readonly patients: readonly PatientId[] };
}

export interface V2GameState {
  /** 由 createV2Game 在建立遊戲時固定的整局候選設定。未經 createV2Game 建立的狀態沒有此欄位。 */
  readonly candidates?: V2Candidates;
  /** 已套用的指令識別碼，用來拒絕重送。 */
  readonly commandIds?: readonly string[];
  readonly day: number;
  readonly ap: number;
  readonly finalDay?: Readonly<{ evidenceOrganized: boolean; farewells: readonly PatientId[] }>;
  readonly finalReport?: V2FinalReport;
  readonly visitedToday: readonly PatientId[];
  readonly nightSettled: boolean;
  readonly day15CrisisCompleted: boolean;
  readonly crisisStage: "inactive" | "rescue" | "motherPlant" | "complete";
  readonly crisis?: V2CrisisProgress;
  readonly irreversibleInjuries: Readonly<Record<PatientId, boolean>>;
  readonly personalitySkillUsed: boolean;
  readonly personality: V2PersonalityState;
  readonly patients: Readonly<Record<PatientId, V2PatientStats>>;
  readonly M: number;
  readonly W: number;
  readonly earlyEvents: V2EarlyEventState;
  readonly midEvents: V2MidEventState;
  readonly postCrisis: V2PostCrisisState;
  readonly evidence: Readonly<Record<V2EvidenceId, boolean>>;
  readonly cores: Readonly<Record<V2CoreId, boolean>>;
}

export type V2PatientDelta = Partial<V2PatientStats>;

export interface V2NumericEffect {
  readonly patient?: { readonly id: PatientId; readonly delta: V2PatientDelta };
  readonly M?: number;
  readonly W?: number;
}

export function getV2DailyAP(day: number): number {
  return day === 15 ? 0 : 5;
}

export function createInitialV2GameState(): V2GameState {
  return {
    day: 1,
    ap: getV2DailyAP(1),
    visitedToday: [],
    nightSettled: false,
    day15CrisisCompleted: false,
    crisisStage: "inactive",
    irreversibleInjuries: { A: false, B: false, C: false },
    personalitySkillUsed: false,
    personality: createV2Personality(),
    patients: {
      A: { H: 20, T: 10, R: 25, D: 0 },
      B: { H: 15, T: 30, R: 30, D: 0 },
      C: { H: 10, T: 5, R: 40, D: 0 }
    },
    M: 20,
    W: 0,
    earlyEvents: {
      choices: {},
      hasRecords: false,
      hasTransferDevice: false,
      externalBackupBooked: false,
      earlyArchiveRestriction: false,
      tapeExposed: false,
      westWingInquiry: false,
      nightWarningHeard: false,
      sisterDisclosed: false,
      needsTrustFollowup: false,
      practicedIndependence: false,
      tapeExplanationHeard: false
    },
    midEvents: {
      choices: {},
      coreMakeups: [],
      nurseAssistance: false,
      basementKey: false,
      isolationReady: false,
      externalBackupBooked: false,
      childhoodFlashback: false,
      originExplained: false
    },
    postCrisis: { choices: {}, referralArranged: false, stay: false, publish: false },
    evidence: { E1: false, E2: false, E3: false, E4: false, E5: false },
    cores: { K1: false, K2: false, K3: false }
  };
}

/** 本局已固定候選設定時，呼叫端傳入的設定必須與建立遊戲時相同。 */
export function requireV2Candidate<Key extends keyof V2Candidates>(
  state: V2GameState, key: Key, policy: unknown
): void {
  const stored = state.candidates?.[key];
  if (stored !== undefined && !isDeepStrictEqual(stored, policy)) {
    throw new Error("候選設定與本局建立時不一致，遊玩途中不得切換");
  }
}

export function requireV2GameActive(state: V2GameState): void {
  if (state.finalReport) throw new Error("報告已提交，遊戲狀態已鎖定");
}

export function spendV2AP(state: V2GameState, cost: number): V2GameState {
  requireV2GameActive(state);
  if (!Number.isSafeInteger(cost) || cost < 0) {
    throw new Error("AP 成本必須是非負安全整數");
  }
  if (state.ap < cost) throw new Error("AP 不足");
  return { ...state, ap: state.ap - cost };
}

function addDelta(value: number, delta: number | undefined, field: string, max?: number): number {
  if (delta === undefined) return value;
  if (!Number.isFinite(delta)) throw new Error(`${field} 的變化量必須是有限數字`);

  const result = value + delta;
  if (!Number.isFinite(result)) throw new Error(`${field} 的結果必須是有限數字`);
  return max === undefined ? result : Math.max(0, Math.min(max, result));
}

export function applyV2NumericEffect(state: V2GameState, effect: V2NumericEffect): V2GameState {
  requireV2GameActive(state);
  const M = addDelta(state.M, effect.M, "M");
  const W = addDelta(state.W, effect.W, "W", 5);
  const { patient } = effect;
  if (!patient) return { ...state, M, W };

  const { id, delta } = patient;
  if (!Object.hasOwn(state.patients, id)) throw new Error(`未知的病患：${id}`);
  const current = state.patients[id];
  return {
    ...state,
    M,
    W,
    patients: {
      ...state.patients,
      [id]: {
        H: addDelta(current.H, delta.H, "H", 100),
        T: addDelta(current.T, delta.T, "T", 100),
        R: addDelta(current.R, delta.R, "R", 100),
        D: addDelta(current.D, delta.D, "D", 100)
      }
    }
  };
}
