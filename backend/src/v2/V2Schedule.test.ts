import assert from "node:assert/strict";
import test from "node:test";
import { executeV2Action } from "./V2ActionEngine.js";
import { createInitialV2GameState, spendV2AP } from "./V2GameState.js";
import { advanceV2Day, recordV2FreeDialogue, recordV2Visit, settleV2Night, type V2SchedulePolicy } from "./V2Schedule.js";

const allowEarly: V2SchedulePolicy = {
  advanceWithRemainingAP: "allow",
  freeDialogueCountsAsVisit: false,
  day15Night: "skip",
  day21Night: "skip", personalityTies: "unresolved"
};
const requireEmpty: V2SchedulePolicy = { ...allowEarly, advanceWithRemainingAP: "requireEmpty" };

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

  // 以伺服器端測試資料模擬未來危機模組的輸出。
  const day16 = advanceV2Day({ ...day15, day15CrisisCompleted: true, crisisStage: "complete" as const }, allowEarly);
  assert.equal(day16.day, 16);
  assert.equal(day16.ap, 5);
  assert.deepEqual(day16.patients, day15.patients);
});

test("Day 15 可設定在危機前或後結算，兩者都不重扣", () => {
  const day15 = { ...createInitialV2GameState(), day: 15, ap: 0 };
  const crisisComplete = { ...day15, day15CrisisCompleted: true, crisisStage: "complete" as const };
  const beforePolicy = { ...allowEarly, day15Night: "beforeCrisis" } as const;
  const afterPolicy = { ...allowEarly, day15Night: "afterCrisis" } as const;
  assert.throws(() => settleV2Night(day15, afterPolicy), /不是所選/);
  assert.throws(() => settleV2Night(crisisComplete, beforePolicy), /不是所選/);
  assert.throws(() => advanceV2Day(crisisComplete, beforePolicy), /危機前完成/);
  const preSettled = settleV2Night(day15, beforePolicy);
  const preResult = advanceV2Day({ ...preSettled, day15CrisisCompleted: true, crisisStage: "complete" }, beforePolicy);
  const postResult = advanceV2Day(crisisComplete, afterPolicy);
  assert.deepEqual(preResult, postResult);
  assert.equal(postResult.patients.A.R, 33);
});

test("Day 20→21 補滿 AP，最後一天結算由候選設定控制且不得進 Day 22", () => {
  const day21 = advanceV2Day({ ...createInitialV2GameState(), day: 20, ap: 0 }, requireEmpty);
  assert.equal(day21.day, 21);
  assert.equal(day21.ap, 5);
  assert.equal(day21.patients.A.H, 16);
  assert.throws(() => settleV2Night(day21, requireEmpty), /略過第 21 天/);
  const beforeReport = { ...requireEmpty, day21Night: "beforeReport" } as const;
  const finalNight = settleV2Night(day21, beforeReport);
  assert.equal(finalNight.patients.A.H, 12);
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
