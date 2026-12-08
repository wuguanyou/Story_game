import { CORES, PATIENTS, type CandidateRules, type EndingRules } from "./V21CandidateEngine.js";

// 合成測試資料，不是評分組核定的正式規則或數值。
export function fixture(): CandidateRules {
  const actions = {
    rationalAnalysis: { default: { H: 10, T: -2, R: -5 } },
    gentleCompanion: { default: { H: 2, T: 10, R: -5 } },
    forcedPruning: { default: { H: 18, T: -12, R: 8 } },
    coPlan: { default: { H: 7, T: 7, R: -8 } },
    listenMemory: { default: { H: 3, T: 12, R: -6 } }
  };
  const steps = [{ id: "daily", choices: { next: { effects: {} } } }];
  return {
    initial: { A: { H: 40, T: 40, R: 40 }, B: { H: 40, T: 40, R: 40 }, C: { H: 40, T: 40, R: 40 } },
    actionChoices: { A: actions, B: actions, C: actions },
    mainSteps: { 1: steps, 2: steps, 3: steps, 4: steps, 5: steps, 6: steps, 7: steps },
    coreChoices: {
      K1: { success: { cost: 1, grantsCore: true, effects: {}, countsAsVisit: true }, fail: { cost: 1, grantsCore: false, effects: {}, countsAsVisit: false } },
      K2: { success: { cost: 1, grantsCore: true, effects: {}, countsAsVisit: true } },
      K3: { success: { cost: 1, grantsCore: true, effects: {}, countsAsVisit: true } }
    },
    failedCoreCanRetry: false,
    neglect: { H: -4, T: -3, R: 8 },
    remainingAP: "allow", finalRemainingAP: "allow",
    crisisNight: "skip", finalNight: "apply", rescueCountsAsVisit: true,
    rescueChoices: {
      A: { ordinary: { requiresCore: false, delta: {} }, special: { requiresCore: true, delta: { R: -20 } } },
      B: { ordinary: { requiresCore: false, delta: {} }, special: { requiresCore: true, delta: { R: -20 } } },
      C: { ordinary: { requiresCore: false, delta: {} }, special: { requiresCore: true, delta: { R: -20 } } }
    },
    motherEffects: { support: {}, shutdown: {} }
  };
}

export const syntheticEndings: EndingRules = {
  good: state => CORES.every(core => state.cores[core]),
  bad: state => PATIENTS.some(patient => state.patients[patient].R === 100),
  overlap: "bad"
};

