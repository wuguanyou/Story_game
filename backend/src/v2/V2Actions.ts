import type { V2NumericEffect, V2PatientDelta } from "./V2GameState.js";

export interface V2ActionDefinition {
  readonly apCost: 1;
  readonly patientDelta: V2PatientDelta;
  readonly globalDelta?: Readonly<Pick<V2NumericEffect, "M" | "W">>;
  readonly warningOnViolation?: 1;
  readonly prerequisites?: { readonly records?: true; readonly minTrust?: number; readonly transferDevice?: true };
}

// 企劃的成本、效果與前置資料。何時可用由未來的行動流程判斷。
export const V2_ACTIONS = {
  rationalAnalysis: { apCost: 1, patientDelta: { H: 10, T: -2, R: -5 } },
  gentleCompanion: { apCost: 1, patientDelta: { H: 2, T: 10, R: -5 } },
  forcedPruning: { apCost: 1, patientDelta: { H: 18, T: -12, R: 8 }, warningOnViolation: 1 },
  coPlan: { apCost: 1, patientDelta: { H: 7, T: 7, R: -8 } },
  listenMemory: { apCost: 1, patientDelta: { H: 3, T: 12, R: -6 } },
  professionalTreatment: {
    apCost: 1,
    patientDelta: { H: 15, T: 3, R: -10 },
    prerequisites: { records: true, minTrust: 25 }
  },
  overpromise: { apCost: 1, patientDelta: { H: 0, T: 15, R: 5, D: 20 } },
  transferTherapy: {
    apCost: 1,
    patientDelta: { H: 22, T: -5, R: -15 },
    globalDelta: { M: 15 },
    prerequisites: { transferDevice: true }
  },
  independentPractice: { apCost: 1, patientDelta: { H: 5, T: 5, R: -6, D: -15 } }
} as const satisfies Record<string, V2ActionDefinition>;
