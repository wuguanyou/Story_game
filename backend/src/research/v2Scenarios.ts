import type { DayAction, SimulationPlan } from "./v2Simulator.js";

const visitAllCoPlan: DayAction[] = [
  { kind: "universal", patient: "A", action: "co_plan" },
  { kind: "universal", patient: "B", action: "co_plan" },
  { kind: "universal", patient: "C", action: "co_plan" }
];

/**
 * 結局 06：破曉之門（嚴格口徑下可達，含明顯 AP 餘裕）
 * 路徑：序章留錄影帶 E1 -> 第 4 天協商病歷 -> 第 7 天 E2(W=1) -> 第 8/9/10 天 K1/K2/K3
 *       -> 第 11 天 E3 -> 第 12 天 L -> 第 13 天 E4(W=2) -> 第 14 天隔離 + 預約外援
 *       -> 第 15 天公開並疏散 -> 第 18 天 E5
 */
export function buildDawnGatePlan(options?: {
  prologue?: "keep_tape" | "photo_only";
  motherPlan?: "evacuate" | "shutdown";
  name?: string;
}): SimulationPlan {
  const prologue = options?.prologue ?? "keep_tape";
  const motherPlan = options?.motherPlan ?? "evacuate";
  const day7Actions: DayAction[] = [
    { kind: "event_day07", choice: "note_code_e2" },
    ...(prologue === "photo_only" ? [{ kind: "backup_e1_day07" } as const] : []),
    { kind: "universal", patient: "A", action: "listen_memory" },
    { kind: "universal", patient: "B", action: "pro_treatment" },
    { kind: "universal", patient: "C", action: "listen_memory" }
  ];

  return {
    name: options?.name ?? (motherPlan === "evacuate" ? "06 破曉之門（標準病歷線）" : "01 共生之花（標準病歷線）"),
    prologue,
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
        { kind: "universal", patient: "C", action: "pro_treatment" }
      ],
      5: [
        { kind: "event_day05", choice: "return_photo" },
        { kind: "universal", patient: "A", action: "pro_treatment" },
        { kind: "universal", patient: "B", action: "pro_treatment" },
        { kind: "universal", patient: "C", action: "pro_treatment" },
        { kind: "universal", patient: "A", action: "pro_treatment" }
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
}

/** 結局 01：共生之花（不選公開疏散，第 15 天選擇關閉裝置） */
export function buildSymbioticFlowerPlan(): SimulationPlan {
  return buildDawnGatePlan({ motherPlan: "shutdown", name: "01 共生之花（標準病歷線）" });
}

/** 結局 05：白色花園（E2 + E4 + K1–K3 + 第 15 天成為容器，全員無不可逆傷害） */
export function buildWhiteGardenPlan(): SimulationPlan {
  const base = buildDawnGatePlan({ name: "05 白色花園（容器線）" });
  return {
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
}

/** 結局 04：枯萎殆盡（長期忽略與強制修剪導致 R=100 不可逆傷害） */
export function buildWitheredAllPlan(): SimulationPlan {
  const days: SimulationPlan["days"] = {};
  for (let d = 1; d <= 21; d++) {
    if (d === 15) continue;
    days[d] = [
      { kind: "universal", patient: "C", action: "forced_pruning" },
      { kind: "universal", patient: "C", action: "forced_pruning" }
    ];
  }
  return {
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
}

/** 結局 03：互相纏繞（夏藤 T>=80, H<60, D>=60 且第 20 天申請留院 Stay） */
export function buildEntangledPlan(): SimulationPlan {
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

  return {
    name: "03 互相纏繞（夏藤高依賴留院線）",
    prologue: "photo_only",
    days,
    crisis: {
      rescueA: "force_open",
      rescueB: "accept_cling",
      rescueC: "accompany",
      skill: { id: "ENTJ" },
      motherPlan: "shutdown"
    }
  };
}

/** 結局 02：無菌溫室（方式 A：第 15 天選擇支持實驗 Support） */
export function buildSterileBySupportPlan(): SimulationPlan {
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
  return {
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
}

/** 結局 02：無菌溫室（方式 B：不選 Support，靠理性分析／轉移療法達成全員 H>=80 且至少一人 T<60） */
export function buildSterileByHighHLowTPlan(): SimulationPlan {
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
  return {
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
}

/** 後備結局：普通康復／留院觀察（全員存活無不可逆傷害，但未完成核心且未達高數值／特殊條件） */
export function buildFallbackOrdinaryPlan(): SimulationPlan {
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
  return {
    name: "後備結局（普通康復／留院觀察）",
    prologue: "photo_only",
    days,
    crisis: {
      rescueA: "wait",
      rescueB: "cut_vine",
      rescueC: "accompany",
      skill: { id: "ENTJ" },
      motherPlan: "shutdown"
    }
  };
}

/**
 * 漏洞驗證 1：過度承諾連點漏洞
 * 透過大量過度承諾將三人 D 拉到高值（沈霧／赤野 D=100），搭配專業治療拉高 H>=80，
 * 檢驗是否仍能達成 06 破曉之門（且個人後日談同時觸發 autonomous_recovery 與 dependent_care）。
 */
export function buildOverPromiseExploitPlan(): SimulationPlan {
  const base = buildDawnGatePlan({ name: "漏洞驗證：過度承諾高依賴達破曉之門" });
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

/**
 * 漏洞驗證 2：轉移療法危機後無代價連點漏洞
 * 第 4 天選接受設備（無專業治療），危機前將 M 壓在 <60，第 15 天選公開並疏散將 M 歸零，
 * 第 16～21 天狂點轉移療法將 H 拉至 >=80 且把 M 推回 100，檢驗是否仍能達成 06 破曉之門。
 */
export function buildTransferPostCrisisExploitPlan(): SimulationPlan {
  return {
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
        { kind: "universal", patient: "A", action: "transfer_therapy" }, // M: 20 -> 35
        { kind: "universal", patient: "B", action: "transfer_therapy" }, // M: 35 -> 50 (<60!)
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
        // 危機後 M=20，開始狂點轉移療法（無結局檢查 M）
        { kind: "universal", patient: "A", action: "transfer_therapy" }, // M: 35
        { kind: "universal", patient: "B", action: "transfer_therapy" }, // M: 50
        { kind: "universal", patient: "C", action: "transfer_therapy" }, // M: 65
        { kind: "universal", patient: "C", action: "transfer_therapy" }  // M: 80
      ],
      17: [
        { kind: "event_day17", choice: "group_activity" },
        { kind: "universal", patient: "A", action: "transfer_therapy" }, // M: 95
        { kind: "universal", patient: "B", action: "transfer_therapy" }  // M: 100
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
}

/**
 * 漏洞驗證 3：若免費對話計入當日探訪，單靠 0 AP 免費對話即可免除全體夜間忽略懲罰
 */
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
