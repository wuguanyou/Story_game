import type { PatientId } from "../game/GameState.js";
import { recordV2Care, requireV2CareActor, type V2CareContext } from "./V2Care.js";
import { requireV2CrisisResolved, type V2CrisisProgress, type V2MotherPlantPlan, type V2ResolvedCrisis } from "./V2Crisis.js";
import { requireV2Candidate, requireV2GameActive, spendV2AP, type V2CoreId, type V2GameState } from "./V2GameState.js";
import type { V2PersonalityType } from "./V2Personality.js";
import { V2_PERSONALITY_SKILLS } from "./V2PersonalitySkills.js";
import { recordV2Visit, settleV2Night, type V2SchedulePolicy } from "./V2Schedule.js";

const coreByPatient = { A: "K1", B: "K2", C: "K3" } as const satisfies Record<PatientId, V2CoreId>;
const patients = ["A", "B", "C"] as const;

const achievements = {
  "06_dawn_gate": "ending_06",
  "05_white_garden": "ending_05",
  "04_withered_all": "ending_04",
  "03_entangled": "ending_03",
  "01_symbiotic_flower": "ending_01",
  "02_sterile_greenhouse": "ending_02",
  fallback_ordinary: null
} as const;

export type V2EndingId = keyof typeof achievements;
export type V2EpilogueId = "autonomous_recovery" | "estranged_recovery" | "dependent_care" | "long_term_care" | "ongoing_treatment";
export const V2_ENDING_IDS = Object.keys(achievements) as readonly V2EndingId[];
export const V2_EPILOGUE_IDS: readonly V2EpilogueId[] = [
  "autonomous_recovery", "estranged_recovery", "dependent_care", "long_term_care", "ongoing_treatment"
];

type EndingId = V2EndingId;
type EpilogueId = V2EpilogueId;

export interface V2FinalDayPolicy {
  readonly organizeEvidenceCost: 0 | 1;
  readonly farewellCost: 0 | 1;
  readonly farewellCountsAsVisit: boolean;
}

export interface V2ReportPolicy {
  readonly requireEmptyAP: boolean;
  readonly goodEndingMaxD: number | null;
  readonly goodEndingMaxM: number | null;
  readonly epilogueOverlap: "allMatches" | "priority";
  readonly uncontrolledCrisis: "residualRisk" | "residualRiskOrInjury";
}

export interface V2FinalReport {
  readonly ending: EndingId;
  readonly achievementId: (typeof achievements)[EndingId];
  readonly epilogues: Readonly<Record<PatientId, readonly EpilogueId[]>>;
  readonly personality: V2GameState["personality"]["locked"];
  readonly skill: Readonly<{ id: V2PersonalityType; name: string; used: boolean }> | null;
  readonly confinedToGreenhouse: boolean;
  readonly crisisUncontrolled: boolean;
  readonly finalStats: Readonly<Pick<V2GameState, "ap" | "patients" | "M" | "W" | "irreversibleInjuries">>;
  readonly decisions: Readonly<{
    earlyChoices: V2GameState["earlyEvents"]["choices"];
    middleChoices: V2GameState["midEvents"]["choices"];
    lateChoices: V2GameState["postCrisis"]["choices"];
    rescues: V2CrisisProgress["rescues"];
    motherPlan: V2MotherPlantPlan;
    routes: V2CrisisProgress["routes"] & { readonly stay: boolean };
    evidence: V2GameState["evidence"];
    cores: V2GameState["cores"];
    nurseAssistance: boolean;
    finalDay: NonNullable<V2GameState["finalDay"]>;
  }>;
}

function requireFinalDay(state: V2GameState): V2ResolvedCrisis {
  if (state.day !== 21) throw new Error("僅限第 21 天");
  let crisis: V2ResolvedCrisis;
  try {
    crisis = requireV2CrisisResolved(state);
  } catch (error) {
    throw new Error(`第 21 天需要完整的危機結算紀錄：${(error as Error).message}`, { cause: error });
  }
  if (!state.personality.locked) throw new Error("第 21 天需要已鎖定的人格判定");
  return crisis;
}

export type V2FinalDayAction =
  | { readonly id: "organizeEvidence" }
  | { readonly id: "farewell"; readonly patientId: PatientId };

export function executeV2FinalDayAction(
  state: V2GameState, action: V2FinalDayAction, policy: V2FinalDayPolicy, context: V2CareContext = {}
): V2GameState {
  requireV2GameActive(state);
  requireFinalDay(state);
  if (state.nightSettled) throw new Error("今日已結算，不能執行行動");
  validateV2FinalDayPolicy(policy);
  requireV2Candidate(state, "finalDay", policy);
  const progress = state.finalDay ?? { evidenceOrganized: false, farewells: [] };
  if (action.id === "organizeEvidence") {
    if (progress.evidenceOrganized) throw new Error("已整理證據");
    return { ...spendV2AP(state, policy.organizeEvidenceCost), finalDay: { ...progress, evidenceOrganized: true } };
  }
  if (action.id !== "farewell" || !Object.hasOwn(state.patients, action.patientId)) {
    throw new Error("須指定有效的告別病患");
  }
  const { patientId } = action;
  if (progress.farewells.includes(patientId)) throw new Error("已與此病患告別");
  requireV2CareActor(state, context);
  let result = spendV2AP(state, policy.farewellCost);
  if (policy.farewellCountsAsVisit) result = recordV2Visit(result, patientId);
  result = recordV2Care(result, [patientId], context);
  return { ...result, finalDay: { ...progress, farewells: [...progress.farewells, patientId] } };
}

export function validateV2FinalDayPolicy(policy: V2FinalDayPolicy): void {
  if (!policy || ![0, 1].includes(policy.organizeEvidenceCost) || ![0, 1].includes(policy.farewellCost)
    || typeof policy.farewellCountsAsVisit !== "boolean") {
    throw new Error("須明確提供第 21 天行動候選設定");
  }
}

export function validateV2ReportPolicy(policy: V2ReportPolicy): void {
  if (!policy || typeof policy.requireEmptyAP !== "boolean"
    || !["allMatches", "priority"].includes(policy.epilogueOverlap)
    || !["residualRisk", "residualRiskOrInjury"].includes(policy.uncontrolledCrisis)
    || (policy.goodEndingMaxD !== null && (!Number.isFinite(policy.goodEndingMaxD)
      || policy.goodEndingMaxD < 0 || policy.goodEndingMaxD > 100))
    || (policy.goodEndingMaxM !== null && !Number.isFinite(policy.goodEndingMaxM))) {
    throw new Error("須明確提供完整的結局候選設定");
  }
}

function evaluateEnding(
  state: V2GameState, routes: V2FinalReport["decisions"]["routes"], uncontrolled: boolean, policy: V2ReportPolicy
): EndingId {
  const { cores, evidence, irreversibleInjuries } = state;
  const allCores = cores.K1 && cores.K2 && cores.K3;
  const noInjuries = patients.every(id => !irreversibleInjuries[id]);
  const goodCondition = allCores && noInjuries && patients.every(id => {
    const { H, T, R, D } = state.patients[id];
    return H >= 80 && T >= 80 && R < 30 && (policy.goodEndingMaxD === null || D <= policy.goodEndingMaxD);
  }) && (policy.goodEndingMaxM === null || state.M <= policy.goodEndingMaxM);

  const allEvidence = evidence.E1 && evidence.E2 && evidence.E3 && evidence.E4 && evidence.E5;
  if (routes.evacuate && routes.publish && allEvidence
    && state.midEvents.nurseAssistance && goodCondition) return "06_dawn_gate";
  if (routes.vessel && evidence.E2 && evidence.E4 && allCores && noInjuries) return "05_white_garden";
  if (patients.some(id => state.patients[id].R === 100 || (irreversibleInjuries[id] && state.patients[id].R >= 80))
    || (uncontrolled && patients.every(id => state.patients[id].H < 60 && state.patients[id].T < 60))) {
    return "04_withered_all";
  }
  if (routes.stay && patients.some(id => {
    const { H, T, D } = state.patients[id];
    return T >= 80 && H < 60 && D >= 60;
  })) return "03_entangled";
  if (!routes.vessel && !routes.support && goodCondition) return "01_symbiotic_flower";
  if (routes.support || (patients.every(id => state.patients[id].H >= 80)
    && patients.some(id => state.patients[id].T < 60))) return "02_sterile_greenhouse";
  return "fallback_ordinary";
}

function epiloguesFor(state: V2GameState, id: PatientId, overlap: V2ReportPolicy["epilogueOverlap"]): EpilogueId[] {
  const { H, T, R, D } = state.patients[id];
  const matches: EpilogueId[] = [];
  if (state.irreversibleInjuries[id]) matches.push("long_term_care");
  if (D >= 60) matches.push("dependent_care");
  if (H >= 80 && T >= 80 && R < 30 && state.cores[coreByPatient[id]]) matches.push("autonomous_recovery");
  if (H >= 80 && T < 60) matches.push("estranged_recovery");
  if (matches.length === 0) return ["ongoing_treatment"];
  return overlap === "priority" ? matches.slice(0, 1) : matches;
}

export function submitV2FinalReport(
  state: V2GameState, schedule: V2SchedulePolicy, policy: V2ReportPolicy
): V2GameState {
  if (state.finalReport) return state;
  const crisis = requireFinalDay(state);
  validateV2ReportPolicy(policy);
  requireV2Candidate(state, "report", policy);
  requireV2Candidate(state, "schedule", schedule);
  if (policy.requireEmptyAP && state.ap > 0) throw new Error("須用完最後一天 AP 才能提交");
  if (schedule.day21Night !== "skip" && schedule.day21Night !== "beforeReport") {
    throw new Error("須明確提供第 21 天夜間結算候選設定");
  }
  if (schedule.day21Night === "skip" && state.nightSettled) {
    throw new Error("第 21 天已結算，不能改為略過");
  }
  const settled = schedule.day21Night === "beforeReport" && !state.nightSettled
    ? settleV2Night(state, schedule) : state;
  const routes = { ...crisis.routes, stay: settled.postCrisis.stay, publish: crisis.routes.publish || settled.postCrisis.publish };
  const uncontrolled = patients.some(id => crisis.outcome.R[id] >= 80
    || (policy.uncontrolledCrisis === "residualRiskOrInjury" && crisis.outcome.irreversibleInjuries[id]));
  const ending = evaluateEnding(settled, routes, uncontrolled, policy);
  const personality = settled.personality.locked;
  const type = personality?.type;
  const report: V2FinalReport = {
    ending,
    achievementId: achievements[ending],
    epilogues: {
      A: epiloguesFor(settled, "A", policy.epilogueOverlap),
      B: epiloguesFor(settled, "B", policy.epilogueOverlap),
      C: epiloguesFor(settled, "C", policy.epilogueOverlap)
    },
    personality,
    skill: type ? { id: type, name: V2_PERSONALITY_SKILLS[type].name, used: settled.personalitySkillUsed } : null,
    confinedToGreenhouse: routes.vessel,
    crisisUncontrolled: uncontrolled,
    finalStats: { ap: settled.ap, patients: settled.patients, M: settled.M, W: settled.W, irreversibleInjuries: settled.irreversibleInjuries },
    decisions: {
      earlyChoices: settled.earlyEvents.choices, middleChoices: settled.midEvents.choices, lateChoices: settled.postCrisis.choices,
      rescues: crisis.rescues, motherPlan: crisis.motherPlan, routes,
      evidence: settled.evidence, cores: settled.cores, nurseAssistance: settled.midEvents.nurseAssistance,
      finalDay: settled.finalDay ?? { evidenceOrganized: false, farewells: [] }
    }
  };
  return { ...settled, finalReport: structuredClone(report) };
}
