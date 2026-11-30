import type { PatientId } from "../game/GameState.js";
import { V2_ACTIONS, type V2ActionDefinition } from "./V2Actions.js";
import { applyV2NumericEffect, requireV2GameActive, spendV2AP, type V2GameState } from "./V2GameState.js";
import { requireV2CareActor, requireV2ProfessionalTreatment, recordV2Care, validateV2CarePolicy, type V2CareContext } from "./V2Care.js";
import { recordV2Visit } from "./V2Schedule.js";

type V2ActionId = keyof typeof V2_ACTIONS;

type V2ActionRequest =
  | { readonly id: "forcedPruning"; readonly patientId: PatientId; readonly isViolation: boolean }
  | { readonly id: Exclude<V2ActionId, "forcedPruning">; readonly patientId: PatientId };

export function executeV2Action(
  state: V2GameState,
  request: V2ActionRequest,
  context: V2CareContext = {}
): V2GameState {
  requireV2GameActive(state);
  if (state.day === 15) throw new Error("第 15 天不能執行通用行動");
  if (state.nightSettled) throw new Error("今日已結算，不能執行通用行動");
  const { id, patientId } = request;
  if (!Object.hasOwn(V2_ACTIONS, id)) throw new Error(`未知的 V2 行動：${id}`);
  if (!Object.hasOwn(state.patients, patientId)) throw new Error(`未知的病患：${patientId}`);
  if (id === "forcedPruning" && typeof request.isViolation !== "boolean") {
    throw new Error("強制修剪須由呼叫端提供違規判定");
  }

  const action: V2ActionDefinition = V2_ACTIONS[id];
  requireV2CareActor(state, context);
  if (id === "professionalTreatment") requireV2ProfessionalTreatment(state, patientId, context.policy);
  if (id === "transferTherapy") {
    if (!state.earlyEvents.hasTransferDevice) throw new Error("轉移療法需要已解鎖設備");
    if (state.day > 15) {
      validateV2CarePolicy(context.policy);
      if (state.crisis?.routes.evacuate && context.policy.transferAfterEvacuation === "block") {
        throw new Error("候選設定禁止疏散後使用轉移療法");
      }
    }
  }

  const remaining = spendV2AP(state, action.apCost);
  const updated = applyV2NumericEffect(remaining, {
    ...action.globalDelta,
    ...(id === "forcedPruning" && request.isViolation ? { W: action.warningOnViolation } : {}),
    patient: { id: patientId, delta: action.patientDelta }
  });
  return recordV2Care(recordV2Visit(updated, patientId), [patientId], context,
    id === "professionalTreatment" ? patientId : undefined);
}
