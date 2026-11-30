import type { DayAction, SimulationPlan } from "./v2Simulator.js";

const visitAllCoPlan: DayAction[] = [
  { kind: "universal", patient: "A", action: "co_plan" },
  { kind: "universal", patient: "B", action: "co_plan" },
  { kind: "universal", patient: "C", action: "co_plan" }
];

const apCostOf = (action: DayAction): number => {
  switch (action.kind) {
    case "universal":
    case "backup_e1_day07":
    case "makeup_core":
    case "backup_e3_day13":
    case "prep_isolation_day14":
    case "event_day02":
    case "event_day03":
    case "event_day05":
    case "event_day06":
    case "event_day07":
    case "event_day08":
    case "event_day10":
    case "event_day11":
    case "event_day13":
    case "event_day16":
    case "event_day17":
    case "event_day19":
      return 1;
    case "event_day04":
      return action.choice === "negotiate_records" ? 1 : 0;
    case "event_day09":
      return action.choice === "stay_all_day" ? 3 : 1;
    case "event_day20":
      return action.choice === "farewell" ? 1 : 0;
    default:
      return 0;
  }
};

/**
 * 將允許提前換日的精簡劇本補滿至每日 5 AP（第 1～14、16～20 天），
 * 以同時支援「用完 AP 才換日」與「允許提前換日」雙口徑對照。
 */
export function fillPlanToFullDailyAp(
  plan: SimulationPlan,
  filler: (day: number, slotIndex: number) => DayAction,
  options?: { includeDay21?: boolean; name?: string }
): SimulationPlan {
  const days: SimulationPlan["days"] = {};
  const maxDay = options?.includeDay21 ? 21 : 20;
  for (let day = 1; day <= 21; day++) {
    if (day === 15) continue;
    const base = [...(plan.days[day] ?? [])];
    if (day <= maxDay) {
      let spent = base.reduce((sum, a) => sum + apCostOf(a), 0);
      let slot = 0;
      while (spent < 5) {
        const extra = filler(day, slot++);
        base.push(extra);
        spent += apCostOf(extra);
      }
    }
    days[day] = base;
  }
  return { ...plan, name: options?.name ?? plan.name, days };
}

/**
 * 結局 06：破曉之門（允許提前換日之精簡版；搭配 fillPlanToFullDailyAp 可轉為滿額 AP 版）
 * 不使用任何 MBTI 技能；全程遵守單次每日事件與 W<3 地下室門檻。
 */
export function buildDawnGatePlan(options?: {
  prologue?: "keep_tape" | "photo_only";
  motherPlan?: "evacuate" | "shutdown";
  name?: string;
  respectListenTrust20?: boolean;
  fullDailyAp?: boolean;
}): SimulationPlan {
  const prologue = options?.prologue ?? "keep_tape";
  const motherPlan = options?.motherPlan ?? "evacuate";
  const respectTrust20 = options?.respectListenTrust20 ?? false;
  const day7Actions: DayAction[] = [
    { kind: "event_day07", choice: "note_code_e2" },
    ...(prologue === "photo_only" ? [{ kind: "backup_e1_day07" } as const] : []),
    { kind: "universal", patient: "A", action: "listen_memory" },
    { kind: "universal", patient: "B", action: "pro_treatment" },
    { kind: "universal", patient: "C", action: "listen_memory" }
  ];

  // 若啟用「聆聽回憶需 T>=20」平衡方案，第 1 天先對 A(T=10) 與 C(T=5) 用溫柔陪伴補信任
  const day1Actions: DayAction[] = respectTrust20
    ? [
        { kind: "event_day01", choice: "accept_rules" },
        { kind: "universal", patient: "A", action: "gentle_company" }, // A.T: 10->20
        { kind: "universal", patient: "B", action: "listen_memory" },  // B.T: 30->42
        { kind: "universal", patient: "C", action: "gentle_company" }, // C.T: 5->15
        { kind: "universal", patient: "C", action: "gentle_company" }, // C.T: 15->25
        { kind: "universal", patient: "A", action: "listen_memory" }   // A.T: 20->32
      ]
    : [
        { kind: "event_day01", choice: "accept_rules" },
        { kind: "universal", patient: "A", action: "listen_memory" },
        { kind: "universal", patient: "B", action: "listen_memory" },
        { kind: "universal", patient: "C", action: "listen_memory" },
        { kind: "universal", patient: "A", action: "listen_memory" },
        { kind: "universal", patient: "C", action: "listen_memory" }
      ];

  const plan: SimulationPlan = {
    name: options?.name ?? (motherPlan === "evacuate" ? "06 破曉之門（標準病歷線）" : "01 共生之花（標準病歷線）"),
    prologue,
    days: {
      1: day1Actions,
      2: [
        { kind: "event_day02", choice: "co_plan" },
        { kind: "universal", patient: "B", action: "co_plan" },
        { kind: "universal", patient: "C", action: "listen_memory" },
        { kind: "universal", patient: "A", action: "listen_memory" },
        { kind: "universal", patient: "C", action: "listen_memory" }
      ],
      3: [
        { kind: "event_day03", choice: "promise" },
        { kind: "universal", patient: "A", action: "co_plan" },
        { kind: "universal", patient: "C", action: "co_plan" },
        { kind: "universal", patient: "A", action: "co_plan" },
        { kind: "universal", patient: "C", action: "co_plan" }
      ],
      4: [
        { kind: "event_day04", choice: "negotiate_records" },
        { kind: "universal", patient: "B", action: "pro_treatment" },
        { kind: "universal", patient: "A", action: "pro_treatment" },
        { kind: "universal", patient: "C", action: "pro_treatment" },
        { kind: "universal", patient: "C", action: "co_plan" }
      ],
      5: [
        { kind: "event_day05", choice: "return_photo" },
        { kind: "universal", patient: "A", action: "pro_treatment" },
        { kind: "universal", patient: "B", action: "pro_treatment" },
        { kind: "universal", patient: "C", action: "pro_treatment" },
        { kind: "universal", patient: "A", action: "co_plan" }
      ],
      6: [
        { kind: "event_day06", choice: "independent_practice" },
        { kind: "universal", patient: "A", action: "pro_treatment" },
        { kind: "universal", patient: "B", action: "pro_treatment" },
        { kind: "universal", patient: "C", action: "pro_treatment" }
      ],
      7: day7Actions,
      8: [
        { kind: "event_day08", choice: "public_k1" },
        { kind: "universal", patient: "B", action: "pro_treatment" },
        { kind: "universal", patient: "C", action: "pro_treatment" },
        { kind: "universal", patient: "B", action: "listen_memory" }
      ],
      9: [
        { kind: "event_day09", choice: "alone_k2" },
        { kind: "universal", patient: "A", action: "co_plan" },
        { kind: "universal", patient: "C", action: "pro_treatment" }
      ],
      10: [
        { kind: "event_day10", choice: "listen_k3" },
        { kind: "universal", patient: "A", action: "co_plan" },
        { kind: "universal", patient: "B", action: "co_plan" }
      ],
      11: [
        { kind: "event_day11", choice: "trace_power_e3" },
        ...visitAllCoPlan
      ],
      12: [
        { kind: "event_day12", choice: "ask_testify_l" },
        ...visitAllCoPlan
      ],
      13: [
        { kind: "event_day13", choice: "backup_e4" },
        ...visitAllCoPlan
      ],
      14: [
        { kind: "prep_isolation_day14" },
        ...(motherPlan === "evacuate" ? [{ kind: "book_backup_day14" } as const] : []),
        ...visitAllCoPlan
      ],
      16: [
        { kind: "event_day16", choice: "treat_injured", patient: "A" },
        { kind: "universal", patient: "B", action: "co_plan" },
        { kind: "universal", patient: "C", action: "co_plan" }
      ],
      17: [
        { kind: "event_day17", choice: "group_activity" }
      ],
      18: [
        { kind: "event_day18", choice: "publish_audio_e5" },
        ...visitAllCoPlan
      ],
      19: [...visitAllCoPlan],
      20: [...visitAllCoPlan],
      21: []
    },
    crisis: {
      rescueA: "core_k1",
      rescueB: "core_k2",
      rescueC: "core_k3",
      motherPlan
    }
  };

  return options?.fullDailyAp
    ? fillPlanToFullDailyAp(plan, (_day, slot) => ({
        kind: "universal",
        patient: (["A", "B", "C"] as const)[slot % 3],
        action: "independent_practice"
      }))
    : plan;
}

/** 結局 01：共生之花（第 15 天選擇關閉裝置，不需 E1/E2/E4/E5/L） */
export function buildSymbioticFlowerPlan(options?: { fullDailyAp?: boolean }): SimulationPlan {
  return buildDawnGatePlan({
    motherPlan: "shutdown",
    name: "01 共生之花（標準病歷線）",
    fullDailyAp: options?.fullDailyAp
  });
}

/** 結局 05：白色花園（E2 + E4 + K1–K3 + 第 15 天成為容器，全員無不可逆傷害） */
export function buildWhiteGardenPlan(options?: { fullDailyAp?: boolean }): SimulationPlan {
  const base = buildDawnGatePlan({ name: "05 白色花園（容器線）", fullDailyAp: false });
  const plan: SimulationPlan = {
    ...base,
    days: {
      ...base.days,
      14: [
        { kind: "prep_isolation_day14" },
        ...visitAllCoPlan
      ]
    },
    crisis: {
      rescueA: "core_k1",
      rescueB: "core_k2",
      rescueC: "core_k3",
      motherPlan: "vessel"
    }
  };
  return options?.fullDailyAp
    ? fillPlanToFullDailyAp(plan, (_day, slot) => ({
        kind: "universal",
        patient: (["A", "B", "C"] as const)[slot % 3],
        action: "co_plan"
      }))
    : plan;
}

/** 結局 04：枯萎殆盡（長期忽略 A/B 與強制修剪 C 導致 R=100 不可逆傷害，無 MBTI 技能） */
export function buildWitheredAllPlan(options?: { fullDailyAp?: boolean }): SimulationPlan {
  const days: SimulationPlan["days"] = {};
  for (let d = 1; d <= 20; d++) {
    if (d === 15) continue;
    days[d] = [
      { kind: "universal", patient: "C", action: "forced_pruning" },
      { kind: "universal", patient: "C", action: "forced_pruning" }
    ];
  }
  days[21] = [];
  const plan: SimulationPlan = {
    name: "04 枯萎殆盡（忽略與強制修剪）",
    prologue: "photo_only",
    days,
    crisis: {
      rescueA: "wait",
      rescueB: "accept_cling",
      rescueC: "accompany",
      motherPlan: "shutdown"
    }
  };
  return options?.fullDailyAp
    ? fillPlanToFullDailyAp(plan, () => ({ kind: "universal", patient: "C", action: "forced_pruning" }))
    : plan;
}

/** 結局 03：互相纏繞（夏藤 T>=80, H<60, D>=60 且第 20 天申請留院 Stay，無 MBTI 技能） */
export function buildEntangledPlan(options?: { fullDailyAp?: boolean }): SimulationPlan {
  const days: SimulationPlan["days"] = {};
  for (let d = 1; d <= 20; d++) {
    if (d === 15) continue;
    days[d] = [
      { kind: "universal", patient: "A", action: "gentle_company" },
      { kind: "universal", patient: "B", action: "over_promise" },
      { kind: "universal", patient: "C", action: "gentle_company" },
      { kind: "universal", patient: "B", action: "gentle_company" }
    ];
  }
  days[1] = [
    { kind: "event_day01", choice: "accept_rules" },
    ...days[1]!
  ];
  days[3] = [
    { kind: "event_day03", choice: "always_stay" },
    { kind: "universal", patient: "A", action: "gentle_company" },
    { kind: "universal", patient: "C", action: "gentle_company" }
  ];
  days[14] = [
    { kind: "prep_isolation_day14" },
    { kind: "universal", patient: "A", action: "co_plan" },
    { kind: "universal", patient: "B", action: "gentle_company" },
    { kind: "universal", patient: "C", action: "co_plan" }
  ];
  days[20] = [
    { kind: "event_day20", choice: "apply_stay" },
    { kind: "universal", patient: "A", action: "gentle_company" },
    { kind: "universal", patient: "B", action: "over_promise" },
    { kind: "universal", patient: "C", action: "gentle_company" }
  ];
  days[21] = [];

  const plan: SimulationPlan = {
    name: "03 互相纏繞（夏藤高依賴留院線）",
    prologue: "photo_only",
    days,
    crisis: {
      rescueA: "force_open",
      rescueB: "accept_cling",
      rescueC: "accompany",
      motherPlan: "shutdown"
    }
  };
  // 滿額 AP 模式下多餘的 AP 用於安撫 A/C，避免過度承諾將 B.R 推至 100 且保持 B.H<60
  return options?.fullDailyAp
    ? fillPlanToFullDailyAp(plan, (_day, slot) => ({
        kind: "universal",
        patient: slot % 2 === 0 ? "A" : "C",
        action: "gentle_company"
      }))
    : plan;
}

/** 結局 02：無菌溫室（方式 A：第 15 天選擇支持實驗 Support） */
export function buildSterileBySupportPlan(options?: { fullDailyAp?: boolean }): SimulationPlan {
  const days: SimulationPlan["days"] = {};
  for (let d = 1; d <= 20; d++) {
    if (d === 15) continue;
    days[d] = [...visitAllCoPlan];
  }
  days[4] = [
    { kind: "event_day04", choice: "accept_device" },
    ...visitAllCoPlan
  ];
  days[14] = [
    { kind: "prep_isolation_day14" },
    ...visitAllCoPlan
  ];
  days[21] = [];
  const plan: SimulationPlan = {
    name: "02 無菌溫室（支持實驗路線）",
    prologue: "photo_only",
    days,
    crisis: {
      rescueA: "force_open",
      rescueB: "cut_vine",
      rescueC: "sedate",
      motherPlan: "support"
    }
  };
  return options?.fullDailyAp
    ? fillPlanToFullDailyAp(plan, (_day, slot) => ({
        kind: "universal",
        patient: (["A", "B", "C"] as const)[slot % 3],
        action: "co_plan"
      }))
    : plan;
}

/** 結局 02：無菌溫室（方式 B：不選 Support，靠理性分析達成全員 H>=80 且 T<60） */
export function buildSterileByHighHLowTPlan(options?: { fullDailyAp?: boolean }): SimulationPlan {
  const days: SimulationPlan["days"] = {};
  for (let d = 1; d <= 20; d++) {
    if (d === 15) continue;
    days[d] = [
      { kind: "universal", patient: "A", action: "rational_analysis" },
      { kind: "universal", patient: "B", action: "rational_analysis" },
      { kind: "universal", patient: "C", action: "rational_analysis" }
    ];
  }
  days[14] = [
    { kind: "prep_isolation_day14" },
    { kind: "universal", patient: "A", action: "rational_analysis" },
    { kind: "universal", patient: "B", action: "rational_analysis" },
    { kind: "universal", patient: "C", action: "rational_analysis" }
  ];
  days[21] = [];
  const plan: SimulationPlan = {
    name: "02 無菌溫室（高治癒低信任路線）",
    prologue: "photo_only",
    days,
    crisis: {
      rescueA: "force_open",
      rescueB: "cut_vine",
      rescueC: "sedate",
      motherPlan: "shutdown"
    }
  };
  return options?.fullDailyAp
    ? fillPlanToFullDailyAp(plan, (_day, slot) => ({
        kind: "universal",
        patient: (["A", "B", "C"] as const)[slot % 3],
        action: "rational_analysis"
      }))
    : plan;
}

/** 後備結局：普通康復／留院觀察（全員存活無不可逆傷害，無 MBTI 技能） */
export function buildFallbackOrdinaryPlan(options?: { fullDailyAp?: boolean }): SimulationPlan {
  const days: SimulationPlan["days"] = {};
  for (let d = 1; d <= 20; d++) {
    if (d === 15) continue;
    days[d] = [
      { kind: "universal", patient: "A", action: "gentle_company" },
      { kind: "universal", patient: "B", action: "gentle_company" },
      { kind: "universal", patient: "C", action: "gentle_company" }
    ];
  }
  days[14] = [
    { kind: "prep_isolation_day14" },
    { kind: "universal", patient: "A", action: "gentle_company" },
    { kind: "universal", patient: "B", action: "gentle_company" },
    { kind: "universal", patient: "C", action: "gentle_company" }
  ];
  days[21] = [];
  const plan: SimulationPlan = {
    name: "後備結局（普通康復／留院觀察）",
    prologue: "photo_only",
    days,
    crisis: {
      rescueA: "wait",
      rescueB: "cut_vine",
      rescueC: "accompany",
      motherPlan: "shutdown"
    }
  };
  // 滿額 AP 模式下仍保持 H<80（用過度承諾 0 H + 溫柔陪伴 +2 H 控制）
  return options?.fullDailyAp
    ? fillPlanToFullDailyAp(plan, (_day, slot) => ({
        kind: "universal",
        patient: slot % 2 === 0 ? "A" : "C",
        action: "gentle_company"
      }))
    : plan;
}

/** 漏洞驗證 1：過度承諾高依賴（D=100）仍達 06 破曉之門 */
export function buildOverPromiseExploitPlan(options?: { fullDailyAp?: boolean }): SimulationPlan {
  const base = buildDawnGatePlan({
    name: "漏洞驗證：過度承諾高依賴達破曉之門",
    fullDailyAp: options?.fullDailyAp
  });
  return {
    ...base,
    days: {
      ...base.days,
      19: [
        { kind: "universal", patient: "A", action: "over_promise" },
        { kind: "universal", patient: "A", action: "over_promise" },
        { kind: "universal", patient: "B", action: "over_promise" },
        { kind: "universal", patient: "C", action: "over_promise" },
        { kind: "universal", patient: "C", action: "over_promise" }
      ],
      20: [
        { kind: "universal", patient: "A", action: "over_promise" },
        { kind: "universal", patient: "A", action: "over_promise" },
        { kind: "universal", patient: "B", action: "over_promise" },
        { kind: "universal", patient: "C", action: "over_promise" },
        { kind: "universal", patient: "C", action: "over_promise" }
      ],
      21: [
        { kind: "universal", patient: "A", action: "over_promise" },
        { kind: "universal", patient: "C", action: "over_promise" }
      ]
    }
  };
}

/** 漏洞驗證 2：轉移療法危機後無代價連點將 M 推至 100 仍達 06 破曉之門 */
export function buildTransferPostCrisisExploitPlan(options?: { fullDailyAp?: boolean }): SimulationPlan {
  const plan: SimulationPlan = {
    name: "漏洞驗證：轉移療法危機後無代價連點達破曉之門",
    prologue: "keep_tape",
    days: {
      1: [
        { kind: "event_day01", choice: "accept_rules" },
        { kind: "universal", patient: "A", action: "listen_memory" },
        { kind: "universal", patient: "B", action: "listen_memory" },
        { kind: "universal", patient: "C", action: "listen_memory" },
        { kind: "universal", patient: "A", action: "listen_memory" },
        { kind: "universal", patient: "C", action: "listen_memory" }
      ],
      2: [
        { kind: "event_day02", choice: "company" },
        { kind: "universal", patient: "B", action: "listen_memory" },
        { kind: "universal", patient: "C", action: "listen_memory" },
        { kind: "universal", patient: "A", action: "listen_memory" },
        { kind: "universal", patient: "C", action: "listen_memory" }
      ],
      3: [
        { kind: "event_day03", choice: "promise" },
        { kind: "universal", patient: "A", action: "listen_memory" },
        { kind: "universal", patient: "C", action: "listen_memory" }
      ],
      4: [
        { kind: "event_day04", choice: "accept_device" },
        { kind: "universal", patient: "A", action: "transfer_therapy" }, // M: 20->35
        { kind: "universal", patient: "B", action: "transfer_therapy" }, // M: 35->50 (<60)
        { kind: "universal", patient: "C", action: "listen_memory" }
      ],
      5: [
        { kind: "event_day05", choice: "return_photo" },
        { kind: "universal", patient: "A", action: "listen_memory" },
        { kind: "universal", patient: "B", action: "listen_memory" }
      ],
      6: [
        { kind: "event_day06", choice: "independent_practice" },
        { kind: "universal", patient: "A", action: "co_plan" },
        { kind: "universal", patient: "C", action: "co_plan" }
      ],
      7: [
        { kind: "event_day07", choice: "note_code_e2" },
        ...visitAllCoPlan
      ],
      8: [
        { kind: "event_day08", choice: "public_k1" },
        { kind: "universal", patient: "B", action: "co_plan" },
        { kind: "universal", patient: "C", action: "co_plan" }
      ],
      9: [
        { kind: "event_day09", choice: "alone_k2" },
        { kind: "universal", patient: "A", action: "co_plan" },
        { kind: "universal", patient: "C", action: "co_plan" }
      ],
      10: [
        { kind: "event_day10", choice: "listen_k3" },
        { kind: "universal", patient: "A", action: "co_plan" },
        { kind: "universal", patient: "B", action: "co_plan" }
      ],
      11: [
        { kind: "event_day11", choice: "trace_power_e3" },
        ...visitAllCoPlan
      ],
      12: [
        { kind: "event_day12", choice: "ask_testify_l" },
        ...visitAllCoPlan
      ],
      13: [
        { kind: "event_day13", choice: "backup_e4" },
        ...visitAllCoPlan
      ],
      14: [
        { kind: "prep_isolation_day14" },
        { kind: "book_backup_day14" },
        ...visitAllCoPlan
      ],
      16: [
        { kind: "universal", patient: "A", action: "transfer_therapy" },
        { kind: "universal", patient: "B", action: "transfer_therapy" },
        { kind: "universal", patient: "C", action: "transfer_therapy" },
        { kind: "universal", patient: "C", action: "transfer_therapy" }
      ],
      17: [
        { kind: "event_day17", choice: "group_activity" },
        { kind: "universal", patient: "A", action: "transfer_therapy" },
        { kind: "universal", patient: "B", action: "transfer_therapy" }
      ],
      18: [
        { kind: "event_day18", choice: "publish_audio_e5" },
        { kind: "universal", patient: "A", action: "listen_memory" },
        { kind: "universal", patient: "B", action: "listen_memory" },
        { kind: "universal", patient: "C", action: "listen_memory" }
      ],
      19: [...visitAllCoPlan],
      20: [...visitAllCoPlan],
      21: [
        { kind: "universal", patient: "A", action: "co_plan" },
        { kind: "universal", patient: "B", action: "co_plan" },
        { kind: "universal", patient: "C", action: "co_plan" }
      ]
    },
    crisis: {
      rescueA: "core_k1",
      rescueB: "core_k2",
      rescueC: "core_k3",
      motherPlan: "evacuate"
    }
  };
  return options?.fullDailyAp
    ? fillPlanToFullDailyAp(plan, (_day, slot) => ({
        kind: "universal",
        patient: (["A", "B", "C"] as const)[slot % 3],
        action: "co_plan"
      }))
    : plan;
}

/**
 * 危機傷害檢查時點分歧劇本：
 * 第 14 天結束時 M=95 (>=90)、未準備隔離、A.R=65 -> 第 15 天入場 +35 達 100，
 * 救援 wait (-10) 後 A.R=90 (>=80 且 M=95>=90)；隨後母株方案 evacuate 令 M=65 (<90)、A.R=65 (<80)。
 * - before_mother：A 觸發不可逆傷害，無法達成破曉之門。
 * - after_mother：無不可逆傷害，最終達成 06 破曉之門。
 */
export function buildCrisisTimingDivergencePlan(): SimulationPlan {
  const base = buildTransferPostCrisisExploitPlan({ fullDailyAp: false });
  return {
    ...base,
    name: "危機傷害檢查時點分歧驗證",
    days: {
      ...base.days,
      12: [
        { kind: "event_day12", choice: "ask_testify_l" },
        { kind: "universal", patient: "A", action: "forced_pruning" },
        { kind: "universal", patient: "B", action: "co_plan" },
        { kind: "universal", patient: "C", action: "co_plan" }
      ],
      14: [
        { kind: "book_backup_day14" },
        // 不準備隔離；連用 3 次轉移療法推高 M: 50 -> 95（不訪 A 以疊加忽略 +8 與 M>=60 +5）
        { kind: "universal", patient: "B", action: "transfer_therapy" },
        { kind: "universal", patient: "C", action: "transfer_therapy" },
        { kind: "universal", patient: "C", action: "transfer_therapy" },
        // 再對 A 施加兩次強制修剪（R+16）與 1 次過度承諾（R+5），搭配第 13 天強制修剪推高 A.R
        { kind: "universal", patient: "A", action: "forced_pruning" },
        { kind: "universal", patient: "A", action: "forced_pruning" }
      ],
      13: [
        { kind: "event_day13", choice: "backup_e4" },
        { kind: "universal", patient: "A", action: "forced_pruning" },
        { kind: "universal", patient: "A", action: "forced_pruning" },
        { kind: "universal", patient: "A", action: "forced_pruning" },
        { kind: "universal", patient: "A", action: "forced_pruning" }
      ],
      16: [
        { kind: "event_day16", choice: "treat_injured", patient: "A" },
        { kind: "universal", patient: "A", action: "co_plan" },
        { kind: "universal", patient: "A", action: "co_plan" },
        { kind: "universal", patient: "B", action: "co_plan" },
        { kind: "universal", patient: "C", action: "co_plan" }
      ],
      17: [
        { kind: "event_day17", choice: "group_activity" },
        { kind: "universal", patient: "A", action: "listen_memory" },
        { kind: "universal", patient: "A", action: "listen_memory" },
        { kind: "universal", patient: "B", action: "co_plan" },
        { kind: "universal", patient: "C", action: "co_plan" }
      ],
      18: [
        { kind: "event_day18", choice: "publish_audio_e5" },
        { kind: "universal", patient: "A", action: "listen_memory" },
        { kind: "universal", patient: "A", action: "listen_memory" },
        { kind: "universal", patient: "B", action: "listen_memory" },
        { kind: "universal", patient: "C", action: "listen_memory" }
      ],
      19: [
        { kind: "universal", patient: "A", action: "listen_memory" },
        { kind: "universal", patient: "A", action: "listen_memory" },
        { kind: "universal", patient: "B", action: "co_plan" },
        { kind: "universal", patient: "C", action: "co_plan" }
      ],
      20: [
        { kind: "universal", patient: "A", action: "listen_memory" },
        { kind: "universal", patient: "B", action: "co_plan" },
        { kind: "universal", patient: "C", action: "co_plan" }
      ]
    },
    crisis: {
      rescueA: "wait",
      rescueB: "core_k2",
      rescueC: "core_k3",
      motherPlan: "evacuate"
    }
  };
}

/** 漏洞驗證 3：純免費對話探訪對照（僅在允許提前換日下對比 0 AP 探訪差異） */
export function buildFreeDialogueVisitTestPlan(): SimulationPlan {
  const days: SimulationPlan["days"] = {};
  for (let d = 1; d <= 20; d++) {
    if (d === 15) continue;
    days[d] = [
      { kind: "free_dialogue", patient: "A" },
      { kind: "free_dialogue", patient: "B" },
      { kind: "free_dialogue", patient: "C" }
    ];
  }
  days[21] = [];
  return {
    name: "漏洞驗證：純免費對話探訪對照",
    prologue: "photo_only",
    days,
    crisis: {
      rescueA: "wait",
      rescueB: "cut_vine",
      rescueC: "accompany",
      motherPlan: "shutdown"
    }
  };
}
