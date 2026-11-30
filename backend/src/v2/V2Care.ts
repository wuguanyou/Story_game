import type { PatientId } from "../game/GameState.js";
import { V2_ACTIONS } from "./V2Actions.js";
import { requireV2GameActive, type V2GameState } from "./V2GameState.js";

export interface V2CarePolicy {
  readonly professionalTreatmentDailyLimit: number | null;
  readonly transferAfterEvacuation: "allow" | "block";
}

// 由可信任的後端劇情決定照護執行者，尚未接入 HTTP。
export interface V2CareContext {
  readonly actor?: "protagonist" | "nurse";
  readonly policy?: V2CarePolicy;
}

export function getV2CareMode(state: V2GameState): "direct" | "nurseProxy" {
  return state.day > 15 && state.crisis?.routes.vessel ? "nurseProxy" : "direct";
}

export function requireV2CareActor(state: V2GameState, context: V2CareContext): void {
  if (getV2CareMode(state) === "nurseProxy" && context.actor !== "nurse") {
    throw new Error("容器路線主角限於溫室，病房照護需要葉眠代理");
  }
}

export function validateV2CarePolicy(policy: V2CarePolicy | undefined): asserts policy is V2CarePolicy {
  if (!policy || !["allow", "block"].includes(policy.transferAfterEvacuation)
    || (policy.professionalTreatmentDailyLimit !== null
      && (!Number.isSafeInteger(policy.professionalTreatmentDailyLimit) || policy.professionalTreatmentDailyLimit < 1))) {
    throw new Error("須明確提供危機後照護候選設定");
  }
}

export function requireV2ProfessionalTreatment(
  state: V2GameState, patient: PatientId, policy?: V2CarePolicy
): void {
  const { records, minTrust } = V2_ACTIONS.professionalTreatment.prerequisites;
  if (records && !state.earlyEvents.hasRecords) throw new Error("專業治療需要病歷");
  if (state.patients[patient].T < minTrust) throw new Error(`專業治療需要 T≥${minTrust}`);
  if (state.day <= 15) return;
  validateV2CarePolicy(policy);
  const limit = policy.professionalTreatmentDailyLimit;
  const uses = state.postCrisis.professionalTreatment;
  const count = uses?.day === state.day ? uses.counts[patient] ?? 0 : 0;
  if (limit !== null && count >= limit) throw new Error("專業治療超過當日上限");
}

export function recordV2Care(
  state: V2GameState, patients: readonly PatientId[], context: V2CareContext, professionalPatient?: PatientId
): V2GameState {
  requireV2GameActive(state);
  if (state.day <= 15) return state;
  let progress = state.postCrisis;
  if (professionalPatient) {
    const uses = progress.professionalTreatment;
    const counts = uses?.day === state.day ? uses.counts : {};
    progress = {
      ...progress,
      professionalTreatment: { day: state.day, counts: { ...counts, [professionalPatient]: (counts[professionalPatient] ?? 0) + 1 } }
    };
  }
  if (context.actor === "nurse" && patients.length > 0) {
    const previous = progress.proxyCare?.day === state.day ? progress.proxyCare.patients : [];
    progress = { ...progress, proxyCare: { day: state.day, patients: [...new Set([...previous, ...patients])] } };
  }
  return progress === state.postCrisis ? state : { ...state, postCrisis: progress };
}
