import {
  STRICT_BASELINE_ASSUMPTIONS,
  runV2Simulation,
  type SimulationResult,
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

const mainScenarios = [
  runV2Simulation(buildDawnGatePlan()),
  runV2Simulation(buildDawnGatePlan({ prologue: "photo_only", name: "06 破曉之門（序章只帶照片補 E1）" })),
  runV2Simulation(buildSymbioticFlowerPlan()),
  runV2Simulation(buildWhiteGardenPlan()),
  runV2Simulation(buildWitheredAllPlan()),
  runV2Simulation(buildEntangledPlan()),
  runV2Simulation(buildSterileBySupportPlan()),
  runV2Simulation(buildSterileByHighHLowTPlan()),
  runV2Simulation(buildFallbackOrdinaryPlan())
];

console.log("=== MAIN ENDINGS (STRICT BASELINE) ===");
console.log(JSON.stringify(mainScenarios.map(summarize), null, 2));

const exploitScenarios = [
  runV2Simulation(buildOverPromiseExploitPlan()),
  runV2Simulation(buildTransferPostCrisisExploitPlan()),
  runV2Simulation(buildFreeDialogueVisitTestPlan(), { ...STRICT_BASELINE_ASSUMPTIONS, freeDialogueCountsAsVisit: false }),
  runV2Simulation(buildFreeDialogueVisitTestPlan(), { ...STRICT_BASELINE_ASSUMPTIONS, freeDialogueCountsAsVisit: true })
];

console.log("\n=== EXPLOIT STRESS TESTS ===");
console.log(JSON.stringify(exploitScenarios.map(summarize), null, 2));

// 假設敏感度對照：破曉之門在不同假設下的表現
const assumptionVariants: Array<{ label: string; assumptions: V2Assumptions }> = [
  { label: "A_嚴格基準（事件耗AP、事件算探訪）", assumptions: STRICT_BASELINE_ASSUMPTIONS },
  {
    label: "B_更嚴格（事件耗AP且不算探訪）",
    assumptions: { ...STRICT_BASELINE_ASSUMPTIONS, patientEventCountsAsVisit: false }
  },
  {
    label: "C_事件免費（僅額外補做與通用行動耗AP）",
    assumptions: { ...STRICT_BASELINE_ASSUMPTIONS, treatmentInvestigationEventCostsAp: false }
  },
  {
    label: "D_第21天亦結算夜間",
    assumptions: { ...STRICT_BASELINE_ASSUMPTIONS, settleNightOnDay21: true }
  }
];

console.log("\n=== ASSUMPTION SENSITIVITY (DAWN GATE PLAN) ===");
console.log(
  JSON.stringify(
    assumptionVariants.map(({ label, assumptions }) => ({
      variant: label,
      ...summarize(runV2Simulation(buildDawnGatePlan({ name: label }), assumptions))
    })),
    null,
    2
  )
);
