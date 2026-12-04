import type { PatientId } from "../game/GameState.js";
import { recordV2Care, requireV2CareActor, type V2CareContext } from "./V2Care.js";
import { requireV2CrisisResolved } from "./V2Crisis.js";
import { applyV2NumericEffect, getV2DailyAP, requireV2Candidate, requireV2GameActive, type V2GameState } from "./V2GameState.js";
import { lockV2Personality, type V2PersonalityTiePolicy } from "./V2Personality.js";

export interface V2SchedulePolicy {
  readonly advanceWithRemainingAP: "requireEmpty" | "allow";
  readonly freeDialogueCountsAsVisit: boolean;
  readonly day15Night: "skip" | "beforeCrisis" | "afterCrisis";
  readonly personalityTies: V2PersonalityTiePolicy;
  readonly day21Night: "skip" | "beforeReport";
}

export function validateV2SchedulePolicy(policy: V2SchedulePolicy): void {
  if (!policy || !["requireEmpty", "allow"].includes(policy.advanceWithRemainingAP)
    || typeof policy.freeDialogueCountsAsVisit !== "boolean"
    || !["skip", "beforeCrisis", "afterCrisis"].includes(policy.day15Night)
    || !["unresolved", "lastRelatedChoice"].includes(policy.personalityTies)
    || !["skip", "beforeReport"].includes(policy.day21Night)) {
    throw new Error("須明確提供完整的 V2 日程候選設定");
  }
}

function updateVisit(state: V2GameState, patientId: PatientId, countsAsVisit: boolean): V2GameState {
  requireV2GameActive(state);
  if (state.nightSettled) throw new Error("今日已結算，不能新增探訪");
  if (!Object.hasOwn(state.patients, patientId)) throw new Error(`未知的病患：${patientId}`);
  if (!countsAsVisit || state.visitedToday.includes(patientId)) return state;
  return { ...state, visitedToday: [...state.visitedToday, patientId] };
}

export function recordV2Visit(state: V2GameState, patientId: PatientId): V2GameState {
  return updateVisit(state, patientId, true);
}

// 免費對話不消耗 AP。第 16 天後須有完整危機紀錄，容器路線須由葉眠代理，與其他病房照護相同。
export function recordV2FreeDialogue(
  state: V2GameState,
  patientId: PatientId,
  policy: V2SchedulePolicy,
  context: V2CareContext = {}
): V2GameState {
  requireV2GameActive(state);
  validateV2SchedulePolicy(policy);
  requireV2Candidate(state, "schedule", policy);
  if (state.nightSettled) throw new Error("今日已結算，不能新增探訪");
  if (!Object.hasOwn(state.patients, patientId)) throw new Error(`未知的病患：${patientId}`);
  if (state.day > 15) requireV2CrisisResolved(state);
  requireV2CareActor(state, context);
  return recordV2Care(updateVisit(state, patientId, policy.freeDialogueCountsAsVisit), [patientId], context);
}

function requireEmptyAP(state: V2GameState, policy: V2SchedulePolicy): void {
  if (policy.advanceWithRemainingAP === "requireEmpty" && state.ap > 0) {
    throw new Error("尚有 AP，依日程設定須先用完");
  }
}

export function settleV2Night(state: V2GameState, policy: V2SchedulePolicy): V2GameState {
  requireV2GameActive(state);
  validateV2SchedulePolicy(policy);
  requireV2Candidate(state, "schedule", policy);
  if (state.nightSettled) throw new Error("今日夜間已結算");
  if (state.day > 15) requireV2CrisisResolved(state);
  if (state.day === 15) {
    if (state.crisis && state.crisis.nightTiming !== policy.day15Night) {
      throw new Error("不得更改進入危機時的夜間設定");
    }
    if (policy.day15Night === "skip") throw new Error("日程設定略過第 15 天夜間結算");
    if (policy.day15Night === "afterCrisis") {
      if (!state.day15CrisisCompleted || state.crisisStage !== "complete") throw new Error("目前不是所選的第 15 天夜間結算時機");
      requireV2CrisisResolved(state);
    } else if (state.crisisStage !== "inactive" || state.day15CrisisCompleted) {
      throw new Error("目前不是所選的第 15 天夜間結算時機");
    }
  } else if (state.day === 21) {
    if (policy.day21Night === "skip") throw new Error("日程設定略過第 21 天夜間結算");
    // Settling locks the day's actions, so a report that requires empty AP must be reachable first.
    if (state.candidates?.report.requireEmptyAP && state.ap > 0) {
      throw new Error("第 21 天尚有 AP，須用完才能夜間結算");
    }
  } else {
    requireEmptyAP(state, policy);
  }

  const resonance = state.M >= 60 ? 5 : 0;
  const { promiseMode, day2RespectfulChoice } = state.earlyEvents;
  const resolvePromise = state.day === 4 && promiseMode !== undefined;
  const missedPromise = resolvePromise && !state.visitedToday.includes("B");
  const irreversibleInjuries = { ...state.irreversibleInjuries };
  let updated = state;
  for (const id of ["A", "B", "C"] as const) {
    const replaceNeglect = id === "B" && missedPromise && promiseMode === "replaceNeglect";
    const delta = state.visitedToday.includes(id) || replaceNeglect
      ? { R: resonance }
      : { H: -4, T: -3, R: 8 + resonance };
    updated = applyV2NumericEffect(updated, { patient: { id, delta } });
    // Day 15 has its own injury checkpoint in the crisis flow.
    if (state.day !== 15 && updated.patients[id].R === 100) {
      irreversibleInjuries[id] = true;
    }
  }
  if (missedPromise) {
    updated = applyV2NumericEffect(updated, { patient: { id: "B", delta: { T: -10, D: 10 } } });
  }
  return {
    ...updated,
    irreversibleInjuries,
    nightSettled: true,
    earlyEvents: {
      ...updated.earlyEvents,
      ...(resolvePromise ? { promiseOutcome: missedPromise ? "missed" : "kept" } : {}),
      ...(state.day === 2 && day2RespectfulChoice !== undefined
        ? { day2NightOutcome: day2RespectfulChoice ? "askedForHelp" : "nurseIntervened" } : {})
    }
  };
}

// 危機狀態由後端進度提供。此模組沒有將危機標為完成的動作。
export function advanceV2Day(state: V2GameState, policy: V2SchedulePolicy): V2GameState {
  requireV2GameActive(state);
  validateV2SchedulePolicy(policy);
  requireV2Candidate(state, "schedule", policy);
  if (state.day >= 21) throw new Error("第 21 天是最後一天");
  if (state.day >= 15) requireV2CrisisResolved(state);
  requireEmptyAP(state, policy);

  if (state.day === 15 && state.crisis && state.crisis.nightTiming !== policy.day15Night) {
    throw new Error("不得更改進入危機時的夜間設定");
  }
  if (state.day === 15 && policy.day15Night === "beforeCrisis" && !state.nightSettled) {
    throw new Error("所選日程要求在危機前完成夜間結算");
  }
  const skipNight = state.day === 15 && policy.day15Night === "skip";
  const settled = state.nightSettled || skipNight ? state : settleV2Night(state, policy);
  const day = state.day + 1;
  const next = { ...settled, day, ap: getV2DailyAP(day), visitedToday: [], nightSettled: false };
  return day === 15 ? lockV2Personality(next, policy.personalityTies) : next;
}
