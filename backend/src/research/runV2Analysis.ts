import {
  EARLY_ADVANCE_ASSUMPTIONS,
  NO_BALANCE_PATCH,
  STRICT_BASELINE_ASSUMPTIONS,
  runV2Simulation,
  type SimulationResult,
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

function summarize(res: SimulationResult) {
  const { patients, M, W, evidence, cores, L, irreversible, totalApSpent, transferUseCount, overPromiseUseCount, proTreatmentUseCount } = res.finalState;
  const fmt = (id: "A" | "B" | "C") =>
    `${patients[id].H}/${patients[id].T}/${patients[id].R}/${patients[id].D}${irreversible[id] ? "*" : ""}`;
  return {
    scenario: res.name,
    ending: res.ending,
    apSpent: totalApSpent,
    apUnused: res.apUnusedTotal,
    neglects: res.nightNeglectCount,
    A_HTRD: fmt("A"),
    B_HTRD: fmt("B"),
    C_HTRD: fmt("C"),
    M,
    W,
    E: Object.entries(evidence).filter(([, v]) => v).map(([k]) => k).join(",") || "-",
    K: Object.entries(cores).filter(([, v]) => v).map(([k]) => k).join(",") || "-",
    L,
    uses: `pro=${proTreatmentUseCount},xfer=${transferUseCount},over=${overPromiseUseCount}`,
    epilogues: {
      A: res.personalEpilogues.A.join("+"),
      B: res.personalEpilogues.B.join("+"),
      C: res.personalEpilogues.C.join("+")
    }
  };
}

console.log("=== 1. FULL DAILY AP (requireFullApSpendToAdvanceDay=true, 95 AP Days 1-20) ===");
const fullApResults = [
  runV2Simulation(buildDawnGatePlan({ fullDailyAp: true }), STRICT_BASELINE_ASSUMPTIONS),
  runV2Simulation(buildDawnGatePlan({ prologue: "photo_only", fullDailyAp: true, name: "06 破曉之門（序章只帶照片補 E1）" }), STRICT_BASELINE_ASSUMPTIONS),
  runV2Simulation(buildSymbioticFlowerPlan({ fullDailyAp: true }), STRICT_BASELINE_ASSUMPTIONS),
  runV2Simulation(buildWhiteGardenPlan({ fullDailyAp: true }), STRICT_BASELINE_ASSUMPTIONS),
  runV2Simulation(buildWitheredAllPlan({ fullDailyAp: true }), STRICT_BASELINE_ASSUMPTIONS),
  runV2Simulation(buildEntangledPlan({ fullDailyAp: true }), STRICT_BASELINE_ASSUMPTIONS),
  runV2Simulation(buildSterileBySupportPlan({ fullDailyAp: true }), STRICT_BASELINE_ASSUMPTIONS),
  runV2Simulation(buildSterileByHighHLowTPlan({ fullDailyAp: true }), STRICT_BASELINE_ASSUMPTIONS),
  runV2Simulation(buildFallbackOrdinaryPlan({ fullDailyAp: true }), STRICT_BASELINE_ASSUMPTIONS)
];
console.log(JSON.stringify(fullApResults.map(summarize), null, 2));

console.log("\n=== 2. EARLY ADVANCE ALLOWED (requireFullApSpendToAdvanceDay=false, Sample Reachable AP) ===");
const earlyResults = [
  runV2Simulation(buildDawnGatePlan({ fullDailyAp: false }), EARLY_ADVANCE_ASSUMPTIONS),
  runV2Simulation(buildDawnGatePlan({ prologue: "photo_only", fullDailyAp: false, name: "06 破曉之門（序章只帶照片補 E1）" }), EARLY_ADVANCE_ASSUMPTIONS),
  runV2Simulation(buildSymbioticFlowerPlan({ fullDailyAp: false }), EARLY_ADVANCE_ASSUMPTIONS),
  runV2Simulation(buildWhiteGardenPlan({ fullDailyAp: false }), EARLY_ADVANCE_ASSUMPTIONS),
  runV2Simulation(buildWitheredAllPlan({ fullDailyAp: false }), EARLY_ADVANCE_ASSUMPTIONS),
  runV2Simulation(buildEntangledPlan({ fullDailyAp: false }), EARLY_ADVANCE_ASSUMPTIONS),
  runV2Simulation(buildSterileBySupportPlan({ fullDailyAp: false }), EARLY_ADVANCE_ASSUMPTIONS),
  runV2Simulation(buildSterileByHighHLowTPlan({ fullDailyAp: false }), EARLY_ADVANCE_ASSUMPTIONS),
  runV2Simulation(buildFallbackOrdinaryPlan({ fullDailyAp: false }), EARLY_ADVANCE_ASSUMPTIONS)
];
console.log(JSON.stringify(earlyResults.map(summarize), null, 2));

console.log("\n=== 3. CRISIS TIMING DIVERGENCE (before_mother vs after_mother) ===");
const divPlan = buildCrisisTimingDivergencePlan();
const divBefore = runV2Simulation(divPlan, { ...EARLY_ADVANCE_ASSUMPTIONS, forcedPruningTriggersWarning: false, crisisInjuryCheckTiming: "before_mother" });
const divAfter = runV2Simulation(divPlan, { ...EARLY_ADVANCE_ASSUMPTIONS, forcedPruningTriggersWarning: false, crisisInjuryCheckTiming: "after_mother" });
console.log(JSON.stringify({
  before_mother: { ending: divBefore.ending, irreversible: divBefore.finalState.irreversible, snapshot: divBefore.crisisSnapshot },
  after_mother: { ending: divAfter.ending, irreversible: divAfter.finalState.irreversible, snapshot: divAfter.crisisSnapshot }
}, null, 2));

console.log("\n=== 4. CANDIDATE BALANCE PATCHES COMPARISON ===");
const combinedPatch: V2BalancePatch = {
  listenMemoryMinTrust: 20,
  proTreatmentMaxPerPatientPerDay: 1,
  goodEndingMaxD: 59,
  goodEndingMaxM: 59,
  disableTransferAfterEvacuate: true
};
const patchSummary = {
  normalDawnGate_combinedPatch: summarize(
    runV2Simulation(buildDawnGatePlan({ fullDailyAp: true, respectListenTrust20: true }), {
      ...STRICT_BASELINE_ASSUMPTIONS,
      balancePatch: combinedPatch
    })
  ),
  normalSymbiotic_combinedPatch: summarize(
    runV2Simulation(buildDawnGatePlan({ fullDailyAp: true, respectListenTrust20: true, motherPlan: "shutdown", name: "01 共生之花（全四項平衡方案）" }), {
      ...STRICT_BASELINE_ASSUMPTIONS,
      balancePatch: combinedPatch
    })
  ),
  overPromiseExploit_noPatch: summarize(runV2Simulation(buildOverPromiseExploitPlan({ fullDailyAp: false }), EARLY_ADVANCE_ASSUMPTIONS)),
  overPromiseExploit_dmPatch: summarize(
    runV2Simulation(buildOverPromiseExploitPlan({ fullDailyAp: false }), {
      ...EARLY_ADVANCE_ASSUMPTIONS,
      balancePatch: { ...NO_BALANCE_PATCH, goodEndingMaxD: 59, goodEndingMaxM: 59 }
    })
  ),
  transferExploit_noPatch: summarize(runV2Simulation(buildTransferPostCrisisExploitPlan({ fullDailyAp: false }), EARLY_ADVANCE_ASSUMPTIONS)),
  transferExploit_dmPatch: summarize(
    runV2Simulation(buildTransferPostCrisisExploitPlan({ fullDailyAp: false }), {
      ...EARLY_ADVANCE_ASSUMPTIONS,
      balancePatch: { ...NO_BALANCE_PATCH, goodEndingMaxD: 59, goodEndingMaxM: 59 }
    })
  ),
  freeDialogue_strict: summarize(runV2Simulation(buildFreeDialogueVisitTestPlan(), { ...EARLY_ADVANCE_ASSUMPTIONS, freeDialogueCountsAsVisit: false })),
  freeDialogue_permissive: summarize(runV2Simulation(buildFreeDialogueVisitTestPlan(), { ...EARLY_ADVANCE_ASSUMPTIONS, freeDialogueCountsAsVisit: true }))
};
console.log(JSON.stringify(patchSummary, null, 2));
