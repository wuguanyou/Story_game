import assert from "node:assert/strict";
import test from "node:test";
import { executeV2Action } from "./V2ActionEngine.js";
import { recordV2Care } from "./V2Care.js";
import { beginV2Crisis, finishV2Rescues, rescueV2Patient, resolveV2MotherPlant, type V2MotherPlantPlan } from "./V2Crisis.js";
import { executeV2EarlyEvent, exposeV2PrologueTape, type V2EarlyEventPolicy } from "./V2EarlyEvents.js";
import { executeV2FinalDayAction, submitV2FinalReport, type V2FinalDayPolicy, type V2ReportPolicy } from "./V2FinalReport.js";
import { applyV2NumericEffect, createInitialV2GameState, spendV2AP } from "./V2GameState.js";
import { recordV2PersonalityChoice } from "./V2Personality.js";
import { useV2PersonalitySkill } from "./V2PersonalitySkills.js";
import { advanceV2Day, recordV2FreeDialogue, recordV2Visit, settleV2Night, type V2SchedulePolicy } from "./V2Schedule.js";

const schedule: V2SchedulePolicy = {
  advanceWithRemainingAP: "allow", freeDialogueCountsAsVisit: false,
  day15Night: "skip", day21Night: "skip", personalityTies: "unresolved"
};
const policy: V2ReportPolicy = {
  requireEmptyAP: false, goodEndingMaxD: null, goodEndingMaxM: null,
  epilogueOverlap: "allMatches", uncontrolledCrisis: "residualRiskOrInjury"
};
const activities: V2FinalDayPolicy = {
  organizeEvidenceCost: 1, farewellCost: 1, farewellCountsAsVisit: true
};
const earlyPolicy: V2EarlyEventPolicy = {
  treatmentInvestigationCost: 1, patientEventCountsAsVisit: true, sendCopyGrantsE1: false,
  earlyArchiveRestriction: "recordOnly", showTapeRequiresE1: true, day2RespectfulChoices: [],
  day5TrustTiming: "afterChoice", missedPromise: "stackWithNeglect"
};

const good = { H: 80, T: 80, R: 29, D: 0 };
const modest = { H: 55, T: 55, R: 20, D: 0 };

function finalDay(plan: V2MotherPlantPlan, useSkill = false) {
  const initial = executeV2EarlyEvent(createInitialV2GameState(), { id: "prologue", choice: "keepTape" }, earlyPolicy);
  const before = recordV2PersonalityChoice({
    ...initial, day: 14, evidence: { E1: true, E2: true, E3: true, E4: true, E5: false },
    midEvents: { ...initial.midEvents, nurseAssistance: true }
  }, { choiceId: "neutral", weight: "ordinary", scores: { I: 1, N: 1, T: 1, J: 1 } });
  let current = beginV2Crisis(advanceV2Day(before, schedule), {
    injuryTiming: "afterMother", evacuationRequiresBackup: false,
    entryClamping: "combined", skillWindow: "anyRescue", motherLoadBounds: null
  }, schedule);
  current = rescueV2Patient(current, { patientId: "A", choice: "wait" });
  current = rescueV2Patient(current, { patientId: "B", choice: "acceptClinging" });
  current = rescueV2Patient(current, { patientId: "C", choice: "accompany" });
  if (useSkill) current = useV2PersonalitySkill(current, "A");
  current = resolveV2MotherPlant(finishV2Rescues(current), plan);
  while (current.day < 21) current = advanceV2Day(current, schedule);
  return {
    ...current, M: 20,
    patients: { A: good, B: good, C: good },
    cores: { K1: true, K2: true, K3: true }
  };
}

// 永久傷害只在危機結算時寫入，測試資料須同時更新目前狀態與危機快照。
function injure(state: ReturnType<typeof finalDay>, id: "A" | "B" | "C") {
  const crisis = state.crisis!;
  const irreversibleInjuries = { ...state.irreversibleInjuries, [id]: true };
  return { irreversibleInjuries, crisis: { ...crisis, outcome: { ...crisis.outcome!, irreversibleInjuries } } };
}

function report(state: ReturnType<typeof finalDay>, candidate = policy) {
  const result = submitV2FinalReport(state, schedule, candidate).finalReport;
  assert.ok(result);
  return result;
}

test("06 優先於同時符合的 01，保留危機 Publish、技能及決策摘要", () => {
  const state = finalDay("evacuate", true);
  const full = { ...state, evidence: { ...state.evidence, E5: true } };
  const output = report(full);
  assert.equal(output.ending, "06_dawn_gate");
  assert.equal(output.achievementId, "ending_06");
  assert.equal(output.decisions.routes.publish, true);
  assert.equal(output.decisions.routes.evacuate, true);
  assert.equal(output.decisions.earlyChoices.prologue, "keepTape");
  assert.deepEqual(output.decisions.rescues, { A: "wait", B: "acceptClinging", C: "accompany" });
  assert.equal(output.personality?.type, "INTJ");
  assert.deepEqual(output.skill, { id: "INTJ", name: "精準拆解", used: true });
  assert.deepEqual(output, report(full));
  assert.notEqual(output.finalStats.patients, full.patients);
});

test("05 優先於 R=100 的 04；容器缺核心或 E4 時仍受困", () => {
  const state = finalDay("vessel");
  const highRisk = { ...state, patients: { ...state.patients, A: { ...good, R: 100 } } };
  assert.equal(report(highRisk).ending, "05_white_garden");
  const out = report({ ...state, cores: { ...state.cores, K3: false } });
  assert.equal(out.ending, "fallback_ordinary");
  assert.equal(out.achievementId, null);
  assert.equal(out.confinedToGreenhouse, true);
  assert.equal(report({ ...state, evidence: { ...state.evidence, E4: false } }).ending, "fallback_ordinary");
});

test("04 高於同時符合的 03 及 02；永久傷害搭配 R=80 才直接觸發", () => {
  const supported = finalDay("support");
  const state = { ...supported, postCrisis: { ...supported.postCrisis, stay: true }, patients: {
    ...supported.patients, A: { H: 59, T: 80, R: 29, D: 60 }, B: { ...good, R: 80 }
  }, ...injure(supported, "B") };
  assert.equal(report(state).ending, "04_withered_all");
  const below = { ...state, patients: { ...state.patients, B: { ...good, R: 79 } } };
  const outcome = report(below);
  assert.equal(outcome.ending, "03_entangled");
  assert.deepEqual(outcome.epilogues.B, ["long_term_care"]);
  assert.equal(report({ ...below, postCrisis: { ...below.postCrisis, stay: false } }).ending, "02_sterile_greenhouse");
});

test("01、02 與後備識別碼，且高治癒低信任也可達 02", () => {
  const normal = finalDay("shutdown");
  assert.equal(report(normal).ending, "01_symbiotic_flower");
  assert.equal(report(normal).achievementId, "ending_01");
  const professional = { ...normal, patients: { ...normal.patients, A: { ...good, T: 59 } } };
  const output = report(professional);
  assert.equal(output.ending, "02_sterile_greenhouse");
  assert.equal(output.achievementId, "ending_02");
  assert.deepEqual(output.epilogues.A, ["estranged_recovery"]);
  const ordinary = report({ ...normal, patients: { A: modest, B: modest, C: modest } });
  assert.equal(ordinary.ending, "fallback_ordinary");
  assert.deepEqual(ordinary.epilogues.C, ["ongoing_treatment"]);
});

test("06 逐一檢查 E1–E5 與 L，後期 Publish 不會回溯造成撤離", () => {
  const evacuated = finalDay("evacuate");
  const evidence = { ...evacuated.evidence, E5: true };
  for (const proof of ["E1", "E2", "E3", "E4", "E5"] as const) {
    assert.equal(report({ ...evacuated, evidence: { ...evidence, [proof]: false } }).ending, "01_symbiotic_flower");
  }
  assert.equal(report({ ...evacuated, evidence, midEvents: { ...evacuated.midEvents, nurseAssistance: false } })
    .ending, "01_symbiotic_flower");
  const stayed = finalDay("shutdown");
  const post = { ...stayed, evidence, postCrisis: { ...stayed.postCrisis, publish: true } };
  const output = report(post);
  assert.equal(output.ending, "01_symbiotic_flower");
  assert.equal(output.decisions.routes.publish, true);
  assert.equal(output.decisions.routes.evacuate, false);
  assert.equal(post.crisis?.routes.publish, false);
});

test("H／T／R 及可選 D／M 的好結局門檻準確切分", () => {
  const state = finalDay("shutdown");
  for (const change of [{ H: 79 }, { T: 79 }, { R: 30 }]) {
    assert.equal(report({ ...state, patients: { ...state.patients, A: { ...good, ...change } } }).ending,
      "fallback_ordinary");
  }
  const capped = { ...policy, goodEndingMaxD: 59, goodEndingMaxM: 59 };
  for (const plan of ["shutdown", "evacuate"] as const) {
    const base = finalDay(plan);
    const expected = plan === "shutdown" ? "01_symbiotic_flower" : "06_dawn_gate";
    const ready = { ...base, evidence: { ...base.evidence, E5: true }, M: 59,
      patients: { ...base.patients, C: { ...good, D: 59 } } };
    assert.equal(report(ready, capped).ending, expected);
    for (const input of [
      { ...ready, M: 60 }, { ...ready, patients: { ...ready.patients, C: { ...good, D: 60 } } }
    ]) {
      assert.equal(report(input, capped).ending, "fallback_ordinary");
      assert.equal(report(input).ending, expected);
    }
  }
});

test("後日談分別判定三人，並列與優先模式不改變主結局", () => {
  const base = finalDay("shutdown");
  const state = { ...base, ...injure(base, "A"), patients: {
    A: { ...good, D: 60 }, B: { ...good, T: 59 }, C: modest
  } };
  const combined = report(state);
  assert.deepEqual(combined.epilogues, {
    A: ["long_term_care", "dependent_care", "autonomous_recovery"],
    B: ["estranged_recovery"], C: ["ongoing_treatment"]
  });
  const prioritized = report(state, { ...policy, epilogueOverlap: "priority" });
  assert.deepEqual(prioritized.epilogues.A, ["long_term_care"]);
  assert.equal(prioritized.ending, combined.ending);
});

test("危機已完成仍可未控制，依 Day 15 快照而非最終 R 或流程旗標", () => {
  const base = finalDay("shutdown");
  assert.ok(base.crisis?.outcome);
  const outcome = base.crisis.outcome;
  const low = { ...base, patients: { A: modest, B: modest, C: modest } };
  assert.equal(report(low).ending, "fallback_ordinary");
  const risky = { ...low, crisis: { ...base.crisis, outcome: { ...outcome, R: { ...outcome.R, A: 80 } } } };
  assert.equal(report(risky, { ...policy, uncontrolledCrisis: "residualRisk" }).ending, "04_withered_all");
  const injured = { ...low, ...injure(base, "A") };
  assert.equal(report(injured, { ...policy, uncontrolledCrisis: "residualRisk" }).ending, "fallback_ordinary");
  assert.equal(report(injured).ending, "04_withered_all");
});

test("最後 5 AP 可治療、整理證據與告別；模組沿用 AP 及容器代理限制", () => {
  const base = finalDay("shutdown");
  const treated = executeV2Action(base, { id: "gentleCompanion", patientId: "A" });
  const organized = executeV2FinalDayAction(treated, { id: "organizeEvidence" }, activities);
  assert.deepEqual(organized.evidence, treated.evidence);
  assert.throws(() => executeV2FinalDayAction(organized, { id: "organizeEvidence" }, activities), /已整理/);
  const said = executeV2FinalDayAction(organized, { id: "farewell", patientId: "B" }, activities);
  assert.deepEqual(said.patients, organized.patients);
  assert.deepEqual(said.visitedToday, ["A", "B"]);
  assert.equal(said.ap, 2);
  assert.throws(() => executeV2FinalDayAction(said, { id: "farewell", patientId: "B" }, activities), /已與/);
  assert.throws(() => executeV2FinalDayAction(spendV2AP(said, 2), { id: "farewell", patientId: "A" }, activities), /AP 不足/);
  assert.deepEqual(report(said).decisions.finalDay, { evidenceOrganized: true, farewells: ["B"] });
  const vessel = finalDay("vessel");
  assert.throws(() => executeV2FinalDayAction(vessel, { id: "farewell", patientId: "A" }, activities), /葉眠代理/);
  assert.deepEqual(executeV2FinalDayAction(vessel, { id: "farewell", patientId: "A" }, activities, { actor: "nurse" })
    .postCrisis.proxyCare, { day: 21, patients: ["A"] });
});

test("提交前置與夜間順序依設定，已結算時不重扣", () => {
  const state = finalDay("shutdown");
  const strict = { ...policy, requireEmptyAP: true };
  const night = { ...schedule, day21Night: "beforeReport" } as const;
  assert.throws(() => submitV2FinalReport(state, night, strict), /用完最後一天 AP/);
  assert.throws(() => submitV2FinalReport({ ...state, day: 20 }, schedule, policy), /第 21 天/);
  assert.throws(() => submitV2FinalReport({ ...state, crisis: undefined }, schedule, policy), /完整的危機/);
  const empty = spendV2AP(state, 5);
  const settled = settleV2Night(empty, night);
  const result = submitV2FinalReport(empty, night, strict);
  assert.equal(result.finalReport?.finalStats.patients.A.H, 76);
  assert.equal(result.finalReport?.finalStats.ap, 0);
  assert.deepEqual(result, submitV2FinalReport(settled, night, strict));
  assert.throws(() => submitV2FinalReport(settled, schedule, strict), /不能改為略過/);
  assert.equal(state.patients.A.H, 80);
});

test("重複提交原樣回傳，已鎖定後所有有效的末日操作均被拒絕", () => {
  const state = finalDay("shutdown");
  const finished = submitV2FinalReport(state, schedule, policy);
  const before = structuredClone(finished);
  assert.equal(submitV2FinalReport(finished, { ...schedule, day21Night: "beforeReport" },
    { ...policy, requireEmptyAP: true }), finished);
  for (const action of [
    () => executeV2Action(finished, { id: "coPlan", patientId: "A" }),
    () => executeV2FinalDayAction(finished, { id: "organizeEvidence" }, activities),
    () => spendV2AP(finished, 0),
    () => applyV2NumericEffect(finished, { M: -10 }),
    () => recordV2Visit(finished, "A"),
    () => recordV2FreeDialogue(finished, "A", schedule),
    () => recordV2Care(finished, ["A"], { actor: "nurse" }),
    () => advanceV2Day(finished, schedule),
    () => settleV2Night(finished, { ...schedule, day21Night: "beforeReport" })
  ]) assert.throws(action, /遊戲狀態已鎖定/);
  assert.throws(() => exposeV2PrologueTape(finished), /無法觸發/);
  assert.throws(() => resolveV2MotherPlant(finished, "vessel"), /危機階段/);
  assert.deepEqual(finished, before);
});
