// V2 整合驗收路線。每條路線從序章開始，透過正式模組逐步重播到第 21 天。
// 人格計分使用驗收暫定映射（見 persona），正式選項映射仍待劇情組交付。
import type { PatientId } from "../game/GameState.js";
import type { V2PersonaMapping, V2Route, V2Step } from "./V2Playthrough.js";

type Patient = PatientId;
const baseAct = (id: Exclude<Extract<V2Step, { do: "act" }>["id"], "forcedPruning">, p: Patient, extra: Partial<V2Step> = {}): V2Step =>
  ({ do: "act", id, p, ...extra }) as V2Step;
const act = baseAct;
const nurse = { actor: "nurse" } as const;

// 驗收暫定映射：讓人格在第 15 天鎖定為 ISFJ（安全庇護：單體 T+15 R−15）。
const isfj: readonly V2PersonaMapping[] = [
  { choiceId: "accept-rules", weight: "ordinary", scores: { I: 1, S: 1, F: 1, J: 1 } },
  { choiceId: "day2-co-plan", weight: "major", scores: { F: 2, J: 2 } },
  { choiceId: "day3-promise", weight: "ordinary", scores: { I: 1, S: 1 } }
];

/** 共用的第 1～14 天療程：取得 E1–E4、L、K1–K3、隔離與外援預約，並每天探訪三人。 */
function fullPreparation(options: { persona?: boolean; prologue?: "keepTape" | "photoOnly" } = {}): Record<number, V2Step[]> {
  const persona = (index: number) => (options.persona ? { persona: isfj[index] } : {});
  const prologue = options.prologue ?? "keepTape";
  return {
    1: [
      { do: "early", req: { id: "prologue", choice: prologue } },
      { do: "early", req: { id: "day1", choice: "acceptRules" }, ...persona(0) },
      act("listenMemory", "A"), act("listenMemory", "B"), act("listenMemory", "C"),
      act("listenMemory", "A"), act("listenMemory", "C")
    ],
    2: [
      { do: "early", req: { id: "day2", choice: "coPlan" }, ...persona(1) },
      act("coPlan", "B"), act("listenMemory", "C"), act("listenMemory", "A"), act("listenMemory", "C")
    ],
    3: [
      { do: "early", req: { id: "day3", choice: "promise" }, ...persona(2) },
      act("coPlan", "A"), act("coPlan", "C"), act("coPlan", "A"), act("coPlan", "C")
    ],
    4: [
      { do: "early", req: { id: "day4", choice: "negotiateRecords" } },
      act("professionalTreatment", "B"), act("professionalTreatment", "A"),
      act("professionalTreatment", "C"), act("coPlan", "C")
    ],
    5: [
      { do: "early", req: { id: "day5", choice: "returnPhoto" } },
      act("professionalTreatment", "A"), act("professionalTreatment", "B"),
      act("professionalTreatment", "C"), act("coPlan", "A")
    ],
    6: [
      { do: "early", req: { id: "day6", choice: "practice" } },
      act("professionalTreatment", "A"), act("professionalTreatment", "C"),
      act("coPlan", "B"), act("coPlan", "C")
    ],
    7: [
      { do: "early", req: { id: "day7", choice: "noteCode" } },
      ...(prologue === "photoOnly" ? [{ do: "early", req: { id: "backupE1", choice: "backup" } } as V2Step] : []),
      act("listenMemory", "A"), act("professionalTreatment", "B"), act("listenMemory", "C"),
      ...(prologue === "photoOnly" ? [] : [act("coPlan", "C")])
    ],
    8: [
      { do: "mid", req: { id: "day8", choice: "chooseDisclosure" } },
      act("professionalTreatment", "B"), act("professionalTreatment", "C"),
      act("coPlan", "A"), act("coPlan", "C")
    ],
    9: [
      { do: "mid", req: { id: "day9", choice: "alone" } },
      act("professionalTreatment", "A"), act("professionalTreatment", "C"),
      act("coPlan", "B"), act("coPlan", "C")
    ],
    10: [
      { do: "mid", req: { id: "day10", choice: "writeLetter" } },
      act("professionalTreatment", "A"), act("professionalTreatment", "B"),
      act("coPlan", "C"), act("coPlan", "A")
    ],
    11: [
      { do: "mid", req: { id: "day11", choice: "tracePower" } },
      act("coPlan", "A"), act("coPlan", "B"), act("coPlan", "C"), act("independentPractice", "B")
    ],
    12: [
      { do: "mid", req: { id: "day12", choice: "askTestimony" } },
      act("coPlan", "A"), act("coPlan", "B"), act("coPlan", "C"),
      act("independentPractice", "A"), act("coPlan", "C")
    ],
    13: [
      { do: "mid", req: { id: "day13", choice: "backupE4" } },
      act("coPlan", "A"), act("coPlan", "B"), act("coPlan", "C"), act("coPlan", "C")
    ],
    14: [
      { do: "mid", req: { id: "prepareIsolation" } },
      { do: "mid", req: { id: "bookBackup" } },
      act("coPlan", "A"), act("coPlan", "B"), act("coPlan", "C")
    ]
  };
}

const coreRescues: V2Step[] = [
  { do: "rescue", req: { patientId: "A", choice: "openWithConsent" } },
  { do: "rescue", req: { patientId: "B", choice: "releaseIndependently" } },
  { do: "rescue", req: { patientId: "C", choice: "returnPhoto" } }
];

/** 危機後第 16～21 天的照護。容器路線由葉眠代理（actor: nurse），其餘由主角親自照護。 */
function aftercare(options: { evidence: boolean; proxy?: boolean }): Record<number, V2Step[]> {
  const by = options.proxy ? nurse : {};
  const act = (id: Parameters<typeof baseAct>[0], p: Patient) => baseAct(id, p, by);
  return {
    16: [
      { do: "post", req: { id: "day16", choice: "treatInjured", patientId: "C" }, ...by },
      act("professionalTreatment", "A"), act("professionalTreatment", "B"),
      act("coPlan", "C"), act("coPlan", "A")
    ],
    17: [
      { do: "post", req: { id: "day17", choice: "groupActivity" }, ...by },
      act("professionalTreatment", "A"), act("professionalTreatment", "B"),
      act("professionalTreatment", "C"), act("coPlan", "C")
    ],
    18: [
      { do: "post", req: options.evidence ? { id: "day18", choice: "releaseRecording" } : { id: "day18", choice: "exchangeResources" } },
      act("professionalTreatment", "A"), act("professionalTreatment", "B"),
      act("professionalTreatment", "C"), act("coPlan", "A"), act("coPlan", "C")
    ],
    19: [
      { do: "post", req: { id: "day19", choice: "planFuture", patientId: "B" }, ...by },
      act("professionalTreatment", "A"), act("professionalTreatment", "C"),
      act("coPlan", "B"), act("coPlan", "C")
    ],
    20: [
      { do: "post", req: { id: "day20", choice: "farewell", patientId: "A" }, ...by },
      act("professionalTreatment", "B"), act("professionalTreatment", "C"),
      act("coPlan", "A"), act("coPlan", "C")
    ],
    21: [
      { do: "final", action: { id: "organizeEvidence" } },
      { do: "final", action: { id: "farewell", patientId: "A" }, ...by },
      { do: "final", action: { id: "farewell", patientId: "B" }, ...by },
      { do: "final", action: { id: "farewell", patientId: "C" }, ...by },
      act("coPlan", "C")
    ]
  };
}

/** 06 破曉之門：公開並疏散，E1–E5、L、K1–K3，三人高 H/T、低 R。不使用人格技能。 */
export const dawnGateRoute: V2Route = {
  name: "06 破曉之門",
  days: { ...fullPreparation(), 15: [...coreRescues, { do: "mother", plan: "evacuate" }], ...aftercare({ evidence: true }) }
};

/** 01 共生之花：同樣的療程，改為關閉裝置。使用 ISFJ 人格技能。 */
export const symbioticFlowerRoute: V2Route = {
  name: "01 共生之花（使用人格技能）",
  days: {
    ...fullPreparation({ persona: true }),
    15: [...coreRescues, { do: "skill", target: "C" }, { do: "mother", plan: "shutdown" }],
    ...aftercare({ evidence: false })
  }
};

/** 05 白色花園：成為容器（E2＋E4），K1–K3、無不可逆傷害。危機後病房照護全部由葉眠代理。 */
export const whiteGardenRoute: V2Route = {
  name: "05 白色花園（容器＋代理照護）",
  days: { ...fullPreparation(), 15: [...coreRescues, { do: "mother", plan: "vessel" }], ...aftercare({ evidence: true, proxy: true }) }
};

/** 只照顧 A、B，整局不探訪赤野（C）。用於 04 枯萎殆盡。 */
function neglectC(): Record<number, V2Step[]> {
  const days: Record<number, V2Step[]> = {};
  for (let day = 1; day <= 21; day++) {
    if (day === 15) continue;
    days[day] = [act("coPlan", "A"), act("coPlan", "B"), act("listenMemory", "A"), act("listenMemory", "B"), act("coPlan", "A")];
  }
  days[1] = [{ do: "early", req: { id: "prologue", choice: "photoOnly" } }, ...days[1]];
  return days;
}

/** 04 枯萎殆盡：赤野整局未受探訪，R 累積至 100。救援與母株方案都不需要證據或核心。 */
export const witheredAllRoute: V2Route = {
  name: "04 枯萎殆盡（長期忽略）",
  days: {
    ...neglectC(),
    15: [
      { do: "rescue", req: { patientId: "A", choice: "wait" } },
      { do: "rescue", req: { patientId: "B", choice: "acceptClinging" } },
      { do: "rescue", req: { patientId: "C", choice: "sedate" } },
      { do: "mother", plan: "shutdown" }
    ]
  }
};

/** 每天探訪三人的基本照護。主行動交給 lead，其餘用溫柔陪伴補探訪。 */
function routine(lead: (day: number) => V2Step[]): Record<number, V2Step[]> {
  const days: Record<number, V2Step[]> = {};
  for (let day = 1; day <= 21; day++) {
    if (day === 15) continue;
    days[day] = lead(day);
  }
  return days;
}

/** 03 互相纏繞：夏藤（B）被過度承諾與依附救援綁住，T 高、H 低、D 高，第 20 天申請留院。 */
export const entangledRoute: V2Route = {
  name: "03 互相纏繞（依附＋Stay）",
  days: {
    ...routine(day => [
      act("overpromise", "B"), act("coPlan", "A"), act("coPlan", "C"),
      // 定期降低夏藤的 R，讓本路線驗證依附結局，而非先命中傷害結局。
      day % 3 === 2 ? act("coPlan", "B") : act("listenMemory", "A"),
      act("listenMemory", "C")
    ]),
    1: [
      { do: "early", req: { id: "prologue", choice: "photoOnly" } },
      act("overpromise", "B"), act("coPlan", "A"), act("coPlan", "C"), act("listenMemory", "A"), act("listenMemory", "C")
    ],
    3: [
      { do: "early", req: { id: "day3", choice: "alwaysStay" } },
      act("coPlan", "A"), act("coPlan", "C"), act("listenMemory", "A"), act("listenMemory", "C")
    ],
    15: [
      { do: "rescue", req: { patientId: "A", choice: "wait" } },
      { do: "rescue", req: { patientId: "B", choice: "acceptClinging" } },
      { do: "rescue", req: { patientId: "C", choice: "accompany" } },
      { do: "mother", plan: "shutdown" }
    ],
    19: [
      { do: "post", req: { id: "day19", choice: "alwaysStay", patientId: "B" } },
      act("coPlan", "A"), act("coPlan", "C"), act("listenMemory", "A"), act("listenMemory", "C")
    ],
    20: [
      { do: "post", req: { id: "day20", choice: "applyStay" } },
      act("gentleCompanion", "B"), act("coPlan", "A"), act("coPlan", "C"), act("listenMemory", "A"), act("listenMemory", "C")
    ],
    21: [act("gentleCompanion", "B"), act("coPlan", "A"), act("coPlan", "C"), act("listenMemory", "A"), act("listenMemory", "C")]
  }
};

/** 02 無菌溫室：每天探訪三人，第 15 天選擇支持實驗（Support）。 */
export const sterileGreenhouseRoute: V2Route = {
  name: "02 無菌溫室（支持實驗）",
  days: {
    ...routine(() => [act("coPlan", "A"), act("coPlan", "B"), act("coPlan", "C"), act("listenMemory", "A"), act("listenMemory", "C")]),
    15: [
      { do: "rescue", req: { patientId: "A", choice: "wait" } },
      { do: "rescue", req: { patientId: "B", choice: "cutVine" } },
      { do: "rescue", req: { patientId: "C", choice: "accompany" } },
      { do: "mother", plan: "support" }
    ]
  }
};

/** 普通後備：每天探訪三人但只做陪伴類行動，未取得核心，第 15 天關閉裝置。 */
export const ordinaryFallbackRoute: V2Route = {
  name: "普通後備（關閉裝置、未完成核心）",
  days: {
    ...routine(() => [act("gentleCompanion", "A"), act("gentleCompanion", "B"), act("gentleCompanion", "C"), act("listenMemory", "A"), act("listenMemory", "C")]),
    15: [
      { do: "rescue", req: { patientId: "A", choice: "wait" } },
      { do: "rescue", req: { patientId: "B", choice: "acceptClinging" } },
      { do: "rescue", req: { patientId: "C", choice: "accompany" } },
      { do: "mother", plan: "shutdown" }
    ]
  }
};

/**
 * 候選設定對照路線：接受設備、用轉移療法把 M 推到 95，第 9～14 天不探訪沈霧（A），
 * 使危機入場後 A 的 R≥80 且 M≥90。母株方案為疏散。用來比較 injuryTiming 與 entryClamping。
 */
export const crisisTimingRoute: V2Route = {
  name: "危機傷害時點對照（高 M、A 高 R、疏散）",
  days: {
    ...fullPreparation(),
    4: [
      { do: "early", req: { id: "day4", choice: "acceptDevice" } },
      act("coPlan", "A"), act("coPlan", "B"), act("coPlan", "C"), act("listenMemory", "C"), act("coPlan", "C")
    ],
    5: [
      { do: "early", req: { id: "day5", choice: "returnPhoto" } },
      act("coPlan", "A"), act("coPlan", "B"), act("listenMemory", "C"), act("coPlan", "C")
    ],
    6: [
      { do: "early", req: { id: "day6", choice: "practice" } },
      act("coPlan", "A"), act("coPlan", "C"), act("coPlan", "B"), act("coPlan", "C")
    ],
    7: [
      { do: "early", req: { id: "day7", choice: "noteCode" } },
      act("listenMemory", "A"), act("coPlan", "B"), act("listenMemory", "C"), act("coPlan", "C")
    ],
    8: [
      { do: "mid", req: { id: "day8", choice: "chooseDisclosure" } },
      act("coPlan", "B"), act("coPlan", "C"), act("coPlan", "B"), act("coPlan", "C")
    ],
    9: [
      { do: "mid", req: { id: "day9", choice: "alone" } },
      act("transferTherapy", "B"), act("transferTherapy", "C"), act("coPlan", "C"), act("coPlan", "B")
    ],
    10: [
      { do: "mid", req: { id: "day10", choice: "writeLetter" } },
      act("transferTherapy", "C"), act("coPlan", "B"), act("coPlan", "C"), act("coPlan", "B")
    ],
    11: [
      { do: "mid", req: { id: "day11", choice: "tracePower" } },
      act("coPlan", "B"), act("coPlan", "C"), act("independentPractice", "B"), act("coPlan", "C")
    ],
    12: [
      { do: "mid", req: { id: "day12", choice: "askTestimony" } },
      act("coPlan", "B"), act("coPlan", "C"), act("coPlan", "B"), act("coPlan", "C"), act("coPlan", "C")
    ],
    13: [
      { do: "mid", req: { id: "day13", choice: "backupE4" } },
      act("transferTherapy", "B"), act("coPlan", "C"), act("coPlan", "B"), act("coPlan", "C")
    ],
    14: [
      { do: "mid", req: { id: "prepareIsolation" } },
      { do: "mid", req: { id: "bookBackup" } },
      act("transferTherapy", "C"), act("coPlan", "B"), act("coPlan", "C")
    ],
    15: [
      { do: "rescue", req: { patientId: "A", choice: "wait" } },
      { do: "rescue", req: { patientId: "B", choice: "releaseIndependently" } },
      { do: "rescue", req: { patientId: "C", choice: "returnPhoto" } },
      { do: "mother", plan: "evacuate" }
    ],
    16: [
      { do: "post", req: { id: "day16", choice: "repairEquipment" } },
      act("coPlan", "A"), act("transferTherapy", "A"), act("coPlan", "B"), act("coPlan", "C")
    ],
    17: [
      { do: "post", req: { id: "day17", choice: "groupActivity" } },
      act("coPlan", "A"), act("coPlan", "A"), act("coPlan", "B"), act("coPlan", "C")
    ],
    18: [
      { do: "post", req: { id: "day18", choice: "releaseRecording" } },
      act("coPlan", "A"), act("coPlan", "A"), act("coPlan", "B"), act("coPlan", "C"), act("coPlan", "A")
    ],
    19: [
      { do: "post", req: { id: "day19", choice: "planFuture", patientId: "A" } },
      act("coPlan", "A"), act("coPlan", "B"), act("coPlan", "C"), act("coPlan", "A")
    ],
    20: [
      { do: "post", req: { id: "day20", choice: "farewell", patientId: "B" } },
      act("coPlan", "A"), act("coPlan", "A"), act("coPlan", "C"), act("coPlan", "C")
    ],
    21: [
      { do: "final", action: { id: "organizeEvidence" } },
      act("coPlan", "A"), act("coPlan", "B"), act("coPlan", "C"), act("coPlan", "A")
    ]
  }
};
