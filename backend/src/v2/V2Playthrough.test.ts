import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { executeV2Action } from "./V2ActionEngine.js";
import { beginV2Crisis, rescueV2Patient } from "./V2Crisis.js";
import { executeV2EarlyEvent } from "./V2EarlyEvents.js";
import { executeV2FinalDayAction, submitV2FinalReport } from "./V2FinalReport.js";
import { createInitialV2GameState, type V2GameState } from "./V2GameState.js";
import { executeV2MidEvent } from "./V2MidEvents.js";
import { recordV2PersonalityChoice } from "./V2Personality.js";
import { executeV2PostCrisisEvent } from "./V2PostCrisisEvents.js";
import { advanceV2Day, recordV2FreeDialogue, recordV2Visit, settleV2Night } from "./V2Schedule.js";
import { applyV2Command, createV2Game } from "./V2Game.js";
import { baselineCandidates as base, playV2Route, runV2Step, type V2Candidates, type V2Route, type V2Step } from "./V2Playthrough.js";
import {
  crisisTimingRoute, dawnGateRoute, entangledRoute, ordinaryFallbackRoute, sterileGreenhouseRoute,
  symbioticFlowerRoute, whiteGardenRoute, witheredAllRoute
} from "./V2PlaythroughRoutes.js";

const with_ = (patch: { [K in keyof V2Candidates]?: Partial<V2Candidates[K]> }): V2Candidates => ({
  schedule: { ...base.schedule, ...patch.schedule }, early: { ...base.early, ...patch.early },
  mid: { ...base.mid, ...patch.mid }, crisis: { ...base.crisis, ...patch.crisis },
  post: { ...base.post, ...patch.post }, finalDay: { ...base.finalDay, ...patch.finalDay },
  report: { ...base.report, ...patch.report }
});
const withDays = (route: V2Route, name: string, days: Record<number, readonly V2Step[]>): V2Route =>
  ({ name, days: { ...route.days, ...days } });
const act = (id: "coPlan" | "listenMemory" | "professionalTreatment" | "gentleCompanion", p: "A" | "B" | "C"): V2Step =>
  ({ do: "act", id, p });

const routes = [
  [dawnGateRoute, "06_dawn_gate", "evacuate"],
  [whiteGardenRoute, "05_white_garden", "vessel"],
  [witheredAllRoute, "04_withered_all", "shutdown"],
  [entangledRoute, "03_entangled", "shutdown"],
  [symbioticFlowerRoute, "01_symbiotic_flower", "shutdown"],
  [sterileGreenhouseRoute, "02_sterile_greenhouse", "support"],
  [ordinaryFallbackRoute, "fallback_ordinary", "shutdown"]
] as const;
const results = new Map(routes.map(([route]) => [route, playV2Route(route)]));
const played = (route: V2Route) => results.get(route) ?? playV2Route(route);

test("整合：六種正式結局與普通後備皆可從初始狀態依序重播到第 21 天", () => {
  for (const [route, ending, plan] of routes) {
    const { report, state, log, totalAP } = played(route);
    assert.equal(report.ending, ending, route.name);
    assert.equal(state.crisis?.motherPlan, plan, route.name);
    assert.equal(log.length, 21, route.name);
    assert.deepEqual(log.map(day => day.start.day), Array.from({ length: 21 }, (_, index) => index + 1));
    assert.equal(totalAP, 100, route.name);
    assert.equal(report.finalStats.ap, 0, route.name);
    assert.equal(report.achievementId, ending === "fallback_ordinary" ? null : `ending_${ending.slice(0, 2)}`);
  }
});

test("整合：全程 AP 只經由模組扣除，每天 5 AP、第 15 天 0 AP，用完才換日", () => {
  for (const [route] of routes) {
    for (const { day, apSpent, start, end } of played(route).log) {
      assert.equal(start.ap, day === 15 ? 0 : 5, `${route.name} 第 ${day} 天`);
      assert.equal(apSpent, day === 15 ? 0 : 5, `${route.name} 第 ${day} 天`);
      assert.equal(end.ap, 0, `${route.name} 第 ${day} 天`);
    }
  }
  const dayOne = played(dawnGateRoute).log[0].end;
  assert.throws(() => runV2Step(dayOne, act("coPlan", "A"), "extra"), /AP 不足/);
  assert.throws(() => advanceV2Day({ ...dayOne, ap: 1 }, base.schedule), /尚有 AP/);

  // 執行器與路線只呼叫公開模組函式，不匯入數值或 AP 的底層更新函式，也不展開改寫遊戲狀態。
  for (const file of ["V2Playthrough.ts", "V2PlaythroughRoutes.ts"]) {
    const source = readFileSync(new URL(file, import.meta.url), "utf8");
    assert.doesNotMatch(source, /applyV2NumericEffect|spendV2AP|\.\.\.(state|next|settled)\b/, file);
  }
});

test("整合：每日事件、通用行動、延遲效果與夜間結算依序協作", () => {
  const { log, state } = played(dawnGateRoute);
  assert.equal(state.earlyEvents.day2NightOutcome, "askedForHelp");
  assert.equal(state.earlyEvents.promiseOutcome, "kept");
  assert.equal(state.earlyEvents.practicedIndependence, true);
  assert.equal(log[8].end.cores.K2, true, "第 6 天獨立練習連到第 9 天 K2");
  assert.deepEqual(state.cores, { K1: true, K2: true, K3: true });
  assert.deepEqual(state.evidence, { E1: true, E2: true, E3: true, E4: true, E5: true });

  // 第 3 天約定，第 4 天未探訪 B：夜間先套一般忽略，再疊加失約 T−10、D+10。
  const missed = withDays(dawnGateRoute, "第 4 天失約", {
    4: [
      { do: "early", req: { id: "day4", choice: "negotiateRecords" } },
      act("professionalTreatment", "A"), act("professionalTreatment", "C"), act("coPlan", "C"), act("coPlan", "A")
    ]
  });
  const broken = playV2Route(missed);
  const before = broken.log[3].end.patients.B;
  const after = broken.log[4].start.patients.B;
  assert.equal(broken.state.earlyEvents.promiseOutcome, "missed");
  assert.deepEqual(after, { H: before.H - 4, T: before.T - 13, R: Math.min(100, before.R + 8), D: before.D + 10 });
  const replaced = playV2Route(missed, with_({ early: { missedPromise: "replaceNeglect" } })).log;
  const replacedBefore = replaced[3].end.patients.B;
  assert.deepEqual(replaced[4].start.patients.B, { ...replacedBefore, T: replacedBefore.T - 10, D: replacedBefore.D + 10 });

  // 未探訪者每晚 H−4／T−3／R+8，截在 0～100。
  const neglect = played(witheredAllRoute).log;
  for (let day = 1; day <= 13; day++) {
    const end = neglect[day - 1].end.patients.C;
    const next = neglect[day].start.patients.C;
    assert.deepEqual(next, {
      H: Math.max(0, end.H - 4), T: Math.max(0, end.T - 3), R: Math.min(100, end.R + 8), D: end.D
    }, `第 ${day} 天夜間`);
  }
  assert.equal(neglect[7].start.patients.C.R, 96);
  assert.equal(neglect[8].start.patients.C.R, 100, "赤野第 9 天開始時已達 R=100");

  // M≥60 時，連已探訪的病患也在夜間 R+5。
  const surge = played(crisisTimingRoute).log;
  const day10 = surge[9].end;
  assert.ok(day10.M >= 60);
  assert.equal(surge[10].start.patients.B.R, Math.min(100, day10.patients.B.R + 5));
});

test("整合：完整滿月危機依序入場、三人救援，四種母株方案各自結算", () => {
  const entry = played(dawnGateRoute).log;
  const day14 = entry[13].end.patients;
  for (const id of ["A", "B", "C"] as const) {
    assert.equal(entry[14].start.patients[id].R, Math.min(100, day14[id].R + 25 - 10), `入場 ${id}`);
  }
  const outcomes = Object.fromEntries(routes.map(([route]) => [route.name, played(route).state]));
  for (const [route, , plan] of routes) {
    const { crisis, day15CrisisCompleted, crisisStage } = played(route).state;
    assert.equal(day15CrisisCompleted, true);
    assert.equal(crisisStage, "complete");
    assert.equal(crisis?.motherPlan, plan);
    assert.deepEqual(Object.keys(crisis?.rescues ?? {}).sort(), ["A", "B", "C"]);
  }
  assert.deepEqual(outcomes[dawnGateRoute.name].crisis?.routes, { support: false, vessel: false, evacuate: true, publish: true });
  assert.deepEqual(outcomes[whiteGardenRoute.name].crisis?.routes, { support: false, vessel: true, evacuate: false, publish: false });
  assert.deepEqual(outcomes[sterileGreenhouseRoute.name].crisis?.routes, { support: true, vessel: false, evacuate: false, publish: false });
  assert.deepEqual(outcomes[symbioticFlowerRoute.name].crisis?.routes, { support: false, vessel: false, evacuate: false, publish: false });

  const plans = (route: V2Route) => played(route).log[14];
  assert.equal(plans(whiteGardenRoute).end.M, 0, "容器使 M 歸零");
  assert.equal(plans(sterileGreenhouseRoute).end.M, plans(sterileGreenhouseRoute).start.M + 30, "支持實驗 M+30");
  assert.equal(plans(dawnGateRoute).end.M, plans(dawnGateRoute).start.M - 30, "疏散 M−30");
  assert.equal(plans(symbioticFlowerRoute).end.M, plans(symbioticFlowerRoute).start.M - 20, "關閉 M−20");
});

test("整合：有使用與未使用人格技能的路線", () => {
  const used = played(symbioticFlowerRoute);
  assert.equal(used.report.personality?.type, "ISFJ");
  assert.deepEqual(used.report.skill, { id: "ISFJ", name: "安全庇護", used: true });
  assert.ok(used.log[14].steps.includes("skill:C"));

  const unused = played(dawnGateRoute);
  assert.deepEqual(unused.report.personality, { axes: [null, null, null, null], type: null });
  assert.equal(unused.report.skill, null);
  assert.equal(unused.report.ending, "06_dawn_gate", "不靠技能也能走完危機");

  // 同一條路線改為 E/I 同分：取最後相關選擇時仍有完整人格，未判定時沒有技能可用。
  const tied = withDays(symbioticFlowerRoute, "E/I 同分", {
    4: [
      { do: "early", req: { id: "day4", choice: "negotiateRecords" },
        persona: { choiceId: "day4-negotiate", weight: "major", scores: { E: 2 } } },
      ...symbioticFlowerRoute.days[4].slice(1)
    ],
    15: [...symbioticFlowerRoute.days[15].filter(step => step.do !== "skill" && step.do !== "mother"),
      { do: "skill" }, { do: "mother", plan: "shutdown" }]
  });
  const resolved = playV2Route(tied, with_({ schedule: { personalityTies: "lastRelatedChoice" } }));
  assert.equal(resolved.report.personality?.type, "ESFJ");
  assert.deepEqual(resolved.report.skill, { id: "ESFJ", name: "群體支持", used: true });
  assert.throws(() => playV2Route(tied, with_({ schedule: { personalityTies: "unresolved" } })), /沒有已鎖定的完整人格/);
});

test("整合：容器路線的危機後照護全部由葉眠代理", () => {
  const { report, state, log } = played(whiteGardenRoute);
  assert.equal(report.confinedToGreenhouse, true);
  assert.equal(state.M, 0);
  for (const day of [16, 17, 18, 19, 20, 21]) {
    const { end } = log[day - 1];
    assert.equal(end.postCrisis.proxyCare?.day, day);
    assert.ok((end.postCrisis.proxyCare?.patients.length ?? 0) > 0, `第 ${day} 天`);
  }
  const day16 = log[15].start;
  assert.throws(() => executeV2Action(day16, { id: "coPlan", patientId: "A" }, { policy: base.post }), /葉眠代理/);
  assert.throws(() => executeV2FinalDayAction(log[20].start, { id: "farewell", patientId: "A" }, base.finalDay), /葉眠代理/);
});

test("整合：候選設定的不同組合在同一路線上產生可重現的差異", () => {
  // 傷害時點：母株方案前檢查標記 A 不可逆傷害，落入普通後備；方案後檢查無傷害，達 06。
  const afterMother = playV2Route(crisisTimingRoute);
  const beforeMother = playV2Route(crisisTimingRoute, with_({ crisis: { injuryTiming: "beforeMother" } }));
  assert.equal(afterMother.report.ending, "06_dawn_gate");
  assert.equal(beforeMother.report.ending, "fallback_ordinary");
  assert.equal(beforeMother.state.irreversibleInjuries.A, true);
  assert.equal(afterMother.state.irreversibleInjuries.A, false);
  assert.ok(afterMother.log[14].start.M >= 90);

  // 入場截值：一次加總與逐步截值使危機結算的 R 不同。
  const stepwise = playV2Route(crisisTimingRoute, with_({ crisis: { entryClamping: "stepwise" } }));
  assert.equal(afterMother.state.crisis?.outcome?.R.A, 63);
  assert.equal(stepwise.state.crisis?.outcome?.R.A, 55);

  // 好結局的 M 上限：同一路線最終 M=70，設 59 時 06 不成立。
  assert.equal(afterMother.state.M, 70);
  assert.equal(playV2Route(crisisTimingRoute, with_({ report: { goodEndingMaxM: 59 } })).report.ending, "fallback_ordinary");

  // 疏散是否須預約外援。
  const noBooking = withDays(crisisTimingRoute, "未預約外援", {
    14: [{ do: "mid", req: { id: "prepareIsolation" } }, ...[act("coPlan", "B"), act("coPlan", "C"), act("coPlan", "B"), act("coPlan", "C")]]
  });
  assert.throws(() => playV2Route(noBooking), /需要預約外援/);
  assert.equal(playV2Route(noBooking, with_({ crisis: { evacuationRequiresBackup: false } })).state.crisis?.motherPlan, "evacuate");

  // 技能窗口：救援途中使用技能只在 anyRescue 下允許。
  const earlySkill = withDays(symbioticFlowerRoute, "救援中途使用技能", {
    15: [
      { do: "rescue", req: { patientId: "A", choice: "openWithConsent" } },
      { do: "skill", target: "C" },
      { do: "rescue", req: { patientId: "B", choice: "releaseIndependently" } },
      { do: "rescue", req: { patientId: "C", choice: "returnPhoto" } },
      { do: "mother", plan: "shutdown" }
    ]
  });
  assert.equal(playV2Route(earlySkill).report.skill?.used, true);
  assert.throws(() => playV2Route(earlySkill, with_({ crisis: { skillWindow: "afterAllRescues" } })), /須完成三位病患的救援/);

  // 提前換日：同一份精簡路線在 requireEmpty 下被拒絕，allow 下以較少 AP 走完。
  const short = withDays(ordinaryFallbackRoute, "每日只用 3 AP", Object.fromEntries(
    Array.from({ length: 21 }, (_, index) => index + 1).filter(day => day !== 15)
      .map(day => [day, [act("gentleCompanion", "A"), act("gentleCompanion", "B"), act("gentleCompanion", "C")]])
  ));
  assert.throws(() => playV2Route(short), /尚有 AP/);
  const early = playV2Route(short, with_({ schedule: { advanceWithRemainingAP: "allow" }, report: { requireEmptyAP: false } }));
  assert.equal(early.totalAP, 60);
  assert.equal(early.report.finalStats.ap, 2);

  // 第 15 天夜間：略過與危機後結算在第 16 天開始時的數值不同（危機日沒有探訪）。
  const skipNight = playV2Route(dawnGateRoute, with_({ schedule: { day15Night: "skip" } })).log[15].start.patients;
  const afterNight = played(dawnGateRoute).log[15].start.patients;
  const day15End = played(dawnGateRoute).log[14].end.patients;
  assert.deepEqual(skipNight, day15End);
  assert.deepEqual(afterNight.A, { ...day15End.A, H: Math.max(0, day15End.A.H - 4), T: day15End.A.T - 3, R: Math.min(100, day15End.A.R + 8) });
  assert.equal(playV2Route(dawnGateRoute, with_({ schedule: { day15Night: "beforeCrisis" } })).report.ending, "06_dawn_gate");
});

test("整合：報告提交後狀態鎖定，任何後續操作都被拒絕，重送不改變結果", () => {
  const { state, report } = played(dawnGateRoute);
  const snapshot = structuredClone(state);
  const attempts: Array<[string, () => unknown]> = [
    ["通用行動", () => executeV2Action(state, { id: "coPlan", patientId: "A" }, { policy: base.post })],
    ["末日行動", () => executeV2FinalDayAction(state, { id: "organizeEvidence" }, base.finalDay)],
    ["探訪", () => recordV2Visit(state, "A")],
    ["免費對話", () => recordV2FreeDialogue(state, "A", base.schedule)],
    ["夜間結算", () => settleV2Night(state, base.schedule)],
    ["換日", () => advanceV2Day(state, base.schedule)],
    ["早期事件", () => executeV2EarlyEvent(state, { id: "day1", choice: "acceptRules" }, base.early)],
    ["中期事件", () => executeV2MidEvent(state, { id: "makeupCore", core: "K1" }, base.mid)],
    ["危機後事件", () => executeV2PostCrisisEvent(state, { id: "makeupL" }, base.post)],
    ["人格計分", () => recordV2PersonalityChoice(state, { choiceId: "late", weight: "ordinary", scores: { E: 1 } })],
    ["危機入場", () => beginV2Crisis(state, base.crisis, base.schedule)],
    ["救援", () => rescueV2Patient(state, { patientId: "A", choice: "wait" })]
  ];
  for (const [name, attempt] of attempts) assert.throws(attempt, name);
  assert.equal(submitV2FinalReport(state, base.schedule, { ...base.report, goodEndingMaxM: 0 }), state);
  assert.equal(applyV2Command(state, { commandId: "report-again", type: "submitReport" }), state);
  assert.throws(() => applyV2Command(state, { commandId: "late", type: "action", request: { id: "coPlan", patientId: "A" } }), /報告已提交/);
  assert.deepEqual(state, snapshot);
  assert.equal(report.ending, "06_dawn_gate");

  // 第 21 天略過夜間結算時，當天仍未結算，只能靠報告鎖定拒絕後續操作。
  const unsettled = playV2Route(dawnGateRoute, with_({ schedule: { day21Night: "skip" } })).state;
  assert.equal(unsettled.nightSettled, false);
  for (const attempt of [
    () => recordV2Visit(unsettled, "A"),
    () => recordV2FreeDialogue(unsettled, "A", with_({ schedule: { day21Night: "skip" } }).schedule),
    () => executeV2Action(unsettled, { id: "coPlan", patientId: "A" }, { policy: base.post }),
    () => executeV2FinalDayAction(unsettled, { id: "farewell", patientId: "B" }, base.finalDay)
  ]) assert.throws(attempt, /報告已提交/);
});

// 整合審查：「回歸」測試守住已修正的架構問題；「待決現況」測試重現尚待團隊核定的目前行為，核定後須依決議改寫。

const quick = with_({ schedule: { advanceWithRemainingAP: "allow" } });
function skipTo(state: V2GameState, day: number, candidates = quick): V2GameState {
  let current = state;
  while (current.day < day) current = advanceV2Day(current, candidates.schedule);
  return current;
}

test("待決現況：M 沒有全局上下限，疏散後可為負值，日常轉移療法可超過 100", () => {
  assert.equal(played(dawnGateRoute).state.M, -10);
  assert.equal(playV2Route(dawnGateRoute, with_({ crisis: { motherLoadBounds: { min: 0, max: 100 } } })).state.M, 0);

  let state = executeV2EarlyEvent(skipTo(createInitialV2GameState(), 4), { id: "day4", choice: "acceptDevice" }, base.early);
  for (const id of ["A", "B", "C", "A", "B"] as const) state = executeV2Action(state, { id: "transferTherapy", patientId: id });
  state = executeV2Action(advanceV2Day(state, base.schedule), { id: "transferTherapy", patientId: "C" });
  assert.equal(state.M, 110);
});

test("回歸：整局候選設定在建立遊戲時固定，遊玩途中不得切換", () => {
  assert.throws(() => createV2Game({ ...base, schedule: undefined } as unknown as V2Candidates), /日程候選設定/);
  assert.throws(() => createV2Game({ ...base, extra: {} } as unknown as V2Candidates), /未知的候選設定/);
  const game = createV2Game(base);
  assert.deepEqual(game.candidates, base);
  assert.notEqual(game.candidates, base, "保存的是複本");
  assert.throws(() => { (game.candidates!.schedule as { day15Night: string }).day15Night = "skip"; }, TypeError);
  assert.throws(() => applyV2Command(createInitialV2GameState(), { commandId: "x", type: "advanceDay" }), /createV2Game/);

  // 呼叫端改傳不同口徑時，各模組一律拒絕，狀態不變。
  const dayOne = executeV2Action(game, { id: "coPlan", patientId: "A" });
  assert.throws(() => advanceV2Day(dayOne, quick.schedule), /不得切換/);
  assert.throws(() => recordV2FreeDialogue(dayOne, "A", { ...base.schedule, freeDialogueCountsAsVisit: true }), /不得切換/);
  assert.throws(() => executeV2EarlyEvent(dayOne, { id: "day1", choice: "acceptRules" }, { ...base.early, treatmentInvestigationCost: 0 }), /不得切換/);
  assert.throws(() => executeV2Action(dayOne, { id: "coPlan", patientId: "B" }, { policy: { ...base.post, professionalTreatmentDailyLimit: null } }), /不得切換/);

  const { log } = played(dawnGateRoute);
  const day14 = log[13].end;
  assert.throws(() => executeV2MidEvent(day14, { id: "makeupCore", core: "K1" }, { ...base.mid, coreMakeupLimit: "globalOnce" }), /不得切換/);
  const day15 = advanceV2Day(day14, base.schedule);
  assert.throws(() => beginV2Crisis(day15, { ...base.crisis, injuryTiming: "beforeMother" }, base.schedule), /不得切換/);
  assert.throws(() => beginV2Crisis(day15, base.crisis, { ...base.schedule, day15Night: "skip" }), /不得切換/);
  assert.throws(() => executeV2PostCrisisEvent(log[15].start, { id: "day16", choice: "repairEquipment" }, { ...base.post, treatmentInvestigationCost: 0 }), /不得切換/);
  assert.throws(() => executeV2FinalDayAction(log[20].start, { id: "organizeEvidence" }, { ...base.finalDay, organizeEvidenceCost: 0 }), /不得切換/);
  assert.throws(() => submitV2FinalReport(log[20].end, base.schedule, { ...base.report, goodEndingMaxM: 59 }), /不得切換/);

  // 整條路線的每一天都保留同一份候選設定。
  const stored = log[0].start.candidates;
  assert.deepEqual(stored, base);
  for (const { start, end } of log) {
    assert.equal(start.candidates, stored);
    assert.equal(end.candidates, stored);
  }
});

test("回歸：危機完成狀態集中驗證，缺少救援、母株方案或紀錄不一致時不能進入第 16 天", () => {
  const { log } = played(dawnGateRoute);
  const day15 = log[14].end;
  const crisis = day15.crisis!;
  assert.equal(advanceV2Day(day15, base.schedule).day, 16);
  const forged: Array<[string, V2GameState, RegExp]> = [
    ["缺少危機紀錄", { ...day15, crisis: undefined }, /危機尚未完成/],
    ["只有完成旗標", { ...log[14].start, crisisStage: "complete", day15CrisisCompleted: true }, /危機紀錄不完整/],
    ["缺少救援", { ...day15, crisis: { ...crisis, rescues: { A: crisis.rescues.A, B: crisis.rescues.B } } }, /危機紀錄不完整/],
    ["缺少母株方案", { ...day15, crisis: { ...crisis, motherPlan: undefined } }, /危機紀錄不完整/],
    ["缺少結算結果", { ...day15, crisis: { ...crisis, outcome: undefined } }, /危機紀錄不完整/],
    ["未知母株方案", { ...day15, crisis: { ...crisis, motherPlan: "ignore" as never } }, /危機紀錄不完整/],
    ["無效救援選項", { ...day15, crisis: { ...crisis, rescues: { ...crisis.rescues, C: "ignore" } } }, /救援紀錄無效/],
    ["路線與方案不符", { ...day15, crisis: { ...crisis, routes: { ...crisis.routes, support: true } } }, /路線紀錄與母株方案不一致/],
    ["傷害紀錄不符", { ...day15, crisis: { ...crisis, outcome: { ...crisis.outcome!, irreversibleInjuries: { A: true, B: false, C: false } } } }, /傷害紀錄/],
    ["目前狀態多出傷害", { ...day15, irreversibleInjuries: { A: false, B: true, C: false } }, /傷害紀錄與目前狀態不一致/],
    ["快照缺少 R", { ...day15, crisis: { ...crisis, outcome: { ...crisis.outcome!, R: { A: 0, B: 0 } as never } } }, /欄位不完整/],
    ["快照 R 超出範圍", { ...day15, crisis: { ...crisis, outcome: { ...crisis.outcome!, R: { A: 150, B: 0, C: 0 } } } }, /R 值無效/],
    ["快照 R 非數字", { ...day15, crisis: { ...crisis, outcome: { ...crisis.outcome!, R: { A: Number.NaN, B: 0, C: 0 } } } }, /R 值無效/],
    ["快照缺少傷害欄位", { ...day15, crisis: { ...crisis, outcome: { ...crisis.outcome!, irreversibleInjuries: { A: false, B: false } as never } } }, /欄位不完整/],
    ["傷害欄位非布林", { ...day15, irreversibleInjuries: { A: 0, B: false, C: false } as never }, /永久傷害紀錄無效/],
    ["快照多出病患", { ...day15, crisis: { ...crisis, outcome: { ...crisis.outcome!, R: { A: 0, B: 0, C: 0, D: 0 } as never } } }, /欄位不完整/]
  ];
  for (const [name, state, message] of forged) {
    const before = structuredClone(state);
    assert.throws(() => advanceV2Day(state, base.schedule), message, name);
    assert.deepEqual(state, before, name);
  }

  // 第 15 天夜間略過時沒有夜間結算可攔截，仍由換日本身的集中驗證拒絕。
  const skipped = with_({ schedule: { day15Night: "skip" } });
  const skipDay15 = playV2Route(dawnGateRoute, skipped).log[14].end;
  assert.throws(() => advanceV2Day({ ...skipDay15, crisis: { ...skipDay15.crisis!, motherPlan: undefined } }, skipped.schedule), /危機紀錄不完整/);
  assert.throws(() => advanceV2Day({ ...skipDay15, crisis: { ...skipDay15.crisis!, rescues: {} } }, skipped.schedule), /危機紀錄不完整/);

  // 已在第 16 天的狀態若缺少母株方案，通用行動、夜間結算、事件、換日與報告都會拒絕。
  const day16 = log[15].start;
  const broken = { ...day16, crisis: { ...day16.crisis!, motherPlan: undefined } };
  assert.throws(() => executeV2Action(broken, { id: "coPlan", patientId: "A" }, { policy: base.post }), /危機紀錄不完整/);
  assert.throws(() => settleV2Night(broken, base.schedule), /危機紀錄不完整/);
  assert.throws(() => executeV2PostCrisisEvent(broken, { id: "day16", choice: "repairEquipment" }, base.post), /危機紀錄不完整/);
  assert.throws(() => submitV2FinalReport({ ...log[20].end, crisis: { ...log[20].end.crisis!, motherPlan: undefined } }, base.schedule, base.report), /完整的危機結算紀錄/);
});

test("回歸：免費對話須通過危機驗證並遵守容器代理，依候選設定計入或不計入探訪", () => {
  for (const countsAsVisit of [true, false]) {
    const candidates = with_({ schedule: { freeDialogueCountsAsVisit: countsAsVisit, advanceWithRemainingAP: "allow" } });
    const label = countsAsVisit ? "計入探訪" : "不計探訪";

    // 危機前：主角可直接對話，不消耗 AP。
    const game = createV2Game(candidates);
    const talked = applyV2Command(game, { commandId: "talk", type: "freeDialogue", patientId: "C" });
    assert.equal(talked.ap, 5, label);
    assert.deepEqual(talked.visitedToday, countsAsVisit ? ["C"] : [], label);
    assert.equal(applyV2Command(talked, { commandId: "talk", type: "freeDialogue", patientId: "C" }), talked, label);
    const night = applyV2Command(talked, { commandId: "night", type: "settleNight" });
    const C = game.patients.C;
    assert.deepEqual(night.patients.C, countsAsVisit ? C : { ...C, H: C.H - 4, T: C.T - 3, R: C.R + 8 }, label);

    // 容器路線第 16 天：主角限於溫室，對話須由葉眠代理，並記錄代理照護。
    const white = playV2Route(whiteGardenRoute, candidates);
    assert.equal(white.report.ending, "05_white_garden", label);
    const day16 = white.log[15].start;
    assert.ok(day16.M < 60);
    assert.throws(() => applyV2Command(day16, { commandId: "self-talk", type: "freeDialogue", patientId: "A" }), /葉眠代理/, label);
    assert.throws(() => recordV2FreeDialogue(day16, "A", candidates.schedule), /葉眠代理/, label);
    const proxy = applyV2Command(day16, { commandId: "proxy-talk", type: "freeDialogue", patientId: "A", actor: "nurse" });
    assert.equal(proxy.ap, 5, label);
    assert.deepEqual(proxy.visitedToday, countsAsVisit ? ["A"] : [], label);
    assert.deepEqual(proxy.postCrisis.proxyCare, { day: 16, patients: ["A"] }, label);
    const proxyNight = applyV2Command(proxy, { commandId: "proxy-night", type: "settleNight" });
    const A = day16.patients.A;
    assert.deepEqual(proxyNight.patients.A, countsAsVisit ? A : { ...A, H: A.H - 4, T: A.T - 3, R: Math.min(100, A.R + 8) }, label);

    // 非容器路線第 16 天：主角可直接對話；危機紀錄不完整時拒絕。
    const dawn = playV2Route(dawnGateRoute, candidates);
    const dawn16 = dawn.log[15].start;
    assert.deepEqual(applyV2Command(dawn16, { commandId: "talk16", type: "freeDialogue", patientId: "B" }).visitedToday,
      countsAsVisit ? ["B"] : [], label);
    const broken = { ...dawn16, crisis: { ...dawn16.crisis!, motherPlan: undefined } };
    assert.throws(() => recordV2FreeDialogue(broken, "B", candidates.schedule), /危機紀錄不完整/, label);
    assert.throws(() => applyV2Command(broken, { commandId: "talk-broken", type: "freeDialogue", patientId: "B" }), /危機紀錄不完整/, label);
  }
});

test("回歸：人格計分、行動效果與指令紀錄原子提交，重送不重複計分，合法的重複通用行動照常執行", () => {
  const scoring = { choiceId: "co-plan", weight: "ordinary", scores: { I: 1 } } as const;
  const coPlanA = { type: "action", request: { id: "coPlan", patientId: "A" }, personality: scoring } as const;
  const game = createV2Game(base);

  const first = applyV2Command(game, { ...coPlanA, commandId: "c1" });
  assert.equal(first.ap, 4);
  assert.equal(first.personality.scores.I, 1);
  assert.deepEqual(first.commandIds, ["c1"]);
  assert.equal(applyV2Command(first, { ...coPlanA, commandId: "c1" }), first, "重送同一指令不再扣 AP 或計分");

  // 不同識別碼的相同通用行動是合法的重複操作。
  const second = applyV2Command(first, { ...coPlanA, commandId: "c2" });
  assert.equal(second.ap, 3);
  assert.equal(second.personality.scores.I, 2);
  assert.equal(second.patients.A.H, game.patients.A.H + 14);
  assert.deepEqual(second.personality.history.map(entry => entry.commandId), ["c1", "c2"]);

  // 行動失敗時不計分；計分失敗時行動效果也不套用。
  const before = structuredClone(second);
  assert.throws(() => applyV2Command(second, { commandId: "c3", type: "action", request: { id: "professionalTreatment", patientId: "A" }, personality: scoring }), /病歷/);
  assert.throws(() => applyV2Command(second, { ...coPlanA, commandId: "c4", personality: { ...scoring, scores: { E: 1, I: 1 } } }), /同軸/);
  assert.deepEqual(second, before);
  assert.throws(() => applyV2Command(second, { commandId: "c5", type: "advanceDay", personality: scoring } as never), /不能附帶人格計分/);

  // 直接呼叫底層計分時，同一指令識別碼也只能計分一次。
  const event = executeV2EarlyEvent(createInitialV2GameState(), { id: "day1", choice: "acceptRules" }, base.early);
  const once = recordV2PersonalityChoice(event, { ...scoring, commandId: "e1" });
  assert.throws(() => recordV2PersonalityChoice(once, { ...scoring, commandId: "e1" }), /不能重複計分/);
});

test("待決現況：專業治療每日上限只在危機後生效，危機前同病患可重複治療", () => {
  let state = executeV2EarlyEvent(skipTo(createInitialV2GameState(), 4), { id: "day4", choice: "negotiateRecords" }, base.early);
  state = executeV2Action(state, { id: "gentleCompanion", patientId: "B" });
  for (let count = 0; count < 3; count++) {
    state = executeV2Action(state, { id: "professionalTreatment", patientId: "B" }, { policy: base.post });
  }
  assert.equal(state.ap, 0);

  const day16 = played(dawnGateRoute).log[15].start;
  const once = executeV2Action(day16, { id: "professionalTreatment", patientId: "A" }, { policy: base.post });
  assert.throws(() => executeV2Action(once, { id: "professionalTreatment", patientId: "A" }, { policy: base.post }), /當日上限/);
});

test("待決現況：第 5 天追問未達信任門檻後，第 10 天主事件永久封鎖，只能以補做取得 K3", () => {
  let state = createInitialV2GameState();
  for (let day = 1; day <= 4; day++) {
    for (const id of ["A", "B", "A", "B", "A"] as const) state = executeV2Action(state, { id: "coPlan", patientId: id });
    state = advanceV2Day(state, base.schedule);
  }
  assert.ok(state.patients.C.T < 25);
  state = executeV2EarlyEvent(state, { id: "day5", choice: "askPhoto" }, base.early);
  assert.equal(state.earlyEvents.needsTrustFollowup, true);
  while (state.day < 10) {
    while (state.ap > 0) state = executeV2Action(state, { id: "listenMemory", patientId: "C" });
    state = advanceV2Day(state, base.schedule);
  }
  assert.ok(state.patients.C.T >= 50);
  assert.throws(() => executeV2MidEvent(state, { id: "day10", choice: "writeLetter" }, base.mid), /補信任事件/);
  const madeUp = executeV2MidEvent(state, { id: "makeupCore", core: "K3" }, base.mid);
  assert.equal(madeUp.cores.K3, true);
  assert.equal(madeUp.earlyEvents.needsTrustFollowup, true, "沒有任何模組函式清除此旗標");
});
