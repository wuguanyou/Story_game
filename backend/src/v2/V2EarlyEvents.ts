import type { PatientId } from "../game/GameState.js";
import { applyV2NumericEffect, requireV2Candidate, spendV2AP, type V2EarlyEventId, type V2GameState, type V2PatientDelta } from "./V2GameState.js";
import { recordV2Visit } from "./V2Schedule.js";

interface EventChoice {
  readonly ap: 0 | 1 | "candidate";
  readonly delta?: V2PatientDelta;
  readonly W?: number;
}

interface EventDefinition {
  readonly day: number;
  readonly patient?: PatientId;
  readonly choices: Readonly<Record<string, EventChoice>>;
}

export const V2_EARLY_EVENTS = {
  prologue: { day: 1, choices: { keepTape: { ap: 0 }, sendCopy: { ap: 0 }, photoOnly: { ap: 0 } } },
  day1: { day: 1, choices: {
    acceptRules: { ap: 0, W: -1 }, askWestWing: { ap: "candidate", W: 1 }, askNurse: { ap: 0 }
  } },
  day2: { day: 2, patient: "A", choices: {
    inspect: { ap: "candidate", delta: { H: 10, T: -5, R: -5 } },
    accompany: { ap: "candidate", delta: { H: 2, T: 10, R: -5 } },
    coPlan: { ap: "candidate", delta: { H: 7, T: 7, R: -8 } }
  } },
  day3: { day: 3, patient: "B", choices: {
    alwaysStay: { ap: "candidate", delta: { T: 15, R: 5, D: 20 } },
    promise: { ap: "candidate", delta: { H: 7, T: 8, R: -8 } },
    cutVine: { ap: "candidate", delta: { H: 15, T: -12, R: 8 } }
  } },
  day4: { day: 4, choices: {
    acceptDevice: { ap: 0 }, refuseDevice: { ap: 0, W: 1 }, negotiateRecords: { ap: 1 }
  } },
  day5: { day: 5, patient: "C", choices: {
    calm: { ap: "candidate", delta: { H: 8, T: -5, R: -5 } },
    askPhoto: { ap: "candidate", delta: { T: 10, R: -5 } },
    returnPhoto: { ap: "candidate", delta: { T: 8, R: -10 } }
  } },
  day6: { day: 6, patient: "B", choices: {
    readTogether: { ap: "candidate", delta: { T: 12, R: -6 } },
    express: { ap: "candidate", delta: { H: 5, T: 7, D: -10 } },
    practice: { ap: "candidate", delta: { H: 5, T: 5, R: -6, D: -15 } }
  } },
  day7: { day: 7, choices: {
    returnRecord: { ap: "candidate", W: -1 },
    noteCode: { ap: "candidate", W: 1 },
    showTape: { ap: "candidate", W: 2 }
  } },
  backupE1: { day: 7, choices: { backup: { ap: 1 } } },
  archiveEscort: { day: 7, choices: { request: { ap: 0 } } }
} as const satisfies Record<V2EarlyEventId, EventDefinition>;

type Day2Choice = keyof typeof V2_EARLY_EVENTS.day2.choices;

export type V2EarlyEventRequest = {
  [Id in V2EarlyEventId]: { readonly id: Id; readonly choice: keyof typeof V2_EARLY_EVENTS[Id]["choices"] };
}[V2EarlyEventId];

export interface V2EarlyEventPolicy {
  readonly treatmentInvestigationCost: 0 | 1;
  readonly patientEventCountsAsVisit: boolean;
  readonly sendCopyGrantsE1: boolean;
  readonly earlyArchiveRestriction: "recordOnly" | "requireEscort";
  readonly showTapeRequiresE1: boolean;
  readonly day2RespectfulChoices: readonly Day2Choice[];
  readonly day5TrustTiming: "beforeChoice" | "afterChoice";
  readonly missedPromise: "stackWithNeglect" | "replaceNeglect";
}

export function validateV2EarlyEventPolicy(policy: V2EarlyEventPolicy): void {
  if (!policy || (policy.treatmentInvestigationCost !== 0 && policy.treatmentInvestigationCost !== 1)
    || typeof policy.patientEventCountsAsVisit !== "boolean" || typeof policy.sendCopyGrantsE1 !== "boolean"
    || !["recordOnly", "requireEscort"].includes(policy.earlyArchiveRestriction)
    || typeof policy.showTapeRequiresE1 !== "boolean" || !Array.isArray(policy.day2RespectfulChoices)
    || !policy.day2RespectfulChoices.every(choice => Object.hasOwn(V2_EARLY_EVENTS.day2.choices, choice))
    || !["beforeChoice", "afterChoice"].includes(policy.day5TrustTiming)
    || !["stackWithNeglect", "replaceNeglect"].includes(policy.missedPromise)) {
    throw new Error("須明確提供完整的 V2 早期事件候選設定");
  }
}

export function executeV2EarlyEvent(
  state: V2GameState,
  request: V2EarlyEventRequest,
  policy: V2EarlyEventPolicy,
  context: { readonly escortedByNurse?: boolean } = {}
): V2GameState {
  validateV2EarlyEventPolicy(policy);
  requireV2Candidate(state, "early", policy);
  const { id, choice } = request;
  if (!Object.hasOwn(V2_EARLY_EVENTS, id)) throw new Error(`未知事件：${id}`);
  const event: EventDefinition = V2_EARLY_EVENTS[id];
  if (!Object.hasOwn(event.choices, choice)) throw new Error(`未知選項：${id}/${choice}`);
  if (state.day !== event.day) throw new Error(`事件 ${id} 僅適用於第 ${event.day} 天`);
  if (state.nightSettled) throw new Error("今日已結算，不能執行事件");

  const progress = state.earlyEvents;
  if (Object.hasOwn(progress.choices, id)) throw new Error(`事件 ${id} 已選擇`);
  if (id === "archiveEscort" && (state.W < 3 || context.escortedByNurse === true
    || (progress.choices.day7 !== undefined && state.evidence.E1))) {
    throw new Error("目前無須請葉眠陪同進檔案室");
  }
  if (id === "prologue" && (progress.choices.day1 || state.ap !== 5 || state.visitedToday.length > 0)) {
    throw new Error("序章須在第 1 天行動前選擇");
  }
  if (id === "day7" || id === "backupE1") {
    const restricted = progress.earlyArchiveRestriction && policy.earlyArchiveRestriction === "requireEscort";
    const accompanied = context.escortedByNurse === true || progress.choices.archiveEscort === "request";
    if ((state.W >= 3 || restricted) && !accompanied) {
      throw new Error("進檔案室需要葉眠陪同");
    }
    if (id === "backupE1" && state.evidence.E1) throw new Error("已取得 E1，不能再備份");
    if (choice === "showTape" && policy.showTapeRequiresE1 && !state.evidence.E1) {
      throw new Error("出示錄影帶需要 E1");
    }
  }

  const option = event.choices[choice];
  let result = spendV2AP(state, option.ap === "candidate" ? policy.treatmentInvestigationCost : option.ap);
  result = applyV2NumericEffect(result, {
    W: option.W,
    patient: event.patient && option.delta ? { id: event.patient, delta: option.delta } : undefined
  });
  if (event.patient && policy.patientEventCountsAsVisit) result = recordV2Visit(result, event.patient);

  const copySent = id === "prologue" && choice === "sendCopy";
  const trust = policy.day5TrustTiming === "beforeChoice" ? state.patients.C.T : result.patients.C.T;
  return {
    ...result,
    evidence: {
      ...result.evidence,
      E1: result.evidence.E1 || choice === "keepTape" || (copySent && policy.sendCopyGrantsE1) || id === "backupE1",
      E2: result.evidence.E2 || choice === "noteCode"
    },
    earlyEvents: {
      ...progress,
      choices: { ...progress.choices, [id]: choice },
      externalBackupBooked: progress.externalBackupBooked || copySent,
      earlyArchiveRestriction: progress.earlyArchiveRestriction || copySent,
      westWingInquiry: progress.westWingInquiry || choice === "askWestWing",
      nightWarningHeard: progress.nightWarningHeard || choice === "askNurse",
      day2RespectfulChoice: request.id === "day2"
        ? policy.day2RespectfulChoices.includes(request.choice) : progress.day2RespectfulChoice,
      promiseMode: choice === "promise" ? policy.missedPromise : progress.promiseMode,
      hasRecords: progress.hasRecords || choice === "negotiateRecords",
      hasTransferDevice: progress.hasTransferDevice || choice === "acceptDevice",
      sisterDisclosed: progress.sisterDisclosed || (id === "day5" && trust >= 25),
      needsTrustFollowup: progress.needsTrustFollowup || (choice === "askPhoto" && trust < 25),
      practicedIndependence: progress.practicedIndependence || choice === "practice",
      tapeExplanationHeard: progress.tapeExplanationHeard || choice === "showTape"
    }
  };
}

// 僅由後端劇情在白衡發現序章錄影帶時呼叫。
export function exposeV2PrologueTape(state: V2GameState): V2GameState {
  if (state.day > 7 || state.nightSettled || state.earlyEvents.choices.prologue !== "keepTape") {
    throw new Error("目前無法觸發序章錄影帶曝光");
  }
  if (state.earlyEvents.tapeExposed) throw new Error("序章錄影帶已曝光");
  return {
    ...applyV2NumericEffect(state, { W: 1 }),
    earlyEvents: { ...state.earlyEvents, tapeExposed: true }
  };
}
