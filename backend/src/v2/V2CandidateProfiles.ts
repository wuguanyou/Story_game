// 伺服器可選用的 V2 候選設定檔。這些都是明確標記的候選組合，供驗收與開發試玩使用，
// 不代表團隊已核定的正式規則。正式規則核定後再新增對應的設定檔。
import type { V2Candidates } from "./V2Game.js";

/**
 * 歷史驗收基準組合，依 V2_RULES_DECISION_CASES 的送審建議：用完 AP 才換日、免費對話不計探訪、
 * 母株方案後判定傷害、疏散需預約外援、專業治療同病患每日一次、第 9 天總計 3 AP。
 * 其餘欄位取一種明確的候選值，不代表團隊已核定。
 */
export const V2_ACCEPTANCE_LEGACY_CANDIDATES: V2Candidates = {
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
    coreMakeupWindow: "days8To14", k2MakeupRequiresPractice: false, cutRootsBlocksE3Backup: true,
    bookBackupCost: 1, day10TrustFollowup: "disabled"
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

/**
 * 開發驗收預設：補信任先採一次性免費對話（無數值獎勵）。
 * 第 8、10 天的關鍵劇情沿用既有整段 T≥50 門檻。
 */
export const V2_ACCEPTANCE_CANDIDATES: V2Candidates = {
  ...V2_ACCEPTANCE_LEGACY_CANDIDATES,
  mid: {
    ...V2_ACCEPTANCE_LEGACY_CANDIDATES.mid,
    trustGateScope: "wholeEvent",
    day10TrustFollowup: "freeDialogue"
  }
};

/**
 * 第 8～14 天候選規則修正組合（待團隊核定，不代表正式決議）：
 * - day10TrustFollowup: "freeDialogue"（第 10～14 天可執行一次 0 AP 無數值獎勵的補信任事件，清除 needsTrustFollowup；主事件與 K3 補做一致檢查此旗標）
 * - 沿用基準的 K2 補做資格（第 9 天直接取得 K2 仍須第 6 天獨立練習）
 * - coreMakeupWindow: "afterMainDay"（K1 第 9～14 天、K2 第 10～14 天、K3 第 11～14 天）
 * - trustGateScope: "wholeEvent"（第 8、10 天信任不足時不提前顯示日記及妹妹相關關鍵台詞）
 * - 維持 day9AllDayCost: 3；第 14 天備份資料暫不新增規則
 */
export const V2_ACCEPTANCE_MID_CANDIDATE: V2Candidates = {
  ...V2_ACCEPTANCE_CANDIDATES,
  mid: {
    ...V2_ACCEPTANCE_CANDIDATES.mid,
    coreMakeupWindow: "afterMainDay"
  }
};

export const V2_CANDIDATE_PROFILES = {
  /** 驗收基準組合（候選、未核定）。 */
  acceptance: V2_ACCEPTANCE_CANDIDATES,
  acceptanceLegacy: V2_ACCEPTANCE_LEGACY_CANDIDATES,
  /** 第 8～14 天候選規則修正組合（待團隊核定，不代表正式決議）。 */
  acceptanceMidCandidate: V2_ACCEPTANCE_MID_CANDIDATE
} as const satisfies Record<string, V2Candidates>;

export type V2CandidateProfileName = keyof typeof V2_CANDIDATE_PROFILES;
