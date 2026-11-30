import assert from "node:assert/strict";
import { test } from "node:test";
import {
  EARLY_ADVANCE_ASSUMPTIONS,
  NO_BALANCE_PATCH,
  STRICT_BASELINE_ASSUMPTIONS,
  runV2Simulation,
  type V2Assumptions,
  type V2BalancePatch
} from "./v2Simulator.js";
import {
  buildCrisisTimingDivergencePlan,
  buildDawnGatePlan,
  buildEntangledPlan,
  buildFallbackOrdinaryPlan,
  buildFreeDialogueVisitTestPlan,
  buildOverPromiseExploitPlan,
  buildSterileByHighHLowTPlan,
  buildSterileBySupportPlan,
  buildSymbioticFlowerPlan,
  buildTransferPostCrisisExploitPlan,
  buildWhiteGardenPlan,
  buildWitheredAllPlan
} from "./v2Scenarios.js";

test("V2 模擬：六種正式結局與後備結局在「用完 AP 才換日」與「允許提前換日」雙口徑下皆可達成（不使用 MBTI 技能）", () => {
  const pairs = [
    ["06_dawn_gate", buildDawnGatePlan({ fullDailyAp: true }), buildDawnGatePlan({ fullDailyAp: false })],
    ["01_symbiotic_flower", buildSymbioticFlowerPlan({ fullDailyAp: true }), buildSymbioticFlowerPlan({ fullDailyAp: false })],
    ["05_white_garden", buildWhiteGardenPlan({ fullDailyAp: true }), buildWhiteGardenPlan({ fullDailyAp: false })],
    ["04_withered_all", buildWitheredAllPlan({ fullDailyAp: true }), buildWitheredAllPlan({ fullDailyAp: false })],
    ["03_entangled", buildEntangledPlan({ fullDailyAp: true }), buildEntangledPlan({ fullDailyAp: false })],
    ["02_sterile_greenhouse", buildSterileBySupportPlan({ fullDailyAp: true }), buildSterileBySupportPlan({ fullDailyAp: false })],
    ["02_sterile_greenhouse", buildSterileByHighHLowTPlan({ fullDailyAp: true }), buildSterileByHighHLowTPlan({ fullDailyAp: false })],
    ["fallback_ordinary", buildFallbackOrdinaryPlan({ fullDailyAp: true }), buildFallbackOrdinaryPlan({ fullDailyAp: false })]
  ] as const;

  for (const [expectedEnding, fullPlan, earlyPlan] of pairs) {
    const strictFull = runV2Simulation(fullPlan, STRICT_BASELINE_ASSUMPTIONS);
    assert.equal(strictFull.ending, expectedEnding, `滿額 AP 失敗：${fullPlan.name}`);
    assert.equal(strictFull.finalState.totalApSpent, 95, `滿額 AP（第 1～20 天用完）應為 95 AP：${fullPlan.name}`);

    const earlyRes = runV2Simulation(earlyPlan, EARLY_ADVANCE_ASSUMPTIONS);
    assert.equal(earlyRes.ending, expectedEnding, `提前換日失敗：${earlyPlan.name}`);
    assert.ok(earlyRes.finalState.totalApSpent < 95, `提前換日應具剩餘 AP：${earlyPlan.name}`);
  }
});

test("V2 模擬：危機傷害檢查時點分歧（before_mother vs after_mother 產生不同不可逆傷害與不同結局）", () => {
  const plan = buildCrisisTimingDivergencePlan();
  const baseAssumptions: V2Assumptions = {
    ...EARLY_ADVANCE_ASSUMPTIONS,
    forcedPruningTriggersWarning: false
  };
  const beforeMother = runV2Simulation(plan, {
    ...baseAssumptions,
    crisisInjuryCheckTiming: "before_mother"
  });
  const afterMother = runV2Simulation(plan, {
    ...baseAssumptions,
    crisisInjuryCheckTiming: "after_mother"
  });

  assert.deepEqual(beforeMother.crisisSnapshot.irreversibleTriggered, ["A"]);
  assert.equal(beforeMother.finalState.irreversible.A, true);
  assert.notEqual(beforeMother.ending, "06_dawn_gate");

  assert.deepEqual(afterMother.crisisSnapshot.irreversibleTriggered, []);
  assert.equal(afterMother.finalState.irreversible.A, false);
  assert.equal(afterMother.ending, "06_dawn_gate");
});

test("V2 模擬：禁止重複每日專屬事件、互斥選項與重複一次性行動", () => {
  const dupEvent = buildDawnGatePlan({ fullDailyAp: false });
  dupEvent.days[4] = [
    { kind: "event_day04", choice: "negotiate_records" },
    { kind: "event_day04", choice: "accept_device" }
  ];
  assert.throws(() => runV2Simulation(dupEvent, EARLY_ADVANCE_ASSUMPTIONS), /只能執行一次/);

  const dupIsolation = buildDawnGatePlan({ fullDailyAp: false });
  dupIsolation.days[14] = [
    { kind: "prep_isolation_day14" },
    { kind: "prep_isolation_day14" }
  ];
  assert.throws(() => runV2Simulation(dupIsolation, EARLY_ADVANCE_ASSUMPTIONS), /只能執行一次/);

  // 嚴格模式下未用完 AP 不可換日
  assert.throws(
    () => runV2Simulation(buildDawnGatePlan({ fullDailyAp: false }), STRICT_BASELINE_ASSUMPTIONS),
    /必須用完當日 AP 才能換日/
  );
});

test("V2 模擬：核心補做次數、時間窗與 K2 前置條件防護", () => {
  // 不可早於主事件日補做
  const tooEarly = buildDawnGatePlan({ fullDailyAp: false });
  tooEarly.days[8] = [
    { kind: "event_day08", choice: "public_k1" },
    { kind: "makeup_core", patient: "B" } // B 主事件在第 9 天
  ];
  assert.throws(() => runV2Simulation(tooEarly, EARLY_ADVANCE_ASSUMPTIONS), /不可早於或同於主事件日/);

  // 已完成核心不可重複補做
  const alreadyDone = buildDawnGatePlan({ fullDailyAp: false });
  alreadyDone.days[9] = [
    { kind: "event_day09", choice: "alone_k2" },
    { kind: "makeup_core", patient: "A" } // A 第 8 天已完成 K1
  ];
  assert.throws(() => runV2Simulation(alreadyDone, EARLY_ADVANCE_ASSUMPTIONS), /已完成，不可重複補做/);

  // 全局僅限補做一次（global_once）
  const twiceMakeup = buildDawnGatePlan({ fullDailyAp: false });
  twiceMakeup.days[8] = [{ kind: "event_day08", choice: "keep_secret" }];
  twiceMakeup.days[9] = [{ kind: "event_day09", choice: "ask_yemian" }];
  twiceMakeup.days[11] = [
    { kind: "event_day11", choice: "trace_power_e3" },
    { kind: "makeup_core", patient: "A" },
    { kind: "makeup_core", patient: "B" }
  ];
  assert.throws(() => runV2Simulation(twiceMakeup, EARLY_ADVANCE_ASSUMPTIONS), /全局核心補做次數已達上限/);

  // 補做 K2 缺少第 6 天獨立練習前置（在嚴格假設下拒絕）
  const k2NoPractice = buildDawnGatePlan({ fullDailyAp: false });
  k2NoPractice.days[6] = [{ kind: "event_day06", choice: "read_together" }];
  k2NoPractice.days[9] = [{ kind: "event_day09", choice: "ask_yemian" }];
  k2NoPractice.days[11] = [
    { kind: "event_day11", choice: "trace_power_e3" },
    { kind: "makeup_core", patient: "B" }
  ];
  assert.throws(() => runV2Simulation(k2NoPractice, EARLY_ADVANCE_ASSUMPTIONS), /第 6 天曾執行獨立練習/);
  // 若切換為寬鬆假設（補做 K2 不要求第 6 天練習）則可通過
  const relaxedK2 = runV2Simulation(k2NoPractice, {
    ...EARLY_ADVANCE_ASSUMPTIONS,
    coreMakeupK2RequiresDay6Practice: false
  });
  assert.equal(relaxedK2.finalState.cores.K2, true);
});

test("V2 模擬：第 17 天專業治療、第 13 天補查 E3 與 MBTI 技能前置條件防護", () => {
  // 第 17 天專業治療需有第 4 天病歷
  const day17NoRecords = buildTransferPostCrisisExploitPlan({ fullDailyAp: false });
  day17NoRecords.days[17] = [{ kind: "event_day17", choice: "pro_treatment", patient: "A" }];
  assert.throws(() => runV2Simulation(day17NoRecords, EARLY_ADVANCE_ASSUMPTIONS), /需先取得第 4 天病歷/);

  // 第 13 天補查 E3：已有 E3 時拒絕重複補圖
  const dupE3 = buildDawnGatePlan({ fullDailyAp: false });
  dupE3.days[13] = [
    { kind: "event_day13", choice: "backup_e4" },
    { kind: "backup_e3_day13" }
  ];
  assert.throws(() => runV2Simulation(dupE3, EARLY_ADVANCE_ASSUMPTIONS), /已擁有 E3/);

  // 第 13 天補查 E3：無鑰匙且 W>=3 無法進地下室
  const lockedBasement = buildTransferPostCrisisExploitPlan({ fullDailyAp: false });
  lockedBasement.days[1] = [
    { kind: "event_day01", choice: "press_west_wing" }, // W=1
    { kind: "universal", patient: "A", action: "listen_memory" },
    { kind: "universal", patient: "B", action: "listen_memory" },
    { kind: "universal", patient: "C", action: "listen_memory" }
  ];
  lockedBasement.days[4] = [
    { kind: "event_day04", choice: "reject_device" }, // W=2
    { kind: "universal", patient: "A", action: "co_plan" },
    { kind: "universal", patient: "B", action: "co_plan" },
    { kind: "universal", patient: "C", action: "co_plan" }
  ];
  // Day 7 W=2<3 -> note_code_e2 -> W=3
  lockedBasement.days[11] = [{ kind: "event_day11", choice: "settle_patient", patient: "A" }]; // 故意不拿 E3
  lockedBasement.days[13] = [{ kind: "backup_e3_day13" }];
  assert.throws(() => runV2Simulation(lockedBasement, EARLY_ADVANCE_ASSUMPTIONS), /地下室補查 E3 需鑰匙或 W<3/);

  // 嚴格模式禁止未有映射時任意指定 MBTI 技能
  const withSkill = buildFallbackOrdinaryPlan({ fullDailyAp: false });
  withSkill.crisis = { ...withSkill.crisis, skill: { id: "ENTJ" } };
  assert.throws(() => runV2Simulation(withSkill, EARLY_ADVANCE_ASSUMPTIONS), /嚴格模式禁止任意指定危機技能/);
  // 獨立技能假設測試模式（allowHypotheticalMbtiSkillSelection: true）可正常評估技能數值效果
  const hypotheticalSkill = runV2Simulation(withSkill, {
    ...EARLY_ADVANCE_ASSUMPTIONS,
    allowHypotheticalMbtiSkillSelection: true
  });
  assert.equal(hypotheticalSkill.ending, "fallback_ordinary");
});

test("V2 模擬：四大候選平衡方案（聆聽門檻、專業上限、好結局 D/M、疏散停轉移）對漏洞與正常路線影響", () => {
  // 1. 聆聽回憶信任門檻（T>=20）：阻擋第 1 天對低信任 A(10)/C(5) 直接使用，但調整第 1 天先溫柔陪伴後仍可達破曉之門
  const listenPatch: V2BalancePatch = { ...NO_BALANCE_PATCH, listenMemoryMinTrust: 20 };
  assert.throws(
    () => runV2Simulation(buildDawnGatePlan({ fullDailyAp: true }), { ...STRICT_BASELINE_ASSUMPTIONS, balancePatch: listenPatch }),
    /聆聽回憶需 T>=20/
  );
  const adaptedDawn = runV2Simulation(
    buildDawnGatePlan({ fullDailyAp: true, respectListenTrust20: true }),
    { ...STRICT_BASELINE_ASSUMPTIONS, balancePatch: listenPatch }
  );
  assert.equal(adaptedDawn.ending, "06_dawn_gate");

  // 2. 專業治療每人每日限 1 次：標準破曉之門仍可達成
  const proCapPatch: V2BalancePatch = { ...NO_BALANCE_PATCH, proTreatmentMaxPerPatientPerDay: 1 };
  const proCapped = runV2Simulation(buildDawnGatePlan({ fullDailyAp: true }), {
    ...STRICT_BASELINE_ASSUMPTIONS,
    balancePatch: proCapPatch
  });
  assert.equal(proCapped.ending, "06_dawn_gate");

  // 3. 好結局 D<60 與 M<60 門檻：成功攔截過度承諾（D=100）與危機後轉移（M=100）漏洞，不影響正常路線
  const dmPatch: V2BalancePatch = { ...NO_BALANCE_PATCH, goodEndingMaxD: 59, goodEndingMaxM: 59 };
  assert.equal(
    runV2Simulation(buildDawnGatePlan({ fullDailyAp: true }), { ...STRICT_BASELINE_ASSUMPTIONS, balancePatch: dmPatch }).ending,
    "06_dawn_gate"
  );
  const blockedOverPromise = runV2Simulation(buildOverPromiseExploitPlan({ fullDailyAp: false }), {
    ...EARLY_ADVANCE_ASSUMPTIONS,
    balancePatch: dmPatch
  });
  assert.equal(blockedOverPromise.ending, "fallback_ordinary");
  assert.deepEqual(blockedOverPromise.personalEpilogues.A, ["dependent_care"]);

  const blockedTransferByM = runV2Simulation(buildTransferPostCrisisExploitPlan({ fullDailyAp: false }), {
    ...EARLY_ADVANCE_ASSUMPTIONS,
    balancePatch: dmPatch
  });
  assert.equal(blockedTransferByM.ending, "fallback_ordinary");

  // 4. 公開並疏散後停用轉移療法：第 16 天直接阻擋轉移療法
  const noTransferAfterEvac: V2BalancePatch = { ...NO_BALANCE_PATCH, disableTransferAfterEvacuate: true };
  assert.throws(
    () => runV2Simulation(buildTransferPostCrisisExploitPlan({ fullDailyAp: false }), {
      ...EARLY_ADVANCE_ASSUMPTIONS,
      balancePatch: noTransferAfterEvac
    }),
    /公開並疏散後已停用轉移療法/
  );

  // 5. 四項候選平衡方案組合套用：正常 06 破曉之門與 01 共生之花皆維持可達（95 AP 滿額）
  const combinedPatch: V2BalancePatch = {
    listenMemoryMinTrust: 20,
    proTreatmentMaxPerPatientPerDay: 1,
    goodEndingMaxD: 59,
    goodEndingMaxM: 59,
    disableTransferAfterEvacuate: true
  };
  const combinedDawn = runV2Simulation(
    buildDawnGatePlan({ fullDailyAp: true, respectListenTrust20: true }),
    { ...STRICT_BASELINE_ASSUMPTIONS, balancePatch: combinedPatch }
  );
  assert.equal(combinedDawn.ending, "06_dawn_gate");

  const combinedSymbiotic = runV2Simulation(
    buildDawnGatePlan({ fullDailyAp: true, respectListenTrust20: true, motherPlan: "shutdown" }),
    { ...STRICT_BASELINE_ASSUMPTIONS, balancePatch: combinedPatch }
  );
  assert.equal(combinedSymbiotic.ending, "01_symbiotic_flower");
});

test("V2 模擬：第 17 天專屬專業治療與通用專業治療共用每日上限（防繞過）及撤離外援假設對照", () => {
  const proCapAssumptions: V2Assumptions = {
    ...EARLY_ADVANCE_ASSUMPTIONS,
    balancePatch: { ...NO_BALANCE_PATCH, proTreatmentMaxPerPatientPerDay: 1 }
  };

  // 先執行第 17 天專屬專業治療，再執行通用專業治療 -> 拒絕
  const eventThenUniversal = buildDawnGatePlan({ fullDailyAp: false });
  eventThenUniversal.days[17] = [
    { kind: "event_day17", choice: "pro_treatment", patient: "A" },
    { kind: "universal", patient: "A", action: "pro_treatment" }
  ];
  assert.throws(() => runV2Simulation(eventThenUniversal, proCapAssumptions), /專業治療超過當日上限/);

  // 先執行通用專業治療，再執行第 17 天專屬專業治療 -> 同樣拒絕
  const universalThenEvent = buildDawnGatePlan({ fullDailyAp: false });
  universalThenEvent.days[17] = [
    { kind: "universal", patient: "A", action: "pro_treatment" },
    { kind: "event_day17", choice: "pro_treatment", patient: "A" }
  ];
  assert.throws(() => runV2Simulation(universalThenEvent, proCapAssumptions), /專業治療超過當日上限/);

  // 撤離是否必須先預約外援（evacuateRequiresPriorBackup: false vs true）
  const noBackupDawn = buildDawnGatePlan({ fullDailyAp: false });
  noBackupDawn.days[14] = [
    { kind: "prep_isolation_day14" },
    { kind: "universal", patient: "A", action: "co_plan" },
    { kind: "universal", patient: "B", action: "co_plan" },
    { kind: "universal", patient: "C", action: "co_plan" }
  ];
  assert.equal(
    runV2Simulation(noBackupDawn, { ...EARLY_ADVANCE_ASSUMPTIONS, evacuateRequiresPriorBackup: false }).ending,
    "06_dawn_gate"
  );
  assert.throws(
    () => runV2Simulation(noBackupDawn, { ...EARLY_ADVANCE_ASSUMPTIONS, evacuateRequiresPriorBackup: true }),
    /公開並疏散需先預約外援/
  );
  // 有預約外援（第 14 天 book_backup_day14）時，即使 evacuateRequiresPriorBackup=true 仍可達破曉之門
  assert.equal(
    runV2Simulation(buildDawnGatePlan({ fullDailyAp: true }), {
      ...STRICT_BASELINE_ASSUMPTIONS,
      evacuateRequiresPriorBackup: true
    }).ending,
    "06_dawn_gate"
  );
});

test("V2 模擬：漏洞驗證——免費對話計入探訪造成 57 次忽略懲罰差距", () => {
  const strict = runV2Simulation(buildFreeDialogueVisitTestPlan(), {
    ...EARLY_ADVANCE_ASSUMPTIONS,
    freeDialogueCountsAsVisit: false
  });
  const permissive = runV2Simulation(buildFreeDialogueVisitTestPlan(), {
    ...EARLY_ADVANCE_ASSUMPTIONS,
    freeDialogueCountsAsVisit: true
  });
  assert.equal(strict.nightNeglectCount, 57);
  assert.equal(permissive.nightNeglectCount, 0);
  assert.equal(strict.ending, "04_withered_all");
  assert.equal(permissive.ending, "fallback_ordinary");
});
