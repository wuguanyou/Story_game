import assert from "node:assert/strict";
import test from "node:test";
import { executeV2Action } from "./V2ActionEngine.js";
import { applyV2NumericEffect, createInitialV2GameState, spendV2AP } from "./V2GameState.js";

type Request = Parameters<typeof executeV2Action>[1];

const cases: readonly [Request, readonly [number, number, number, number], number, number][] = [
  [{ id: "rationalAnalysis", patientId: "B" }, [25, 28, 25, 10], 20, 0],
  [{ id: "gentleCompanion", patientId: "B" }, [17, 40, 25, 10], 20, 0],
  [{ id: "forcedPruning", patientId: "B", isViolation: true }, [33, 18, 38, 10], 20, 1],
  [{ id: "coPlan", patientId: "B" }, [22, 37, 22, 10], 20, 0],
  [{ id: "listenMemory", patientId: "B" }, [18, 42, 24, 10], 20, 0],
  [{ id: "professionalTreatment", patientId: "B" }, [30, 33, 20, 10], 20, 0],
  [{ id: "overpromise", patientId: "B" }, [15, 45, 35, 30], 20, 0],
  [{ id: "transferTherapy", patientId: "B" }, [37, 25, 15, 10], 35, 0],
  [{ id: "independentPractice", patientId: "B" }, [20, 35, 24, 0], 20, 0]
];

for (const [request, [H, T, R, D], M, W] of cases) {
  test(`V2 通用行動 ${request.id} 扣除 1 AP 並套用指定效果`, () => {
    const initial = createInitialV2GameState();
    const base = { ...initial, earlyEvents: { ...initial.earlyEvents, hasRecords: true, hasTransferDevice: true } };
    const state = applyV2NumericEffect(base, { patient: { id: "B", delta: { D: 10 } } });
    const updated = executeV2Action(state, request);
    assert.deepEqual(updated, {
      ...state, ap: 4, visitedToday: ["B"], M, W, patients: { ...state.patients, B: { H, T, R, D } }
    });
    assert.deepEqual(state, { ...base, patients: { ...base.patients, B: { H: 15, T: 30, R: 30, D: 10 } } });
  });
}

test("V2 專業治療檢查病歷及當前信任，T=25 可執行", () => {
  const base = createInitialV2GameState();
  const state = applyV2NumericEffect(base, { patient: { id: "B", delta: { T: -5 } } });
  const unlocked = { ...state, earlyEvents: { ...state.earlyEvents, hasRecords: true } };
  assert.equal(executeV2Action(unlocked, { id: "professionalTreatment", patientId: "B" })
    .patients.B.T, 28);
});

test("V2 強制修剪由呼叫端判定違規，僅違規時增加 W 並遵循上限", () => {
  const state = createInitialV2GameState();
  assert.equal(executeV2Action(state, { id: "forcedPruning", patientId: "A", isViolation: false }).W, 0);
  const nearLimit = applyV2NumericEffect(state, { W: 5 });
  assert.equal(executeV2Action(nearLimit, { id: "forcedPruning", patientId: "A", isViolation: true }).W, 5);
});

test("V2 拒絕 AP 不足、前置缺失與非法請求，所有狀態在失敗後保持原樣", () => {
  const state = createInitialV2GameState();
  const exhausted = spendV2AP(state, 5);
  const lowTrust = applyV2NumericEffect(state, { patient: { id: "B", delta: { T: -6 } } });
  const invalidCases: readonly [typeof state, Request, RegExp][] = [
    [exhausted, { id: "coPlan", patientId: "A" }, /AP 不足/],
    [state, { id: "professionalTreatment", patientId: "B" }, /需要病歷/],
    [{ ...lowTrust, earlyEvents: { ...lowTrust.earlyEvents, hasRecords: true } }, { id: "professionalTreatment", patientId: "B" }, /T≥25/],
    [state, { id: "transferTherapy", patientId: "A" }, /需要已解鎖設備/],
    [state, { id: "forcedPruning", patientId: "A" } as Request, /提供違規判定/],
    [state, { id: "toString", patientId: "A" } as unknown as Request, /未知的 V2 行動/],
    [state, { id: "coPlan", patientId: "Z" } as unknown as Request, /未知的病患/]
  ];
  for (const [input, request, message] of invalidCases) {
    const before = structuredClone(input);
    assert.throws(() => executeV2Action(input, request), message);
    assert.deepEqual(input, before);
  }
});
