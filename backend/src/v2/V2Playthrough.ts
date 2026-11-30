// V2 整合驗收用的可重播遊玩路線執行器。只呼叫既有公開模組函式，不直接改寫狀態欄位。
// 本檔僅供驗收測試使用，尚未接入正式 API、前端或存檔。
import type { PatientId } from "../game/GameState.js";
import { executeV2Action } from "./V2ActionEngine.js";
import { V2_ACTIONS } from "./V2Actions.js";
import { beginV2Crisis, finishV2Rescues, rescueV2Patient, resolveV2MotherPlant, type V2CrisisPolicy, type V2MotherPlantPlan, type V2RescueRequest } from "./V2Crisis.js";
import { executeV2EarlyEvent, type V2EarlyEventPolicy, type V2EarlyEventRequest } from "./V2EarlyEvents.js";
import { executeV2FinalDayAction, submitV2FinalReport, type V2FinalDayPolicy, type V2FinalReport, type V2ReportPolicy } from "./V2FinalReport.js";
import { createInitialV2GameState, type V2GameState } from "./V2GameState.js";
import { executeV2MidEvent, type V2MidEventPolicy, type V2MidEventRequest } from "./V2MidEvents.js";
import { recordV2PersonalityChoice } from "./V2Personality.js";
import { useV2PersonalitySkill } from "./V2PersonalitySkills.js";
import { executeV2PostCrisisEvent, type V2PostCrisisPolicy, type V2PostCrisisRequest } from "./V2PostCrisisEvents.js";
import { advanceV2Day, recordV2FreeDialogue, settleV2Night, type V2SchedulePolicy } from "./V2Schedule.js";

/** 同一局固定的一組候選設定。執行器在整局中只使用這一組，不由個別步驟切換。 */
export interface V2Candidates {
  readonly schedule: V2SchedulePolicy;
  readonly early: V2EarlyEventPolicy;
  readonly mid: V2MidEventPolicy;
  readonly crisis: V2CrisisPolicy;
  readonly post: V2PostCrisisPolicy;
  readonly finalDay: V2FinalDayPolicy;
  readonly report: V2ReportPolicy;
}

/**
 * 驗收基準組合，依 V2_RULES_DECISION_CASES 的送審建議：用完 AP 才換日、免費對話不計探訪、
 * 母株方案後判定傷害、疏散需預約外援、專業治療同病患每日一次、第 9 天總計 3 AP。
 * 其餘欄位取一種明確的候選值，不代表團隊已核定。
 */
export const baselineCandidates: V2Candidates = {
  schedule: {
    advanceWithRemainingAP: "requireEmpty", freeDialogueCountsAsVisit: false,
    day15Night: "afterCrisis", personalityTies: "lastRelatedChoice", day21Night: "beforeReport"
  },
  early: {
    treatmentInvestigationCost: 1, patientEventCountsAsVisit: true, sendCopyGrantsE1: false,
    earlyArchiveRestriction: "recordOnly", showTapeRequiresE1: true,
    day2RespectfulChoices: ["accompany", "coPlan"], day5TrustTiming: "beforeChoice",
    missedPromise: "stackWithNeglect"
  },
  mid: {
    trustGateScope: "coreChoice", basementAccess: "recheck", treatmentInvestigationCost: 1,
    patientEventCountsAsVisit: true, day9AllDayCost: 3, coreMakeupLimit: "perCoreOnce",
    coreMakeupWindow: "days8To14", k2MakeupRequiresPractice: true, cutRootsBlocksE3Backup: true,
    bookBackupCost: 1
  },
  crisis: {
    injuryTiming: "afterMother", evacuationRequiresBackup: true, entryClamping: "combined",
    skillWindow: "anyRescue", motherLoadBounds: null
  },
  post: {
    professionalTreatmentDailyLimit: 1, transferAfterEvacuation: "allow",
    treatmentInvestigationCost: 1, patientEventCountsAsVisit: true,
    day16TreatmentTarget: "anyPatient", day18WarningReduction: null
  },
  finalDay: { organizeEvidenceCost: 1, farewellCost: 1, farewellCountsAsVisit: true },
  report: {
    requireEmptyAP: true, goodEndingMaxD: null, goodEndingMaxM: null,
    epilogueOverlap: "priority", uncontrolledCrisis: "residualRisk"
  }
};

type ActionId = keyof typeof V2_ACTIONS;
type FinalDayAction = Parameters<typeof executeV2FinalDayAction>[1];
type Actor = "protagonist" | "nurse";

/** 驗收用的暫定人格映射：正式「選項 → 軸向」表尚未交付，只用來驗證計分、鎖定與技能流程。 */
export interface V2PersonaMapping {
  readonly choiceId: string;
  readonly weight: "ordinary" | "major";
  readonly scores: Readonly<Partial<Record<"E" | "I" | "S" | "N" | "T" | "F" | "J" | "P", number>>>;
}

export type V2Step = (
  | { readonly do: "act"; readonly id: Exclude<ActionId, "forcedPruning">; readonly p: PatientId }
  | { readonly do: "act"; readonly id: "forcedPruning"; readonly p: PatientId; readonly violation: boolean }
  | { readonly do: "early"; readonly req: V2EarlyEventRequest; readonly escorted?: boolean }
  | { readonly do: "mid"; readonly req: V2MidEventRequest }
  | { readonly do: "post"; readonly req: V2PostCrisisRequest }
  | { readonly do: "final"; readonly action: FinalDayAction }
  | { readonly do: "dialogue"; readonly p: PatientId }
  | { readonly do: "rescue"; readonly req: V2RescueRequest }
  | { readonly do: "skill"; readonly target?: PatientId }
  | { readonly do: "mother"; readonly plan: V2MotherPlantPlan }
) & { readonly persona?: V2PersonaMapping; readonly actor?: Actor };

export interface V2Route {
  readonly name: string;
  /** 第 1～21 天的步驟。第 15 天只放救援、技能與母株方案，入場與結束救援由執行器依序呼叫。 */
  readonly days: Readonly<Record<number, readonly V2Step[]>>;
}

export interface V2DayLog {
  readonly day: number;
  readonly apSpent: number;
  readonly steps: readonly string[];
  /** 當日開始（第 15 天為入場後）與夜間結算、換日前的狀態快照。 */
  readonly start: V2GameState;
  readonly end: V2GameState;
}

export interface V2PlaythroughResult {
  readonly state: V2GameState;
  readonly report: V2FinalReport;
  readonly log: readonly V2DayLog[];
  readonly totalAP: number;
}

function describe(step: V2Step): string {
  switch (step.do) {
    case "act": return `${step.id}:${step.p}`;
    case "early": case "mid": case "post": return JSON.stringify(step.req);
    case "final": return JSON.stringify(step.action);
    case "dialogue": return `dialogue:${step.p}`;
    case "rescue": return `rescue:${step.req.patientId}/${step.req.choice}`;
    case "skill": return `skill:${step.target ?? "all"}`;
    case "mother": return `mother:${step.plan}`;
  }
}

/** 執行單一步驟。人格計分與選項效果在同一次呼叫中完成，任一失敗都不回傳新狀態。 */
export function runV2Step(state: V2GameState, step: V2Step, candidates: V2Candidates): V2GameState {
  const actor = step.actor ? { actor: step.actor } : {};
  let next: V2GameState;
  switch (step.do) {
    case "act":
      next = executeV2Action(state,
        step.id === "forcedPruning" ? { id: step.id, patientId: step.p, isViolation: step.violation } : { id: step.id, patientId: step.p },
        { ...actor, policy: candidates.post });
      break;
    case "early":
      next = executeV2EarlyEvent(state, step.req, candidates.early, { escortedByNurse: step.escorted });
      break;
    case "mid":
      next = executeV2MidEvent(state, step.req, candidates.mid);
      break;
    case "post":
      next = executeV2PostCrisisEvent(state, step.req, candidates.post, actor);
      break;
    case "final":
      next = executeV2FinalDayAction(state, step.action, candidates.finalDay, actor);
      break;
    case "dialogue":
      next = recordV2FreeDialogue(state, step.p, candidates.schedule);
      break;
    case "rescue":
      next = rescueV2Patient(state, step.req);
      break;
    case "skill":
      next = useV2PersonalitySkill(state, step.target);
      break;
    case "mother":
      next = resolveV2MotherPlant(finishV2Rescues(state), step.plan);
      break;
  }
  return step.persona ? recordV2PersonalityChoice(next, step.persona) : next;
}

/** 從 createInitialV2GameState 起，依路線完成序章至第 21 天並提交報告。 */
export function playV2Route(route: V2Route, candidates: V2Candidates = baselineCandidates): V2PlaythroughResult {
  let state = createInitialV2GameState();
  const log: V2DayLog[] = [];
  let totalAP = 0;
  for (let day = 1; day <= 21; day++) {
    if (state.day !== day) throw new Error(`路線 ${route.name} 預期第 ${day} 天，實際為第 ${state.day} 天`);
    if (day === 15) {
      if (candidates.schedule.day15Night === "beforeCrisis") state = settleV2Night(state, candidates.schedule);
      state = beginV2Crisis(state, candidates.crisis, candidates.schedule);
    }
    const startState = state;
    const startAP = state.ap;
    const steps: string[] = [];
    for (const step of route.days[day] ?? []) {
      try {
        state = runV2Step(state, step, candidates);
      } catch (error) {
        throw new Error(`路線 ${route.name} 第 ${day} 天 ${describe(step)} 失敗：${(error as Error).message}`, { cause: error });
      }
      steps.push(describe(step));
    }
    const apSpent = startAP - state.ap;
    totalAP += apSpent;
    log.push({ day, apSpent, steps, start: startState, end: state });
    if (day < 21) state = advanceV2Day(state, candidates.schedule);
  }
  state = submitV2FinalReport(state, candidates.schedule, candidates.report);
  if (!state.finalReport) throw new Error(`路線 ${route.name} 沒有產生報告`);
  return { state, report: state.finalReport, log, totalAP };
}
