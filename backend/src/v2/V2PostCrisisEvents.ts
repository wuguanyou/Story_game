import type { PatientId } from "../game/GameState.js";
import { V2_ACTIONS } from "./V2Actions.js";
import { recordV2Care, requireV2CareActor, requireV2ProfessionalTreatment, validateV2CarePolicy, type V2CarePolicy } from "./V2Care.js";
import { requireV2CrisisResolved } from "./V2Crisis.js";
import { applyV2NumericEffect, requireV2Candidate, spendV2AP, type V2GameState, type V2PatientDelta } from "./V2GameState.js";
import { recordV2Visit } from "./V2Schedule.js";

interface EventChoice {
  readonly ap: 0 | "candidate";
  readonly delta?: V2PatientDelta;
  readonly target?: "one" | "all";
  readonly M?: number;
}

export const V2_POST_CRISIS_EVENTS = {
  day16: { day: 16, choices: {
    treatInjured: { ap: "candidate", target: "one", delta: { R: -15, H: 8 } },
    repairEquipment: { ap: "candidate", M: -10 },
    arrangeReferral: { ap: "candidate" }
  } },
  day17: { day: 17, choices: {
    groupActivity: { ap: "candidate", target: "all", delta: { T: 5 } },
    professionalTreatment: { ap: "candidate", target: "one", delta: V2_ACTIONS.professionalTreatment.patientDelta },
    changeCaregiver: { ap: "candidate", target: "one", delta: { D: -20, T: -3 } }
  } },
  day18: { day: 18, choices: {
    releaseRecording: { ap: 0 }, requestStop: { ap: 0 }, exchangeResources: { ap: 0, M: -10 }
  } },
  day19: { day: 19, choices: {
    planFuture: { ap: "candidate", target: "one", delta: { H: 5, T: 8, D: -10 } },
    alwaysStay: { ap: "candidate", target: "one", delta: { T: 15, D: 20 } },
    referPatient: { ap: "candidate", target: "one", delta: { H: 10, R: -10 } }
  } },
  day20: { day: 20, choices: {
    farewell: { ap: "candidate", target: "one", delta: { T: 8, D: -10 } },
    applyStay: { ap: 0 }, handOverEvidence: { ap: 0 }
  } }
} as const satisfies Record<string, { day: number; choices: Record<string, EventChoice> }>;

type EventId = keyof typeof V2_POST_CRISIS_EVENTS;
type EventOption<Id extends EventId, Choice extends keyof typeof V2_POST_CRISIS_EVENTS[Id]["choices"]> =
  { readonly id: Id; readonly choice: Choice }
  & (typeof V2_POST_CRISIS_EVENTS[Id]["choices"][Choice] extends { target: "one" }
    ? { readonly patientId: PatientId } : { readonly patientId?: never });

export type V2PostCrisisRequest = {
  [Id in EventId]: {
    [Choice in keyof typeof V2_POST_CRISIS_EVENTS[Id]["choices"]]: EventOption<Id, Choice>;
  }[keyof typeof V2_POST_CRISIS_EVENTS[Id]["choices"]];
}[EventId] | { readonly id: "makeupL" };

export interface V2PostCrisisPolicy extends V2CarePolicy {
  readonly treatmentInvestigationCost: 0 | 1;
  readonly patientEventCountsAsVisit: boolean;
  readonly day16TreatmentTarget: "anyPatient" | "irreversibleOnly";
  readonly day18WarningReduction: number | null;
}

export function validateV2PostCrisisPolicy(policy: V2PostCrisisPolicy): void {
  validateV2CarePolicy(policy);
  const reduction = policy.day18WarningReduction;
  if (![0, 1].includes(policy.treatmentInvestigationCost)
    || typeof policy.patientEventCountsAsVisit !== "boolean"
    || !["anyPatient", "irreversibleOnly"].includes(policy.day16TreatmentTarget)
    || (reduction !== null && (!Number.isSafeInteger(reduction) || reduction < 1))) {
    throw new Error("須明確提供危機後事件候選設定");
  }
}

export function executeV2PostCrisisEvent(
  state: V2GameState, request: V2PostCrisisRequest, policy: V2PostCrisisPolicy,
  context: { readonly actor?: "protagonist" | "nurse" } = {}
): V2GameState {
  validateV2PostCrisisPolicy(policy);
  requireV2Candidate(state, "post", policy);
  if (state.day < 16 || state.day > 20) throw new Error("須在危機完成後的第 16～20 天執行");
  requireV2CrisisResolved(state);
  if (state.nightSettled) throw new Error("今日已結算，不能執行事件");
  if (request.id === "makeupL") {
    if (state.day !== 18) throw new Error("補取得 L 僅限第 18 天");
    if (state.midEvents.nurseAssistance) throw new Error("已取得葉眠協助 L");
    const { E1, E2, E3, E4 } = state.evidence;
    if (!(E1 && E2 && E3 && E4)) throw new Error("補取得 L 需要 E1–E4");
    return { ...state, midEvents: { ...state.midEvents, nurseAssistance: true } };
  }

  const { id, choice, patientId } = request;
  if (!Object.hasOwn(V2_POST_CRISIS_EVENTS, id)) throw new Error(`未知事件：${id}`);
  const event: { day: number; choices: Readonly<Record<string, EventChoice>> } = V2_POST_CRISIS_EVENTS[id];
  if (!Object.hasOwn(event.choices, choice)) throw new Error(`未知選項：${id}/${choice}`);
  if (state.day !== event.day) throw new Error(`事件 ${id} 僅限第 ${event.day} 天`);
  if (Object.hasOwn(state.postCrisis.choices, id)) throw new Error(`事件 ${id} 已選擇`);

  const option = event.choices[choice];
  let patients: readonly PatientId[] = [];
  if (option.target === "one") {
    if (!patientId || !Object.hasOwn(state.patients, patientId)) throw new Error("須指定有效病患");
    patients = [patientId];
    if (choice === "treatInjured" && policy.day16TreatmentTarget === "irreversibleOnly"
      && !state.irreversibleInjuries[patientId]) throw new Error("候選設定僅能治療有永久傷害的病患");
  } else {
    if (patientId !== undefined) throw new Error("此選項不能指定單一病患");
    if (option.target === "all") patients = ["A", "B", "C"];
  }

  if (patients.length > 0) requireV2CareActor(state, context);
  const professionalPatient = choice === "professionalTreatment" ? patientId : undefined;
  if (professionalPatient) requireV2ProfessionalTreatment(state, professionalPatient, policy);

  const cost = option.ap === "candidate" ? policy.treatmentInvestigationCost : option.ap;
  const W = choice === "requestStop" && policy.day18WarningReduction !== null
    ? -policy.day18WarningReduction : undefined;
  let result = applyV2NumericEffect(spendV2AP(state, cost), { M: option.M, W });
  for (const patient of patients) {
    if (option.delta) result = applyV2NumericEffect(result, { patient: { id: patient, delta: option.delta } });
    if (policy.patientEventCountsAsVisit) result = recordV2Visit(result, patient);
  }
  result = recordV2Care(result, patients, context, professionalPatient);
  return {
    ...result,
    evidence: choice === "releaseRecording" ? { ...result.evidence, E5: true } : result.evidence,
    postCrisis: {
      ...result.postCrisis,
      choices: { ...result.postCrisis.choices, [id]: choice },
      referralArranged: result.postCrisis.referralArranged || choice === "arrangeReferral",
      ...(choice === "referPatient" ? { referredPatient: patientId } : {}),
      ...(choice === "changeCaregiver" ? { alternateCarePatient: patientId } : {}),
      stay: result.postCrisis.stay || choice === "applyStay",
      publish: result.postCrisis.publish || choice === "handOverEvidence"
    }
  };
}
