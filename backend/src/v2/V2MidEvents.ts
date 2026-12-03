import type { PatientId } from "../game/GameState.js";
import { applyV2NumericEffect, requireV2Candidate, spendV2AP, type V2CoreId, type V2GameState, type V2NumericEffect, type V2PatientDelta } from "./V2GameState.js";
import { recordV2Visit } from "./V2Schedule.js";

export const V2_CORE_DETAILS = {
  K1: { patientId: "A", day: 8, delta: { H: 8, T: 15, R: -8 } },
  K2: { patientId: "B", day: 9, delta: { H: 8, T: 8, R: -8, D: -20 } },
  K3: { patientId: "C", day: 10, delta: { H: 8, T: 12, R: -10 } }
} as const;

interface Choice {
  readonly ap: 0 | 1 | "candidate" | "allDay";
  readonly delta?: V2PatientDelta;
  readonly core?: V2CoreId;
  readonly target?: "one";
  readonly W?: number;
  readonly M?: number;
}

export const V2_MID_EVENTS = {
  day8: { day: 8, patientId: "A", choices: {
    chooseDisclosure: { ap: "candidate", delta: V2_CORE_DETAILS.K1.delta, core: "K1" },
    keepSecret: { ap: "candidate", delta: { T: 15, D: 15 } },
    forget: { ap: "candidate", delta: { H: 5, T: -10 } }
  } },
  day9: { day: 9, patientId: "B", choices: {
    stayAllDay: { ap: "allDay", delta: { T: 18, D: 25 } },
    alone: { ap: "candidate", delta: V2_CORE_DETAILS.K2.delta, core: "K2" },
    askNurse: { ap: "candidate", delta: { T: -3, D: -10, R: -5 } }
  } },
  day10: { day: 10, patientId: "C", choices: {
    writeLetter: { ap: "candidate", delta: V2_CORE_DETAILS.K3.delta, core: "K3" },
    analyze: { ap: "candidate", delta: { H: 12, T: -3, R: -5 } },
    noBlame: { ap: "candidate", delta: { T: 5, R: 5 } }
  } },
  day11: { day: 11, choices: {
    settlePatient: { ap: "candidate", target: "one", delta: { R: -15 } },
    tracePower: { ap: "candidate" },
    touchFlower: { ap: "candidate", M: 10 }
  } },
  day12: { day: 12, choices: {
    guaranteeAnonymity: { ap: 0 }, askTestimony: { ap: 0 }, deferToDirector: { ap: 0, W: -2 }
  } },
  day13: { day: 13, choices: {
    backupE4: { ap: "candidate", W: 1 },
    askExplanation: { ap: "candidate", W: -1 },
    cutRoots: { ap: "candidate", M: -15 }
  } },
  backupE3: { day: 13, choices: { backup: { ap: 1 } } }
} as const satisfies Record<string, { day: number; patientId?: PatientId; choices: Record<string, Choice> }>;

type EventId = keyof typeof V2_MID_EVENTS;
type DailyChoice = {
  [Id in EventId]: { readonly id: Id; readonly choice: Exclude<keyof typeof V2_MID_EVENTS[Id]["choices"], "settlePatient"> };
}[EventId];

export type V2MidEventRequest = DailyChoice
  | { readonly id: "day11"; readonly choice: "settlePatient"; readonly patientId: PatientId }
  | { readonly id: "trustFollowup" }
  | { readonly id: "makeupCore"; readonly core: V2CoreId }
  | { readonly id: "prepareIsolation" }
  | { readonly id: "bookBackup" };

export interface V2MidEventPolicy {
  readonly trustGateScope: "coreChoice" | "wholeEvent";
  readonly basementAccess: "recheck" | "sameVisit";
  readonly treatmentInvestigationCost: 0 | 1;
  readonly patientEventCountsAsVisit: boolean;
  readonly day9AllDayCost: 2 | 3;
  readonly coreMakeupLimit: "globalOnce" | "perCoreOnce";
  readonly coreMakeupWindow: "days8To14" | "afterMainDay";
  readonly k2MakeupRequiresPractice: boolean;
  readonly cutRootsBlocksE3Backup: boolean;
  readonly bookBackupCost: 0 | 1;
  readonly day10TrustFollowup: "disabled" | "freeDialogue";
}

export function validateV2MidEventPolicy(policy: V2MidEventPolicy): void {
  if (!policy || !["coreChoice", "wholeEvent"].includes(policy.trustGateScope)
    || !["recheck", "sameVisit"].includes(policy.basementAccess)
    || ![0, 1].includes(policy.treatmentInvestigationCost)
    || ![2, 3].includes(policy.day9AllDayCost) || ![0, 1].includes(policy.bookBackupCost)
    || typeof policy.patientEventCountsAsVisit !== "boolean"
    || !["globalOnce", "perCoreOnce"].includes(policy.coreMakeupLimit)
    || !["days8To14", "afterMainDay"].includes(policy.coreMakeupWindow)
    || typeof policy.k2MakeupRequiresPractice !== "boolean"
    || typeof policy.cutRootsBlocksE3Backup !== "boolean"
    || !["disabled", "freeDialogue"].includes(policy.day10TrustFollowup)) {
    throw new Error("須明確提供完整的 V2 中期事件候選設定");
  }
}

function applyEventEffect(
  state: V2GameState, cost: number, effect: V2NumericEffect, policy: V2MidEventPolicy
): V2GameState {
  const updated = applyV2NumericEffect(spendV2AP(state, cost), effect);
  return effect.patient && policy.patientEventCountsAsVisit ? recordV2Visit(updated, effect.patient.id) : updated;
}

function makeupCore(state: V2GameState, core: V2CoreId, policy: V2MidEventPolicy): V2GameState {
  if (!Object.hasOwn(V2_CORE_DETAILS, core)) throw new Error(`未知核心：${core}`);
  const { patientId, day, delta } = V2_CORE_DETAILS[core];
  if (policy.coreMakeupWindow === "afterMainDay" && state.day <= day) throw new Error("須在主事件日後補做");
  if (state.cores[core] || state.midEvents.coreMakeups.includes(core)) throw new Error("核心已完成或已補做");
  if (policy.coreMakeupLimit === "globalOnce" && state.midEvents.coreMakeups.length > 0) {
    throw new Error("全局補做次數已達上限");
  }
  if (core === "K3" && policy.day10TrustFollowup === "freeDialogue" && state.earlyEvents.needsTrustFollowup) {
    throw new Error("補做 K3 前需要先完成補信任事件");
  }
  if (state.patients[patientId].T < 50) throw new Error("補做核心需要 T≥50");
  if (core === "K2" && policy.k2MakeupRequiresPractice && !state.earlyEvents.practicedIndependence) {
    throw new Error("補做 K2 需要第 6 天獨立練習");
  }
  // Day 9 awards the choice's numeric effect even when it does not award K2.
  const alreadyAppliedK2Effect = core === "K2" && state.midEvents.choices.day9 === "alone";
  const result = applyEventEffect(state, 1, {
    patient: { id: patientId, delta: alreadyAppliedK2Effect ? {} : delta }
  }, policy);
  return {
    ...result,
    cores: { ...result.cores, [core]: true },
    midEvents: { ...result.midEvents, coreMakeups: [...state.midEvents.coreMakeups, core] }
  };
}

export function executeV2MidEvent(state: V2GameState, request: V2MidEventRequest, policy: V2MidEventPolicy): V2GameState {
  validateV2MidEventPolicy(policy);
  requireV2Candidate(state, "mid", policy);
  if (state.day < 8 || state.day > 14) throw new Error("中期事件僅限第 8～14 天");
  if (state.nightSettled) throw new Error("今日已結算，不能執行事件");
  if (request.id === "makeupCore") return makeupCore(state, request.core, policy);

  const progress = state.midEvents;
  if (request.id === "trustFollowup") {
    const extra = request as Record<string, unknown>;
    if (extra.choice !== undefined || extra.patientId !== undefined || extra.core !== undefined) {
      throw new Error("補信任事件不接受額外參數");
    }
    if (policy.day10TrustFollowup !== "freeDialogue") {
      throw new Error("目前候選設定未啟用補信任事件");
    }
    if (state.day < 10 || state.day > 14) {
      throw new Error("補信任事件僅限第 10～14 天");
    }
    if (progress.trustFollowupCompleted) {
      throw new Error("補信任事件已完成");
    }
    if (!state.earlyEvents.needsTrustFollowup) {
      throw new Error("目前不需要補信任事件");
    }
    return {
      ...spendV2AP(state, 0),
      earlyEvents: { ...state.earlyEvents, needsTrustFollowup: false },
      midEvents: { ...progress, trustFollowupCompleted: true }
    };
  }

  if (request.id === "prepareIsolation" || request.id === "bookBackup") {
    if (state.day !== 14) throw new Error("隔離與外援準備僅限第 14 天");
    if (request.id === "prepareIsolation") {
      if (progress.isolationReady) throw new Error("已準備隔離設備");
      return { ...spendV2AP(state, 1), midEvents: { ...progress, isolationReady: true } };
    }
    if (progress.externalBackupBooked || state.earlyEvents.externalBackupBooked) throw new Error("已預約外援");
    const { E1, E2, E3, E4 } = state.evidence;
    if (!(E1 && E2 && E3 && E4 && progress.nurseAssistance)) throw new Error("預約外援需要 E1–E4 與 L");
    return { ...spendV2AP(state, policy.bookBackupCost), midEvents: { ...progress, externalBackupBooked: true } };
  }

  const { id, choice } = request;
  if (!Object.hasOwn(V2_MID_EVENTS, id)) throw new Error(`未知事件：${id}`);
  const event: { day: number; patientId?: PatientId; choices: Readonly<Record<string, Choice>> } = V2_MID_EVENTS[id];
  if (!Object.hasOwn(event.choices, choice)) throw new Error(`未知選項：${id}/${choice}`);
  if (state.day !== event.day) throw new Error(`事件 ${id} 僅限第 ${event.day} 天`);
  if (Object.hasOwn(progress.choices, id)) throw new Error(`事件 ${id} 已選擇`);
  if (id === "day10" && state.earlyEvents.needsTrustFollowup) {
    throw new Error("第 10 天主事件前需要先完成補信任事件");
  }
  const alreadyInside = policy.basementAccess === "sameVisit" && (progress.choices.day13 || progress.choices.backupE3);
  if ((id === "day13" || id === "backupE3") && !alreadyInside && !progress.basementKey && state.W >= 3) {
    throw new Error("進入地下室需有鑰匙或 W<3");
  }
  if (choice === "askTestimony" && !state.evidence.E1 && !state.evidence.E2) {
    throw new Error("請葉眠作證需有 E1 或 E2");
  }
  if (id === "backupE3") {
    if (state.evidence.E3) throw new Error("已取得 E3");
    if (progress.choices.day13 === "cutRoots" && policy.cutRootsBlocksE3Backup) {
      throw new Error("切斷支根後本日無法補查 E3");
    }
  }

  const option = event.choices[choice];
  let patientId = event.patientId;
  if (option.target === "one") {
    patientId = "patientId" in request ? request.patientId : undefined;
    if (!patientId || !Object.hasOwn(state.patients, patientId)) throw new Error("安置需指定有效病患");
  }
  const core = option.core;
  if (core && state.cores[core]) throw new Error("核心已完成");
  const meetsTrust = patientId !== undefined && state.patients[patientId].T >= 50;
  const gatedScene = (id === "day8" || id === "day10") && policy.trustGateScope === "wholeEvent";
  if ((gatedScene || core === "K1" || core === "K3") && !meetsTrust) {
    throw new Error(`${id} 需要 T≥50`);
  }
  const earnsCore = core && meetsTrust && (core !== "K2" || state.earlyEvents.practicedIndependence);
  const cost = option.ap === "candidate" ? policy.treatmentInvestigationCost
    : option.ap === "allDay" ? policy.day9AllDayCost : option.ap;
  const result = applyEventEffect(state, cost, {
    M: option.M, W: option.W,
    patient: patientId && option.delta ? { id: patientId, delta: option.delta } : undefined
  }, policy);
  return {
    ...result,
    cores: earnsCore ? { ...result.cores, [core]: true } : result.cores,
    evidence: {
      ...result.evidence,
      E3: result.evidence.E3 || choice === "tracePower" || id === "backupE3",
      E4: result.evidence.E4 || choice === "backupE4"
    },
    midEvents: {
      ...progress,
      choices: { ...progress.choices, [id]: choice },
      nurseAssistance: progress.nurseAssistance || choice === "askTestimony",
      basementKey: progress.basementKey || choice === "guaranteeAnonymity",
      childhoodFlashback: progress.childhoodFlashback || choice === "touchFlower",
      originExplained: progress.originExplained || choice === "askExplanation"
    }
  };
}
