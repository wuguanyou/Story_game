/**
 * 《植心溫室》2.0 獨立數值平衡與結局可達性模擬器（研究用途）
 *
 * 依據 docs/V2_SPEC.md 與 docs/V2_MIGRATION.md（基準 main @ 2555f43）建構。
 * 不依賴亦不修改正式遊戲引擎（backend/src/game/*）或 API。
 * 所有尚未經團隊定案的規則均以 V2Assumptions 明確參數化，以便進行多假設比較。
 */

export type PatientId = "A" | "B" | "C";

export interface PatientStats {
  H: number; // 治癒 0..100
  T: number; // 信任 0..100
  R: number; // 暴走 0..100
  D: number; // 依賴 0..100
}

export type UniversalActionId =
  | "rational_analysis"   // 理性分析: H+10, T-2, R-5
  | "gentle_company"      // 溫柔陪伴: H+2, T+10, R-5
  | "forced_pruning"      // 強制修剪: H+18, T-12, R+8 (違規 W+1)
  | "co_plan"             // 共同制定療程: H+7, T+7, R-8
  | "listen_memory"       // 聆聽回憶: H+3, T+12, R-6
  | "pro_treatment"       // 專業治療: H+15, T+3, R-10 (需病歷 & T>=25)
  | "over_promise"        // 過度承諾: H+0, T+15, R+5, D+20
  | "transfer_therapy"    // 轉移療法: H+22, T-5, R-15, M+15 (需第 4 天設備路線)
  | "independent_practice"; // 獨立練習: H+5, T+5, R-6, D-15

export type MbtiSkillId =
  | "INTJ" | "INTP" | "ENTJ" | "ENTP"
  | "INFJ" | "INFP" | "ENFJ" | "ENFP"
  | "ISTJ" | "ISFJ" | "ESTJ" | "ESFJ"
  | "ISTP" | "ISFP" | "ESTP" | "ESFP";

export type PrologueChoice = "keep_tape" | "keep_tape_exposed" | "send_copy" | "photo_only";

export type MotherPlantPlan = "support" | "shutdown" | "vessel" | "evacuate";

export type CrisisRescueA = "core_k1" | "force_open" | "wait";
export type CrisisRescueB = "core_k2" | "cut_vine" | "accept_cling";
export type CrisisRescueC = "core_k3" | "sedate" | "accompany";

export type EndingId =
  | "06_dawn_gate"        // 破曉之門
  | "05_white_garden"     // 白色花園
  | "04_withered_all"     // 枯萎殆盡
  | "03_entangled"        // 互相纏繞
  | "01_symbiotic_flower" // 共生之花
  | "02_sterile_greenhouse" // 無菌溫室
  | "fallback_ordinary";  // 後備：普通康復／留院觀察

export type PersonalEpilogueTag =
  | "autonomous_recovery"
  | "estranged_recovery"
  | "dependent_care"
  | "long_term_care"
  | "ongoing_treatment";

/**
 * 針對 V2_MIGRATION.md 未定案規則之顯式假設參數。
 * 預設值（STRICT_BASELINE_ASSUMPTIONS）採較嚴格保守口徑。
 */
export interface V2Assumptions {
  /** 治療／調查類每日固定事件選項是否消耗 1 AP（企 p.7）；false 表示事件選項免費 */
  treatmentInvestigationEventCostsAp: boolean;
  /** 每日專屬事件作用於特定病患時，是否視同當日已探訪該病患 */
  patientEventCountsAsVisit: boolean;
  /** 純免費對話（0 AP）是否視同當日已探訪該病患（用於檢驗免費對話漏洞） */
  freeDialogueCountsAsVisit: boolean;
  /** 第 21 天提交報告前是否額外經歷一次夜間結算（企 p.19 寫提交報告鎖定數值，預設 false） */
  settleNightOnDay21: boolean;
  /** 第 15 天滿月不可逆傷害檢查時點：after_mother（母株方案後）或 before_mother（救援後、母株方案前） */
  crisisInjuryCheckTiming: "after_mother" | "before_mother";
  /** 第 4 天設備路線與專業治療病歷是否互斥（企 p.10 預設 true） */
  day4EquipmentAndRecordsExclusive: boolean;
  /** 是否允許第 1 天開始不設上限重複執行通用行動（包含專業治療、過度承諾、轉移療法） */
  allowUnlimitedRepeatActions: boolean;
  /** 每人每日最多可執行幾次同類通用治療（僅於 allowUnlimitedRepeatActions=false 時生效） */
  maxSameActionPerPatientPerDay: number;
  /** 強制修剪是否預設視為違規（W+1） */
  forcedPruningTriggersWarning: boolean;
  /** M 上下限 */
  motherLoadMax: number;
}

export const STRICT_BASELINE_ASSUMPTIONS: V2Assumptions = {
  treatmentInvestigationEventCostsAp: true,
  patientEventCountsAsVisit: true,
  freeDialogueCountsAsVisit: false,
  settleNightOnDay21: false,
  crisisInjuryCheckTiming: "after_mother",
  day4EquipmentAndRecordsExclusive: true,
  allowUnlimitedRepeatActions: true,
  maxSameActionPerPatientPerDay: 5,
  forcedPruningTriggersWarning: true,
  motherLoadMax: 100
};

export interface V2State {
  day: number;
  apRemaining: number;
  totalApSpent: number;
  patients: Record<PatientId, PatientStats>;
  M: number;
  W: number;
  evidence: { E1: boolean; E2: boolean; E3: boolean; E4: boolean; E5: boolean };
  cores: { K1: boolean; K2: boolean; K3: boolean };
  L: boolean;
  hasKey: boolean;
  hasRecords: boolean;
  hasTransfer: boolean;
  hasIsolation: boolean;
  hasBackup: boolean;
  irreversible: Record<PatientId, boolean>;
  flags: {
    evacuate: boolean;
    publish: boolean;
    vessel: boolean;
    support: boolean;
    stay: boolean;
    day3PromisedB: boolean;
    day6PracticedB: boolean;
    crisisControlled: boolean;
  };
  transferUseCount: number;
  overPromiseUseCount: number;
  proTreatmentUseCount: number;
  visitedToday: Set<PatientId>;
  actionCountToday: Map<string, number>;
  log: string[];
}

export type DayAction =
  | { kind: "universal"; patient: PatientId; action: UniversalActionId }
  | { kind: "free_dialogue"; patient: PatientId; label?: string }
  | { kind: "event_day01"; choice: "accept_rules" | "press_west_wing" | "ask_yemian" }
  | { kind: "event_day02"; choice: "inspect" | "company" | "co_plan" }
  | { kind: "event_day03"; choice: "always_stay" | "promise" | "cut_vine" }
  | { kind: "event_day04"; choice: "accept_device" | "reject_device" | "negotiate_records" }
  | { kind: "event_day05"; choice: "calm" | "ask_photo" | "return_photo" }
  | { kind: "event_day06"; choice: "read_together" | "express" | "independent_practice" }
  | { kind: "event_day07"; choice: "return_record" | "note_code_e2" | "show_tape" }
  | { kind: "backup_e1_day07" }
  | { kind: "event_day08"; choice: "public_k1" | "keep_secret" | "forget" }
  | { kind: "event_day09"; choice: "stay_all_day" | "alone_k2" | "ask_yemian" }
  | { kind: "event_day10"; choice: "listen_k3" | "analyze" | "assure_no_blame" }
  | { kind: "makeup_core"; patient: PatientId }
  | { kind: "event_day11"; choice: "settle_patient"; patient: PatientId }
  | { kind: "event_day11"; choice: "trace_power_e3" | "touch_white_flower" }
  | { kind: "event_day12"; choice: "anonymous_key" | "ask_testify_l" | "hand_to_bai" }
  | { kind: "event_day13"; choice: "backup_e4" | "ask_explain" | "cut_root" }
  | { kind: "backup_e3_day13" }
  | { kind: "prep_isolation_day14" }
  | { kind: "book_backup_day14" }
  | { kind: "event_day16"; choice: "treat_injured"; patient: PatientId }
  | { kind: "event_day16"; choice: "repair_device" | "contact_care" }
  | { kind: "event_day17"; choice: "group_activity" }
  | { kind: "event_day17"; choice: "pro_treatment"; patient: PatientId }
  | { kind: "event_day17"; choice: "switch_caregiver"; patient: PatientId }
  | { kind: "event_day18"; choice: "publish_audio_e5" | "private_stop_w" | "trade_for_resources" }
  | { kind: "makeup_l_day18" }
  | { kind: "event_day19"; choice: "plan_future" | "always_stay" | "referral"; patient: PatientId }
  | { kind: "event_day20"; choice: "farewell"; patient: PatientId }
  | { kind: "event_day20"; choice: "apply_stay" | "external_publish" };

export interface CrisisPlan {
  rescueA: CrisisRescueA;
  rescueB: CrisisRescueB;
  rescueC: CrisisRescueC;
  skill?: { id: MbtiSkillId; target?: PatientId };
  motherPlan: MotherPlantPlan;
}

export interface SimulationPlan {
  name: string;
  prologue: PrologueChoice;
  /** 每天（1..14, 16..21）要執行的動作序列；未用完的 AP 可留空（測試剩餘預算）或由計畫填滿 */
  days: Partial<Record<number, DayAction[]>>;
  crisis: CrisisPlan;
}

export interface SimulationResult {
  name: string;
  assumptions: V2Assumptions;
  finalState: V2State;
  ending: EndingId;
  personalEpilogues: Record<PatientId, PersonalEpilogueTag[]>;
  apSpentByDay: Record<number, number>;
  apUnusedTotal: number;
  nightNeglectCount: number;
  crisisSnapshot: {
    afterEntry: Record<PatientId, number>;
    afterRescuesAndSkill: Record<PatientId, number>;
    afterMotherPlan: Record<PatientId, number>;
    M: number;
    irreversibleTriggered: PatientId[];
  };
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const clampStat = (value: number) => clamp(value, 0, 100);

function adjustPatient(
  state: V2State,
  id: PatientId,
  delta: Partial<PatientStats>
): void {
  const p = state.patients[id];
  if (delta.H) p.H = clampStat(p.H + delta.H);
  if (delta.T) p.T = clampStat(p.T + delta.T);
  if (delta.R) p.R = clampStat(p.R + delta.R);
  if (delta.D) p.D = clampStat(p.D + delta.D);
}

function adjustM(state: V2State, delta: number, assumptions: V2Assumptions): void {
  state.M = clamp(state.M + delta, 0, assumptions.motherLoadMax);
}

function adjustW(state: V2State, delta: number): void {
  state.W = clamp(state.W + delta, 0, 5);
}

function spendAp(state: V2State, cost: number, label: string): void {
  if (cost <= 0) return;
  if (state.apRemaining < cost) {
    throw new Error(`Day ${state.day}: AP 不足（需要 ${cost}，剩餘 ${state.apRemaining}）於動作 ${label}`);
  }
  state.apRemaining -= cost;
  state.totalApSpent += cost;
}

export function createInitialV2State(prologue: PrologueChoice): V2State {
  const state: V2State = {
    day: 1,
    apRemaining: 5,
    totalApSpent: 0,
    patients: {
      A: { H: 20, T: 10, R: 25, D: 0 },
      B: { H: 15, T: 30, R: 30, D: 0 },
      C: { H: 10, T: 5, R: 40, D: 0 }
    },
    M: 20,
    W: 0,
    evidence: { E1: false, E2: false, E3: false, E4: false, E5: false },
    cores: { K1: false, K2: false, K3: false },
    L: false,
    hasKey: false,
    hasRecords: false,
    hasTransfer: false,
    hasIsolation: false,
    hasBackup: false,
    irreversible: { A: false, B: false, C: false },
    flags: {
      evacuate: false,
      publish: false,
      vessel: false,
      support: false,
      stay: false,
      day3PromisedB: false,
      day6PracticedB: false,
      crisisControlled: true
    },
    transferUseCount: 0,
    overPromiseUseCount: 0,
    proTreatmentUseCount: 0,
    visitedToday: new Set(),
    actionCountToday: new Map(),
    log: []
  };

  if (prologue === "keep_tape") {
    state.evidence.E1 = true;
  } else if (prologue === "keep_tape_exposed") {
    state.evidence.E1 = true;
    adjustW(state, 1);
  } else if (prologue === "send_copy") {
    state.hasBackup = true;
    state.evidence.E1 = true;
  }
  // photo_only: E1=false, W=0, 第 7 天可花 1 AP 補備份
  return state;
}

function applyUniversalAction(
  state: V2State,
  patient: PatientId,
  action: UniversalActionId,
  assumptions: V2Assumptions
): void {
  spendAp(state, 1, `universal:${patient}:${action}`);
  const countKey = `${patient}:${action}`;
  const used = state.actionCountToday.get(countKey) ?? 0;
  if (!assumptions.allowUnlimitedRepeatActions && used >= assumptions.maxSameActionPerPatientPerDay) {
    throw new Error(`Day ${state.day}: ${patient} 當日重複執行 ${action} 超過上限 ${assumptions.maxSameActionPerPatientPerDay}`);
  }
  state.actionCountToday.set(countKey, used + 1);
  state.visitedToday.add(patient);

  switch (action) {
    case "rational_analysis":
      adjustPatient(state, patient, { H: 10, T: -2, R: -5 });
      break;
    case "gentle_company":
      adjustPatient(state, patient, { H: 2, T: 10, R: -5 });
      break;
    case "forced_pruning":
      adjustPatient(state, patient, { H: 18, T: -12, R: 8 });
      if (assumptions.forcedPruningTriggersWarning) adjustW(state, 1);
      break;
    case "co_plan":
      adjustPatient(state, patient, { H: 7, T: 7, R: -8 });
      break;
    case "listen_memory":
      adjustPatient(state, patient, { H: 3, T: 12, R: -6 });
      break;
    case "pro_treatment":
      if (!state.hasRecords) throw new Error(`Day ${state.day}: 專業治療需先取得病歷`);
      if (state.patients[patient].T < 25) {
        throw new Error(`Day ${state.day}: ${patient} 專業治療需 T>=25（目前 ${state.patients[patient].T}）`);
      }
      adjustPatient(state, patient, { H: 15, T: 3, R: -10 });
      state.proTreatmentUseCount++;
      break;
    case "over_promise":
      adjustPatient(state, patient, { H: 0, T: 15, R: 5, D: 20 });
      state.overPromiseUseCount++;
      break;
    case "transfer_therapy":
      if (!state.hasTransfer) throw new Error(`Day ${state.day}: 轉移療法需第 4 天設備路線解鎖`);
      adjustPatient(state, patient, { H: 22, T: -5, R: -15 });
      adjustM(state, 15, assumptions);
      state.transferUseCount++;
      break;
    case "independent_practice":
      adjustPatient(state, patient, { H: 5, T: 5, R: -6, D: -15 });
      break;
  }
}

function applyDayAction(state: V2State, action: DayAction, assumptions: V2Assumptions): void {
  const eventCost = assumptions.treatmentInvestigationEventCostsAp ? 1 : 0;
  const markEventVisit = (p: PatientId) => {
    if (assumptions.patientEventCountsAsVisit) state.visitedToday.add(p);
  };

  switch (action.kind) {
    case "universal":
      applyUniversalAction(state, action.patient, action.action, assumptions);
      return;
    case "free_dialogue":
      if (assumptions.freeDialogueCountsAsVisit) state.visitedToday.add(action.patient);
      return;
    case "event_day01":
      if (state.day !== 1) throw new Error("event_day01 僅限第 1 天");
      if (action.choice === "accept_rules") adjustW(state, -1);
      else if (action.choice === "press_west_wing") adjustW(state, 1);
      return;
    case "event_day02":
      if (state.day !== 2) throw new Error("event_day02 僅限第 2 天");
      spendAp(state, eventCost, "event_day02");
      markEventVisit("A");
      if (action.choice === "inspect") adjustPatient(state, "A", { H: 10, T: -5, R: -5 });
      else if (action.choice === "company") adjustPatient(state, "A", { H: 2, T: 10, R: -5 });
      else adjustPatient(state, "A", { H: 7, T: 7, R: -8 });
      return;
    case "event_day03":
      if (state.day !== 3) throw new Error("event_day03 僅限第 3 天");
      spendAp(state, eventCost, "event_day03");
      markEventVisit("B");
      if (action.choice === "always_stay") adjustPatient(state, "B", { T: 15, R: 5, D: 20 });
      else if (action.choice === "promise") {
        adjustPatient(state, "B", { H: 7, T: 8, R: -8 });
        state.flags.day3PromisedB = true;
      } else adjustPatient(state, "B", { H: 15, T: -12, R: 8 });
      return;
    case "event_day04":
      if (state.day !== 4) throw new Error("event_day04 僅限第 4 天");
      if (action.choice === "accept_device") {
        state.hasTransfer = true;
        if (!assumptions.day4EquipmentAndRecordsExclusive) state.hasRecords = true;
      } else if (action.choice === "reject_device") {
        adjustW(state, 1);
      } else {
        spendAp(state, 1, "event_day04:negotiate_records");
        state.hasRecords = true;
      }
      return;
    case "event_day05":
      if (state.day !== 5) throw new Error("event_day05 僅限第 5 天");
      spendAp(state, eventCost, "event_day05");
      markEventVisit("C");
      if (action.choice === "calm") adjustPatient(state, "C", { H: 8, T: -5, R: -5 });
      else if (action.choice === "ask_photo") adjustPatient(state, "C", { T: 10, R: -5 });
      else adjustPatient(state, "C", { T: 8, R: -10 });
      return;
    case "event_day06":
      if (state.day !== 6) throw new Error("event_day06 僅限第 6 天");
      spendAp(state, eventCost, "event_day06");
      markEventVisit("B");
      if (action.choice === "read_together") adjustPatient(state, "B", { T: 12, R: -6 });
      else if (action.choice === "express") adjustPatient(state, "B", { H: 5, T: 7, D: -10 });
      else {
        adjustPatient(state, "B", { H: 5, T: 5, R: -6, D: -15 });
        state.flags.day6PracticedB = true;
      }
      return;
    case "event_day07":
      if (state.day !== 7) throw new Error("event_day07 僅限第 7 天");
      spendAp(state, eventCost, "event_day07");
      if (action.choice === "return_record") adjustW(state, -1);
      else if (action.choice === "note_code_e2") {
        state.evidence.E2 = true;
        adjustW(state, 1);
      } else {
        adjustW(state, 2);
      }
      return;
    case "backup_e1_day07":
      if (state.day !== 7) throw new Error("backup_e1_day07 僅限第 7 天");
      spendAp(state, 1, "backup_e1_day07");
      state.evidence.E1 = true;
      return;
    case "event_day08":
      if (state.day !== 8) throw new Error("event_day08 僅限第 8 天");
      spendAp(state, eventCost, "event_day08");
      markEventVisit("A");
      if (action.choice === "public_k1") {
        if (state.patients.A.T < 50) throw new Error(`Day 8: K1 需沈霧 T>=50（目前 ${state.patients.A.T}）`);
        adjustPatient(state, "A", { H: 8, T: 15, R: -8 });
        state.cores.K1 = true;
      } else if (action.choice === "keep_secret") {
        adjustPatient(state, "A", { T: 15, D: 15 });
      } else {
        adjustPatient(state, "A", { H: 5, T: -10 });
      }
      return;
    case "event_day09":
      if (state.day !== 9) throw new Error("event_day09 僅限第 9 天");
      if (action.choice === "stay_all_day") {
        spendAp(state, eventCost + 2, "event_day09:stay_all_day");
        markEventVisit("B");
        adjustPatient(state, "B", { T: 18, D: 25 });
      } else if (action.choice === "alone_k2") {
        spendAp(state, eventCost, "event_day09:alone_k2");
        markEventVisit("B");
        adjustPatient(state, "B", { H: 8, T: 8, R: -8, D: -20 });
        if (state.patients.B.T - 8 >= 50 && state.flags.day6PracticedB) {
          state.cores.K2 = true;
        }
      } else {
        spendAp(state, eventCost, "event_day09:ask_yemian");
        markEventVisit("B");
        adjustPatient(state, "B", { T: -3, D: -10, R: -5 });
      }
      return;
    case "event_day10":
      if (state.day !== 10) throw new Error("event_day10 僅限第 10 天");
      spendAp(state, eventCost, "event_day10");
      markEventVisit("C");
      if (action.choice === "listen_k3") {
        if (state.patients.C.T < 50) throw new Error(`Day 10: K3 需赤野 T>=50（目前 ${state.patients.C.T}）`);
        adjustPatient(state, "C", { H: 8, T: 12, R: -10 });
        state.cores.K3 = true;
      } else if (action.choice === "analyze") {
        adjustPatient(state, "C", { H: 12, T: -3, R: -5 });
      } else {
        adjustPatient(state, "C", { T: 5, R: 5 });
      }
      return;
    case "makeup_core":
      if (state.day < 8 || state.day > 14) throw new Error("補做核心僅限第 8～14 天");
      spendAp(state, 1, `makeup_core:${action.patient}`);
      markEventVisit(action.patient);
      if (state.patients[action.patient].T < 50) {
        throw new Error(`Day ${state.day}: 補做 ${action.patient} 核心需 T>=50`);
      }
      if (action.patient === "A") {
        adjustPatient(state, "A", { H: 8, T: 15, R: -8 });
        state.cores.K1 = true;
      } else if (action.patient === "B") {
        adjustPatient(state, "B", { H: 8, T: 8, R: -8, D: -20 });
        state.cores.K2 = true;
      } else {
        adjustPatient(state, "C", { H: 8, T: 12, R: -10 });
        state.cores.K3 = true;
      }
      return;
    case "event_day11":
      if (state.day !== 11) throw new Error("event_day11 僅限第 11 天");
      spendAp(state, eventCost, `event_day11:${action.choice}`);
      if (action.choice === "settle_patient") {
        markEventVisit(action.patient);
        adjustPatient(state, action.patient, { R: -15 });
      } else if (action.choice === "trace_power_e3") {
        state.evidence.E3 = true;
      } else {
        adjustM(state, 10, assumptions);
      }
      return;
    case "event_day12":
      if (state.day !== 12) throw new Error("event_day12 僅限第 12 天");
      if (action.choice === "anonymous_key") {
        state.hasKey = true;
      } else if (action.choice === "ask_testify_l") {
        if (!state.evidence.E1 && !state.evidence.E2) {
          throw new Error("Day 12: 要求葉眠作證需先取得 E1 或 E2");
        }
        state.L = true;
      } else {
        adjustW(state, -2);
      }
      return;
    case "event_day13":
      if (state.day !== 13) throw new Error("event_day13 僅限第 13 天");
      if (!state.hasKey && state.W >= 3) {
        throw new Error(`Day 13: 進入地下室需鑰匙或 W<3（目前 W=${state.W}, hasKey=${state.hasKey}）`);
      }
      spendAp(state, eventCost, `event_day13:${action.choice}`);
      if (action.choice === "backup_e4") {
        state.evidence.E4 = true;
        adjustW(state, 1);
      } else if (action.choice === "ask_explain") {
        adjustW(state, -1);
      } else {
        adjustM(state, -15, assumptions);
      }
      return;
    case "backup_e3_day13":
      if (state.day !== 13) throw new Error("backup_e3_day13 僅限第 13 天");
      spendAp(state, 1, "backup_e3_day13");
      state.evidence.E3 = true;
      return;
    case "prep_isolation_day14":
      if (state.day !== 14) throw new Error("prep_isolation_day14 僅限第 14 天");
      spendAp(state, 1, "prep_isolation_day14");
      state.hasIsolation = true;
      return;
    case "book_backup_day14":
      if (state.day !== 14) throw new Error("book_backup_day14 僅限第 14 天");
      if (!(state.evidence.E1 && state.evidence.E2 && state.evidence.E3 && state.evidence.E4 && state.L)) {
        throw new Error("Day 14: 預約外援需 E1–E4 + L");
      }
      state.hasBackup = true;
      return;
    case "event_day16":
      if (state.day !== 16) throw new Error("event_day16 僅限第 16 天");
      spendAp(state, eventCost, `event_day16:${action.choice}`);
      if (action.choice === "treat_injured") {
        markEventVisit(action.patient);
        adjustPatient(state, action.patient, { R: -15, H: 8 });
      } else if (action.choice === "repair_device") {
        adjustM(state, -10, assumptions);
      }
      return;
    case "event_day17":
      if (state.day !== 17) throw new Error("event_day17 僅限第 17 天");
      spendAp(state, eventCost, `event_day17:${action.choice}`);
      if (action.choice === "group_activity") {
        for (const id of ["A", "B", "C"] as const) {
          adjustPatient(state, id, { T: 5 });
          markEventVisit(id);
        }
      } else if (action.choice === "pro_treatment") {
        markEventVisit(action.patient);
        adjustPatient(state, action.patient, { H: 15, T: 3, R: -10 });
      } else {
        markEventVisit(action.patient);
        adjustPatient(state, action.patient, { D: -20, T: -3 });
      }
      return;
    case "event_day18":
      if (state.day !== 18) throw new Error("event_day18 僅限第 18 天");
      if (action.choice === "publish_audio_e5") {
        state.evidence.E5 = true;
      } else if (action.choice === "private_stop_w") {
        adjustW(state, -1); // 企 p.17 幅度未載，暫以 -1 估計
      } else {
        adjustM(state, -10, assumptions);
      }
      return;
    case "makeup_l_day18":
      if (state.day !== 18) throw new Error("makeup_l_day18 僅限第 18 天");
      if (!(state.evidence.E1 && state.evidence.E2 && state.evidence.E3 && state.evidence.E4)) {
        throw new Error("Day 18: 補 L 需 E1–E4 齊全");
      }
      state.L = true;
      return;
    case "event_day19":
      if (state.day !== 19) throw new Error("event_day19 僅限第 19 天");
      spendAp(state, eventCost, `event_day19:${action.choice}`);
      markEventVisit(action.patient);
      if (action.choice === "plan_future") adjustPatient(state, action.patient, { H: 5, T: 8, D: -10 });
      else if (action.choice === "always_stay") adjustPatient(state, action.patient, { T: 15, D: 20 });
      else adjustPatient(state, action.patient, { H: 10, R: -10 });
      return;
    case "event_day20":
      if (state.day !== 20) throw new Error("event_day20 僅限第 20 天");
      if (action.choice === "farewell") {
        spendAp(state, eventCost, "event_day20:farewell");
        markEventVisit(action.patient);
        adjustPatient(state, action.patient, { T: 8, D: -10 });
      } else if (action.choice === "apply_stay") {
        state.flags.stay = true;
      } else {
        state.flags.publish = true;
      }
      return;
  }
}

function applyMbtiSkill(state: V2State, skillId: MbtiSkillId, target?: PatientId): void {
  const requireTarget = () => {
    if (!target) throw new Error(`單體人格技能 ${skillId} 須指定 target`);
    return target;
  };
  switch (skillId) {
    case "INTJ": adjustPatient(state, requireTarget(), { H: 20 }); break;
    case "INTP": adjustPatient(state, requireTarget(), { H: 15, R: -10 }); break;
    case "ENTJ": for (const id of ["A", "B", "C"] as const) adjustPatient(state, id, { R: -12 }); break;
    case "ENTP": adjustPatient(state, requireTarget(), { H: 12, T: 8 }); break;
    case "INFJ": adjustPatient(state, requireTarget(), { T: 18, R: -10 }); break;
    case "INFP": adjustPatient(state, requireTarget(), { T: 20 }); break;
    case "ENFJ": adjustPatient(state, requireTarget(), { H: 12, T: 15 }); break;
    case "ENFP": adjustPatient(state, requireTarget(), { T: 15, R: -12 }); break;
    case "ISTJ": adjustPatient(state, requireTarget(), { H: 18, R: -8 }); break;
    case "ISFJ": adjustPatient(state, requireTarget(), { T: 15, R: -15 }); break;
    case "ESTJ": for (const id of ["A", "B", "C"] as const) adjustPatient(state, id, { H: 8 }); break;
    case "ESFJ": for (const id of ["A", "B", "C"] as const) adjustPatient(state, id, { T: 10 }); break;
    case "ISTP": adjustPatient(state, requireTarget(), { R: -25 }); break;
    case "ISFP": adjustPatient(state, requireTarget(), { H: 10, T: 15 }); break;
    case "ESTP": adjustPatient(state, requireTarget(), { H: 15, R: -15 }); break;
    case "ESFP": adjustPatient(state, requireTarget(), { T: 12, R: -18 }); break;
  }
}

function resolveCrisis(
  state: V2State,
  crisis: CrisisPlan,
  assumptions: V2Assumptions
): SimulationResult["crisisSnapshot"] {
  // 入場：全體 R+25，M>=60 再 +10，已備隔離全體 R-10（企 p.20、p.25 合併淨值）
  const entryDelta = 25 + (state.M >= 60 ? 10 : 0) - (state.hasIsolation ? 10 : 0);
  for (const id of ["A", "B", "C"] as const) adjustPatient(state, id, { R: entryDelta });
  const afterEntry = { A: state.patients.A.R, B: state.patients.B.R, C: state.patients.C.R };

  // 三人救援
  if (crisis.rescueA === "core_k1") {
    if (!state.cores.K1) throw new Error("Day 15: 沈霧核心救援需 K1");
    adjustPatient(state, "A", { R: -30, T: 8 });
  } else if (crisis.rescueA === "force_open") {
    adjustPatient(state, "A", { R: -20, T: -15 });
  } else {
    adjustPatient(state, "A", { R: -10, T: 5 });
  }

  if (crisis.rescueB === "core_k2") {
    if (!state.cores.K2) throw new Error("Day 15: 夏藤核心救援需 K2");
    adjustPatient(state, "B", { R: -30, D: -20 });
  } else if (crisis.rescueB === "cut_vine") {
    adjustPatient(state, "B", { R: -25, T: -15 });
  } else {
    adjustPatient(state, "B", { R: -15, D: 25 });
  }

  if (crisis.rescueC === "core_k3") {
    if (!state.cores.K3) throw new Error("Day 15: 赤野核心救援需 K3");
    adjustPatient(state, "C", { R: -30, T: 8 });
  } else if (crisis.rescueC === "sedate") {
    adjustPatient(state, "C", { R: -25, H: 5, T: -10 });
  } else {
    adjustPatient(state, "C", { R: -12, T: 8 });
  }

  if (crisis.skill) {
    applyMbtiSkill(state, crisis.skill.id, crisis.skill.target);
  }
  const afterRescuesAndSkill = { A: state.patients.A.R, B: state.patients.B.R, C: state.patients.C.R };

  const irreversibleTriggered: PatientId[] = [];
  const checkInjury = () => {
    for (const id of ["A", "B", "C"] as const) {
      if (state.patients[id].R === 100 || (state.M >= 90 && state.patients[id].R >= 80)) {
        state.irreversible[id] = true;
        if (!irreversibleTriggered.includes(id)) irreversibleTriggered.push(id);
      }
    }
  };

  if (assumptions.crisisInjuryCheckTiming === "before_mother") checkInjury();

  // 母株方案
  switch (crisis.motherPlan) {
    case "support":
      for (const id of ["A", "B", "C"] as const) adjustPatient(state, id, { H: 20, R: -20, T: -10 });
      adjustM(state, 30, assumptions);
      state.flags.support = true;
      break;
    case "shutdown": {
      const rDelta = state.evidence.E3 ? -20 : -10;
      for (const id of ["A", "B", "C"] as const) adjustPatient(state, id, { R: rDelta });
      adjustM(state, -20, assumptions);
      break;
    }
    case "vessel":
      if (!(state.evidence.E2 && state.evidence.E4)) throw new Error("Day 15: 成為容器需 E2 + E4");
      state.M = 0;
      for (const id of ["A", "B", "C"] as const) adjustPatient(state, id, { R: -35 });
      state.flags.vessel = true;
      break;
    case "evacuate":
      if (!(state.evidence.E1 && state.evidence.E2 && state.evidence.E3 && state.evidence.E4 && state.L)) {
        throw new Error("Day 15: 公開並疏散需 E1–E4 + L");
      }
      for (const id of ["A", "B", "C"] as const) adjustPatient(state, id, { R: -25 });
      adjustM(state, -30, assumptions);
      state.flags.evacuate = true;
      state.flags.publish = true;
      break;
  }

  const afterMotherPlan = { A: state.patients.A.R, B: state.patients.B.R, C: state.patients.C.R };
  if (assumptions.crisisInjuryCheckTiming === "after_mother") checkInjury();

  // 危機是否控制（V2_MIGRATION.md 標為待確認，暫定：無不可逆傷害且結算後全員 R<80）
  state.flags.crisisControlled =
    irreversibleTriggered.length === 0 &&
    (["A", "B", "C"] as const).every(id => state.patients[id].R < 80);

  return { afterEntry, afterRescuesAndSkill, afterMotherPlan, M: state.M, irreversibleTriggered };
}

function settleNight(state: V2State): number {
  let neglectCount = 0;
  for (const id of ["A", "B", "C"] as const) {
    if (!state.visitedToday.has(id)) {
      adjustPatient(state, id, { H: -4, T: -3, R: 8 });
      neglectCount++;
    }
  }
  if (state.M >= 60) {
    for (const id of ["A", "B", "C"] as const) adjustPatient(state, id, { R: 5 });
  }
  // 第 3 天約定者第 4 天須探訪，失約 T-10 D+10
  if (state.day === 4 && state.flags.day3PromisedB && !state.visitedToday.has("B")) {
    adjustPatient(state, "B", { T: -10, D: 10 });
  }
  for (const id of ["A", "B", "C"] as const) {
    if (state.patients[id].R === 100) state.irreversible[id] = true;
  }
  return neglectCount;
}

export function evaluateEnding(state: V2State): EndingId {
  const ids: PatientId[] = ["A", "B", "C"];
  const allHighHTLowR = ids.every(
    id => state.patients[id].H >= 80 && state.patients[id].T >= 80 && state.patients[id].R < 30
  );
  const allCores = state.cores.K1 && state.cores.K2 && state.cores.K3;
  const allEvidence =
    state.evidence.E1 && state.evidence.E2 && state.evidence.E3 && state.evidence.E4 && state.evidence.E5;
  const noIrreversible = ids.every(id => !state.irreversible[id]);

  // 1. 06 破曉之門
  if (
    state.flags.evacuate && state.flags.publish && allEvidence && state.L &&
    allCores && allHighHTLowR && noIrreversible
  ) {
    return "06_dawn_gate";
  }
  // 2. 05 白色花園
  if (
    state.flags.vessel && state.evidence.E2 && state.evidence.E4 && allCores && noIrreversible
  ) {
    return "05_white_garden";
  }
  // 3. 04 枯萎殆盡
  const injuredHighR = ids.some(id => state.irreversible[id] && state.patients[id].R >= 80);
  const anyR100 = ids.some(id => state.patients[id].R === 100);
  const allLowAndUncontrolled =
    ids.every(id => state.patients[id].H < 60 && state.patients[id].T < 60) && !state.flags.crisisControlled;
  if (injuredHighR || anyR100 || allLowAndUncontrolled) {
    return "04_withered_all";
  }
  // 4. 03 互相纏繞
  const entangled =
    state.flags.stay &&
    ids.some(id => state.patients[id].T >= 80 && state.patients[id].H < 60 && state.patients[id].D >= 60);
  if (entangled) {
    return "03_entangled";
  }
  // 5. 01 共生之花
  if (allHighHTLowR && allCores && noIrreversible && !state.flags.vessel && !state.flags.support) {
    return "01_symbiotic_flower";
  }
  // 6. 02 無菌溫室
  const sterileStats =
    ids.every(id => state.patients[id].H >= 80) && ids.some(id => state.patients[id].T < 60);
  if (state.flags.support || sterileStats) {
    return "02_sterile_greenhouse";
  }
  return "fallback_ordinary";
}

export function evaluatePersonalEpilogues(state: V2State): Record<PatientId, PersonalEpilogueTag[]> {
  const coreByPatient: Record<PatientId, boolean> = {
    A: state.cores.K1,
    B: state.cores.K2,
    C: state.cores.K3
  };
  const result = {} as Record<PatientId, PersonalEpilogueTag[]>;
  for (const id of ["A", "B", "C"] as const) {
    const p = state.patients[id];
    const tags: PersonalEpilogueTag[] = [];
    if (p.H >= 80 && p.T >= 80 && p.R < 30 && coreByPatient[id]) tags.push("autonomous_recovery");
    if (p.H >= 80 && p.T < 60) tags.push("estranged_recovery");
    if (p.D >= 60) tags.push("dependent_care");
    if (state.irreversible[id]) tags.push("long_term_care");
    if (tags.length === 0) tags.push("ongoing_treatment");
    result[id] = tags;
  }
  return result;
}

export function runV2Simulation(
  plan: SimulationPlan,
  assumptions: V2Assumptions = STRICT_BASELINE_ASSUMPTIONS
): SimulationResult {
  const state = createInitialV2State(plan.prologue);
  const apSpentByDay: Record<number, number> = {};
  let nightNeglectCount = 0;
  let crisisSnapshot: SimulationResult["crisisSnapshot"] | undefined;

  for (let day = 1; day <= 21; day++) {
    state.day = day;
    state.apRemaining = day === 15 ? 0 : 5;
    state.visitedToday = new Set();
    state.actionCountToday = new Map();

    if (day === 15) {
      apSpentByDay[15] = 0;
      crisisSnapshot = resolveCrisis(state, plan.crisis, assumptions);
      continue;
    }

    const actions = plan.days[day] ?? [];
    const spentBefore = state.totalApSpent;
    for (const action of actions) {
      applyDayAction(state, action, assumptions);
    }
    apSpentByDay[day] = state.totalApSpent - spentBefore;

    if (day < 21 || assumptions.settleNightOnDay21) {
      nightNeglectCount += settleNight(state);
    }
  }

  return {
    name: plan.name,
    assumptions,
    finalState: state,
    ending: evaluateEnding(state),
    personalEpilogues: evaluatePersonalEpilogues(state),
    apSpentByDay,
    apUnusedTotal: 100 - state.totalApSpent,
    nightNeglectCount,
    crisisSnapshot: crisisSnapshot!
  };
}
