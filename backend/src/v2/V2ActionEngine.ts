import type { PatientId } from "../game/GameState.js";
import { V2_ACTIONS, type V2ActionDefinition } from "./V2Actions.js";
import { applyV2NumericEffect, spendV2AP, type V2GameState } from "./V2GameState.js";

type V2ActionId = keyof typeof V2_ACTIONS;

type V2ActionRequest =
  | { readonly id: "forcedPruning"; readonly patientId: PatientId; readonly isViolation: boolean }
  | { readonly id: Exclude<V2ActionId, "forcedPruning">; readonly patientId: PatientId };

interface V2ActionContext {
  readonly hasRecords?: boolean;
  readonly hasTransferDevice?: boolean;
}

export function executeV2Action(
  state: V2GameState,
  request: V2ActionRequest,
  context: V2ActionContext = {}
): V2GameState {
  const { id, patientId } = request;
  if (!Object.hasOwn(V2_ACTIONS, id)) throw new Error(`未知的 V2 行動：${id}`);
  if (!Object.hasOwn(state.patients, patientId)) throw new Error(`未知的病患：${patientId}`);
  if (id === "forcedPruning" && typeof request.isViolation !== "boolean") {
    throw new Error("強制修剪須由呼叫端提供違規判定");
  }

  const action: V2ActionDefinition = V2_ACTIONS[id];
  const requirements = action.prerequisites;
  if (requirements?.records && context.hasRecords !== true) {
    throw new Error("專業治療需要病歷");
  }
  if (requirements?.minTrust !== undefined && state.patients[patientId].T < requirements.minTrust) {
    throw new Error(`專業治療需要 T≥${requirements.minTrust}`);
  }
  if (requirements?.transferDevice && context.hasTransferDevice !== true) {
    throw new Error("轉移療法需要已解鎖設備");
  }

  const remaining = spendV2AP(state, action.apCost);
  return applyV2NumericEffect(remaining, {
    ...action.globalDelta,
    ...(id === "forcedPruning" && request.isViolation ? { W: action.warningOnViolation } : {}),
    patient: { id: patientId, delta: action.patientDelta }
  });
}
