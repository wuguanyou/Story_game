import assert from "node:assert/strict";
import test from "node:test";
import { executeV2Action } from "./V2ActionEngine.js";
import { beginV2Crisis, finishV2Rescues, rescueV2Patient, resolveV2MotherPlant, type V2CrisisPolicy } from "./V2Crisis.js";
import { createInitialV2GameState, spendV2AP, type V2GameState } from "./V2GameState.js";
import { lockV2Personality } from "./V2Personality.js";
import { advanceV2Day, recordV2FreeDialogue, recordV2Visit, settleV2Night, type V2SchedulePolicy } from "./V2Schedule.js";

const allowEarly: V2SchedulePolicy = {
  advanceWithRemainingAP: "allow",
  freeDialogueCountsAsVisit: false,
  day15Night: "skip",
  day21Night: "skip", personalityTies: "unresolved"
};
const requireEmpty: V2SchedulePolicy = { ...allowEarly, advanceWithRemainingAP: "requireEmpty" };

const crisisPolicy: V2CrisisPolicy = {
  injuryTiming: "afterMother", evacuationRequiresBackup: false,
  entryClamping: "combined", skillWindow: "anyRescue", motherLoadBounds: null
};

// 透過正式危機模組完成第 15 天：入場、三人救援、關閉裝置。
function resolveCrisis(day15: V2GameState, schedule: V2SchedulePolicy): V2GameState {
  let state = beginV2Crisis(day15, crisisPolicy, schedule);
  state = rescueV2Patient(state, { patientId: "A", choice: "wait" });
  state = rescueV2Patient(state, { patientId: "B", choice: "acceptClinging" });
  state = rescueV2Patient(state, { patientId: "C", choice: "accompany" });
  return resolveV2MotherPlant(finishV2Rescues(state), "shutdown");
}

for (const patientId of ["A", "B", "C"] as const) {
  test(`探訪 ${patientId} 時只有另外兩位受到忽略，M=59 無額外 R`, () => {
    const base = { ...createInitialV2GameState(), M: 59 };
    const visited = recordV2Visit(base, patientId);
    assert.deepEqual(recordV2Visit(visited, patientId).visitedToday, [patientId]);
    const settled = settleV2Night(visited, allowEarly);
    for (const id of ["A", "B", "C"] as const) {
      const { H, T, R, D } = base.patients[id];
      assert.deepEqual(settled.patients[id], id === patientId
        ? { H, T, R, D }
        : { H: H - 4, T: T - 3, R: R + 8, D });
    }
    assert.deepEqual(base.visitedToday, []);
    assert.equal(visited.nightSettled, false);
  });
}

test("M=60 時所有病患 R+5，忽略者效果疊加並遵守數值邊界", () => {
  const base = createInitialV2GameState();
  const input = recordV2Visit({
    ...base, M: 60, patients: { ...base.patients, C: { H: 1, T: 2, R: 95, D: 30 } }
  }, "A");
  const result = settleV2Night(input, allowEarly);
  assert.deepEqual(result.patients, {
    A: { H: 20, T: 10, R: 30, D: 0 },
    B: { H: 11, T: 27, R: 43, D: 0 },
    C: { H: 0, T: 0, R: 100, D: 30 }
  });
  assert.equal(result.M, 60);
  assert.deepEqual(result.irreversibleInjuries, { A: false, B: false, C: true });
});

test("平日僅在夜間結算達 R=100 時新增傷害，降低 R 後仍可照護", () => {
  const base = createInitialV2GameState();
  const input = {
    ...base, M: 90,
    patients: { A: { ...base.patients.A, R: 86 }, B: { ...base.patients.B, R: 87 }, C: base.patients.C }
  };
  const day2 = advanceV2Day(input, allowEarly);
  assert.equal(day2.patients.A.R, 99);
  assert.equal(day2.patients.B.R, 100);
  assert.deepEqual(day2.irreversibleInjuries, { A: false, B: true, C: false });
  const cared = executeV2Action(day2, { id: "coPlan", patientId: "B" });
  assert.equal(cared.patients.B.R, 92);
  assert.equal(cared.irreversibleInjuries.B, true);
  assert.equal(input.irreversibleInjuries.B, false);
});

test("危機後平日可新增傷害並繼續換日，危機快照仍保留當時結果", () => {
  const base = createInitialV2GameState();
  const day15 = resolveCrisis(lockV2Personality({ ...base, day: 15, ap: 0 }, "unresolved"), allowEarly);
  const day16 = advanceV2Day(day15, allowEarly);
  const input = { ...day16, patients: { ...day16.patients, C: { ...day16.patients.C, R: 92 } } };
  const day17 = advanceV2Day(input, allowEarly);
  assert.equal(day17.irreversibleInjuries.C, true);
  assert.equal(day17.crisis?.outcome?.irreversibleInjuries.C, false);
  assert.equal(advanceV2Day(day17, allowEarly).day, 18);
});

test("第 15 天夜間即使 R 升至 100 仍沿用既有危機檢查時點", () => {
  const base = createInitialV2GameState();
  const schedule: V2SchedulePolicy = { ...allowEarly, day15Night: "afterCrisis" };
  const day15 = resolveCrisis(lockV2Personality({ ...base, day: 15, ap: 0 }, "unresolved"), schedule);
  const input = { ...day15, patients: { ...day15.patients, C: { ...day15.patients.C, R: 92 } } };
  const day16 = advanceV2Day(input, schedule);
  assert.equal(day16.patients.C.R, 100);
  assert.equal(day16.irreversibleInjuries.C, false);
});

test("成功通用行動記錄探訪，免費對話依候選設定，失敗行動不記錄", () => {
  const base = createInitialV2GameState();
  const visited = executeV2Action(base, { id: "coPlan", patientId: "B" });
  assert.equal(visited.ap, 4);
  assert.deepEqual(visited.visitedToday, ["B"]);
  assert.equal(recordV2FreeDialogue(visited, "A", allowEarly), visited);
  const withDialogue = recordV2FreeDialogue(visited, "A", { ...allowEarly, freeDialogueCountsAsVisit: true });
  assert.deepEqual(withDialogue.visitedToday, ["B", "A"]);
  assert.equal(withDialogue.ap, 4);
  assert.throws(() => executeV2Action(base, { id: "transferTherapy", patientId: "C" }), /需要已解鎖設備/);
  assert.deepEqual(base.visitedToday, []);
});

test("同一日只結算一次，結算後拒絕通用行動與補記探訪，換日不重扣", () => {
  const settled = settleV2Night(createInitialV2GameState(), allowEarly);
  const before = structuredClone(settled);
  assert.throws(() => settleV2Night(settled, allowEarly), /今日夜間已結算/);
  assert.throws(() => recordV2Visit(settled, "A"), /今日已結算/);
  assert.throws(() => executeV2Action(settled, { id: "coPlan", patientId: "A" }), /今日已結算/);
  const next = advanceV2Day(settled, allowEarly);
  assert.deepEqual(next.patients, settled.patients);
  assert.equal(next.day, 2);
  assert.equal(next.ap, 5);
  assert.equal(next.nightSettled, false);
  assert.deepEqual(settled, before);
});

test("一般日是否可在 AP 有剩餘時結算及換日由候選設定決定", () => {
  const state = recordV2Visit(createInitialV2GameState(), "A");
  const before = structuredClone(state);
  assert.throws(() => advanceV2Day(state, requireEmpty), /尚有 AP/);
  assert.throws(() => settleV2Night(state, requireEmpty), /尚有 AP/);
  assert.deepEqual(state, before);
  const early = advanceV2Day(state, allowEarly);
  const full = advanceV2Day(spendV2AP(state, 5), requireEmpty);
  assert.deepEqual(early, full);
  assert.equal(early.day, 2);
  assert.deepEqual(early.visitedToday, []);
});

test("Day 14→15 歸零 AP，危機期間禁止通用行動，後端危機未完成不能進 Day 16", () => {
  const day14 = recordV2Visit({ ...createInitialV2GameState(), day: 14 }, "B");
  const day15 = advanceV2Day(day14, allowEarly);
  assert.equal(day15.day, 15);
  assert.equal(day15.ap, 0);
  assert.deepEqual(day15.visitedToday, []);
  assert.equal(day15.patients.A.H, 16);
  const before = structuredClone(day15);
  assert.throws(() => executeV2Action(day15, { id: "coPlan", patientId: "B" }), /第 15 天/);
  assert.throws(() => settleV2Night(day15, allowEarly), /略過第 15 天/);
  assert.throws(() => advanceV2Day(day15, allowEarly), /危機尚未完成/);
  assert.deepEqual(day15, before);

  // 只標記完成旗標而缺少救援與母株紀錄時仍不能換日。
  assert.throws(() => advanceV2Day({ ...day15, day15CrisisCompleted: true, crisisStage: "complete" as const }, allowEarly),
    /危機紀錄不完整|危機尚未完成/);
  const resolved = resolveCrisis(day15, allowEarly);
  const day16 = advanceV2Day(resolved, allowEarly);
  assert.equal(day16.day, 16);
  assert.equal(day16.ap, 5);
  assert.deepEqual(day16.patients, resolved.patients, "略過第 15 天夜間時不套用忽略");
});

test("Day 15 可設定在危機前或後結算，兩者都不重扣", () => {
  const day15 = lockV2Personality({ ...createInitialV2GameState(), day: 15, ap: 0 }, "unresolved");
  const beforePolicy = { ...allowEarly, day15Night: "beforeCrisis" } as const;
  const afterPolicy = { ...allowEarly, day15Night: "afterCrisis" } as const;
  const crisisComplete = resolveCrisis(day15, afterPolicy);
  assert.throws(() => settleV2Night(day15, afterPolicy), /不是所選/);
  assert.throws(() => settleV2Night(crisisComplete, beforePolicy), /不得更改/);
  assert.throws(() => advanceV2Day(crisisComplete, beforePolicy), /不得更改/);
  const preSettled = settleV2Night(day15, beforePolicy);
  const preCrisis = resolveCrisis(preSettled, beforePolicy);
  assert.throws(() => settleV2Night(preCrisis, beforePolicy), /今日夜間已結算/);
  const preResult = advanceV2Day(preCrisis, beforePolicy);
  const postResult = advanceV2Day(crisisComplete, afterPolicy);
  assert.deepEqual(preResult.patients, postResult.patients);
  assert.equal(postResult.patients.A.H, 16, "只套用一次夜間忽略");
  assert.equal(postResult.patients.A.R, 38);
});

test("Day 20→21 補滿 AP，最後一天結算由候選設定控制且不得進 Day 22", () => {
  let day20 = advanceV2Day(resolveCrisis(lockV2Personality({ ...createInitialV2GameState(), day: 15, ap: 0 }, "unresolved"), allowEarly), allowEarly);
  while (day20.day < 20) day20 = advanceV2Day(executeV2Action(day20, { id: "coPlan", patientId: "A" }), allowEarly);
  day20 = spendV2AP(day20, 5);
  assert.ok(day20.patients.A.H >= 8);
  const day21 = advanceV2Day(day20, requireEmpty);
  assert.equal(day21.day, 21);
  assert.equal(day21.ap, 5);
  assert.equal(day21.patients.A.H, day20.patients.A.H - 4);
  assert.throws(() => settleV2Night(day21, requireEmpty), /略過第 21 天/);
  const beforeReport = { ...requireEmpty, day21Night: "beforeReport" } as const;
  const finalNight = settleV2Night(day21, beforeReport);
  assert.equal(finalNight.patients.A.H, day21.patients.A.H - 4);
  assert.throws(() => settleV2Night(finalNight, beforeReport), /今日夜間已結算/);
  const before = structuredClone(finalNight);
  assert.throws(() => advanceV2Day(finalNight, beforeReport), /最後一天/);
  assert.deepEqual(finalNight, before);
});

test("日程候選設定缺欄位時拒絕執行", () => {
  assert.throws(() => advanceV2Day(createInitialV2GameState(), {} as V2SchedulePolicy), /完整的 V2 日程候選設定/);
});

test("免費對話即使不計探訪也拒絕非法病患與結算後呼叫", () => {
  const state = createInitialV2GameState();
  const settled = settleV2Night(state, allowEarly);
  const before = structuredClone(settled);

  for (const freeDialogueCountsAsVisit of [false, true]) {
    const policy = { ...allowEarly, freeDialogueCountsAsVisit };
    const invalidPatient = "Z" as Parameters<typeof recordV2FreeDialogue>[1];
    assert.throws(() => recordV2FreeDialogue(state, invalidPatient, policy), /未知的病患/);
    assert.throws(() => recordV2FreeDialogue(settled, "A", policy), /今日已結算/);
  }

  assert.equal(recordV2FreeDialogue(state, "A", allowEarly), state);
  assert.deepEqual(state, createInitialV2GameState());
  assert.deepEqual(settled, before);
});
