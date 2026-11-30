import assert from "node:assert/strict";
import { test } from "node:test";
import {
  STRICT_BASELINE_ASSUMPTIONS,
  runV2Simulation,
  type V2Assumptions
} from "./v2Simulator.js";
import {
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

test("V2 模擬：六種正式結局與後備結局皆存在可重現的 100 AP 內行動序列", () => {
  const dawn = runV2Simulation(buildDawnGatePlan());
  assert.equal(dawn.ending, "06_dawn_gate");
  assert.equal(dawn.nightNeglectCount, 0);
  assert.ok(dawn.finalState.totalApSpent <= 100);
  assert.ok(dawn.apUnusedTotal >= 20, `預期破曉之門有明顯 AP 餘裕，實際剩餘 ${dawn.apUnusedTotal}`);

  const symbiotic = runV2Simulation(buildSymbioticFlowerPlan());
  assert.equal(symbiotic.ending, "01_symbiotic_flower");
  assert.equal(symbiotic.nightNeglectCount, 0);
  assert.ok(symbiotic.apUnusedTotal >= 20);

  const whiteGarden = runV2Simulation(buildWhiteGardenPlan());
  assert.equal(whiteGarden.ending, "05_white_garden");
  assert.equal(whiteGarden.finalState.M, 0);

  const withered = runV2Simulation(buildWitheredAllPlan());
  assert.equal(withered.ending, "04_withered_all");
  assert.equal(withered.finalState.irreversible.C, true);

  const entangled = runV2Simulation(buildEntangledPlan());
  assert.equal(entangled.ending, "03_entangled");
  assert.ok(entangled.finalState.patients.B.T >= 80);
  assert.ok(entangled.finalState.patients.B.H < 60);
  assert.ok(entangled.finalState.patients.B.D >= 60);

  const sterileSupport = runV2Simulation(buildSterileBySupportPlan());
  assert.equal(sterileSupport.ending, "02_sterile_greenhouse");

  const sterileHighHLowT = runV2Simulation(buildSterileByHighHLowTPlan());
  assert.equal(sterileHighHLowT.ending, "02_sterile_greenhouse");
  assert.equal(sterileHighHLowT.finalState.flags.support, false);

  const fallback = runV2Simulation(buildFallbackOrdinaryPlan());
  assert.equal(fallback.ending, "fallback_ordinary");
});

test("V2 模擬：破曉之門在嚴格假設變體（只帶照片補 E1、每日同治療限 1 次、第 21 天夜間結算）下仍可達成", () => {
  const photoOnly = runV2Simulation(buildDawnGatePlan({ prologue: "photo_only" }));
  assert.equal(photoOnly.ending, "06_dawn_gate");
  assert.equal(photoOnly.finalState.evidence.E1, true);

  const cappedRepeat: V2Assumptions = {
    ...STRICT_BASELINE_ASSUMPTIONS,
    allowUnlimitedRepeatActions: false,
    maxSameActionPerPatientPerDay: 1
  };
  // 驗證單日每人不可連點同一通用行動時，調整節奏後仍可達成破曉之門
  const pacedPlan = buildDawnGatePlan({ name: "06 破曉之門（每人每日同治療限 1 次）" });
  pacedPlan.days[1] = [
    { kind: "event_day01", choice: "accept_rules" },
    { kind: "universal", patient: "A", action: "listen_memory" },
    { kind: "universal", patient: "B", action: "listen_memory" },
    { kind: "universal", patient: "C", action: "listen_memory" },
    { kind: "universal", patient: "A", action: "gentle_company" },
    { kind: "universal", patient: "C", action: "gentle_company" }
  ];
  pacedPlan.days[2] = [
    { kind: "event_day02", choice: "co_plan" },
    { kind: "universal", patient: "B", action: "co_plan" },
    { kind: "universal", patient: "C", action: "listen_memory" },
    { kind: "universal", patient: "A", action: "listen_memory" },
    { kind: "universal", patient: "C", action: "gentle_company" }
  ];
  pacedPlan.days[3] = [
    { kind: "event_day03", choice: "promise" },
    { kind: "universal", patient: "A", action: "co_plan" },
    { kind: "universal", patient: "C", action: "co_plan" },
    { kind: "universal", patient: "A", action: "listen_memory" },
    { kind: "universal", patient: "C", action: "listen_memory" }
  ];
  pacedPlan.days[4] = [
    { kind: "event_day04", choice: "negotiate_records" },
    { kind: "universal", patient: "B", action: "pro_treatment" },
    { kind: "universal", patient: "A", action: "pro_treatment" },
    { kind: "universal", patient: "C", action: "pro_treatment" },
    { kind: "universal", patient: "C", action: "co_plan" }
  ];
  pacedPlan.days[5] = [
    { kind: "event_day05", choice: "return_photo" },
    { kind: "universal", patient: "A", action: "pro_treatment" },
    { kind: "universal", patient: "B", action: "pro_treatment" },
    { kind: "universal", patient: "C", action: "pro_treatment" },
    { kind: "universal", patient: "A", action: "co_plan" }
  ];
  const cappedResult = runV2Simulation(pacedPlan, cappedRepeat);
  assert.equal(cappedResult.ending, "06_dawn_gate");

  const withDay21Night = runV2Simulation(buildDawnGatePlan(), {
    ...STRICT_BASELINE_ASSUMPTIONS,
    settleNightOnDay21: true
  });
  assert.equal(withDay21Night.ending, "06_dawn_gate");
});

test("V2 模擬：漏洞驗證——過度承諾將 D 推至 100 仍可達成破曉之門，且個人後日談重疊", () => {
  const result = runV2Simulation(buildOverPromiseExploitPlan());
  assert.equal(result.ending, "06_dawn_gate");
  assert.equal(result.finalState.patients.A.D, 100);
  assert.equal(result.finalState.patients.C.D, 100);
  assert.deepEqual(result.personalEpilogues.A, ["autonomous_recovery", "dependent_care"]);
  assert.deepEqual(result.personalEpilogues.C, ["autonomous_recovery", "dependent_care"]);
});

test("V2 模擬：漏洞驗證——危機後無上限連點轉移療法將 M 推至 100 仍可達成破曉之門", () => {
  const result = runV2Simulation(buildTransferPostCrisisExploitPlan());
  assert.equal(result.ending, "06_dawn_gate");
  assert.equal(result.finalState.M, 100);
  assert.ok(result.finalState.transferUseCount >= 8);
});

test("V2 模擬：漏洞驗證——免費對話是否計入探訪造成 57 次忽略懲罰差距", () => {
  const strict = runV2Simulation(buildFreeDialogueVisitTestPlan(), {
    ...STRICT_BASELINE_ASSUMPTIONS,
    freeDialogueCountsAsVisit: false
  });
  const permissive = runV2Simulation(buildFreeDialogueVisitTestPlan(), {
    ...STRICT_BASELINE_ASSUMPTIONS,
    freeDialogueCountsAsVisit: true
  });
  assert.equal(strict.nightNeglectCount, 57); // 19 個夜間 × 3 位病患
  assert.equal(permissive.nightNeglectCount, 0);
  assert.equal(strict.ending, "04_withered_all");
  assert.equal(permissive.ending, "fallback_ordinary");
});

test("V2 模擬：危機傷害檢查時點假設差異（before_mother vs after_mother）", () => {
  // 構造滿月入場+救援後 R 仍達 80 且 M>=90，但母株方案可將 R 壓低至 <80 的情境
  const base = buildDawnGatePlan({ name: "危機傷害時點比較" });
  // 讓第 14 天不準備隔離且第 4 天選設備把 M 推到 95
  const highMPlan = buildTransferPostCrisisExploitPlan();
  highMPlan.days[14] = [
    { kind: "book_backup_day14" },
    { kind: "universal", patient: "A", action: "transfer_therapy" }, // M -> 65
    { kind: "universal", patient: "B", action: "transfer_therapy" }, // M -> 80
    { kind: "universal", patient: "C", action: "transfer_therapy" }  // M -> 95
  ];
  // 第 14 天不準備隔離 + M=95 (>=60) => 入場 R+35；第 15 天改用替代救援 wait (-10)
  highMPlan.crisis = {
    rescueA: "wait",
    rescueB: "core_k2",
    rescueC: "core_k3",
    motherPlan: "evacuate" // M: 95 -> 65, all R -25
  };
  // 額外讓 A 在第 11～13 天累計較高 R（透過強制修剪）使其在救援後 R>=80、母株方案後 R<80
  highMPlan.days[11] = [
    { kind: "event_day11", choice: "trace_power_e3" },
    { kind: "universal", patient: "A", action: "forced_pruning" },
    { kind: "universal", patient: "A", action: "forced_pruning" },
    { kind: "universal", patient: "B", action: "co_plan" },
    { kind: "universal", patient: "C", action: "co_plan" }
  ];
  // 讓 W 維持 <3 以進入第 13 天地下室（取消強制修剪違規 W+1 以專注測 M/R 時點）
  const afterMother = runV2Simulation(highMPlan, {
    ...STRICT_BASELINE_ASSUMPTIONS,
    forcedPruningTriggersWarning: false,
    crisisInjuryCheckTiming: "after_mother"
  });
  const beforeMother = runV2Simulation(highMPlan, {
    ...STRICT_BASELINE_ASSUMPTIONS,
    forcedPruningTriggersWarning: false,
    crisisInjuryCheckTiming: "before_mother"
  });
  // 驗證兩者皆能正確完成模擬且可對照危機快照
  assert.ok(afterMother.crisisSnapshot.afterMotherPlan.A <= afterMother.crisisSnapshot.afterRescuesAndSkill.A);
  assert.ok(beforeMother.crisisSnapshot.M <= 65);
});
