// 伺服器可選用的 V2 候選設定檔。這些都是明確標記的候選組合，供驗收與開發試玩使用，
// 不代表團隊已核定的正式規則。正式規則核定後再新增對應的設定檔。
import type { V2Candidates } from "./V2Game.js";

/**
 * 驗收基準組合，依 V2_RULES_DECISION_CASES 的送審建議：用完 AP 才換日、免費對話不計探訪、
 * 母株方案後判定傷害、疏散需預約外援、專業治療同病患每日一次、第 9 天總計 3 AP。
 * 其餘欄位取一種明確的候選值，不代表團隊已核定。
 */
export const V2_ACCEPTANCE_CANDIDATES: V2Candidates = {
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

export const V2_CANDIDATE_PROFILES = {
  /** 驗收基準組合（候選、未核定）。 */
  acceptance: V2_ACCEPTANCE_CANDIDATES
} as const satisfies Record<string, V2Candidates>;

export type V2CandidateProfileName = keyof typeof V2_CANDIDATE_PROFILES;
