import assert from "node:assert/strict";
import test from "node:test";
import { V2_ACTIONS } from "./V2Actions.js";
import { applyV2NumericEffect, createInitialV2GameState, spendV2AP } from "./V2GameState.js";

test("V2 初始值符合企劃，證據與核心標記均未取得", () => {
  assert.deepEqual(createInitialV2GameState(), {
    day: 1, ap: 5, M: 20, W: 0,
    visitedToday: [], nightSettled: false, day15CrisisCompleted: false,
    crisisStage: "inactive", personalitySkillUsed: false,
    irreversibleInjuries: { A: false, B: false, C: false },
    personality: {
      scores: { E: 0, I: 0, S: 0, N: 0, T: 0, F: 0, J: 0, P: 0 },
      history: [], locked: null
    },
    patients: {
      A: { H: 20, T: 10, R: 25, D: 0 },
      B: { H: 15, T: 30, R: 30, D: 0 },
      C: { H: 10, T: 5, R: 40, D: 0 }
    },
    earlyEvents: {
      choices: {}, hasRecords: false, hasTransferDevice: false, externalBackupBooked: false,
      earlyArchiveRestriction: false, tapeExposed: false, westWingInquiry: false, nightWarningHeard: false,
      sisterDisclosed: false, needsTrustFollowup: false, practicedIndependence: false, tapeExplanationHeard: false
    },
    midEvents: {
      choices: {},
      coreMakeups: [],
      nurseAssistance: false,
      basementKey: false,
      isolationReady: false,
      externalBackupBooked: false,
      childhoodFlashback: false,
      originExplained: false
    },
    postCrisis: { choices: {}, referralArranged: false, stay: false, publish: false },
    evidence: { E1: false, E2: false, E3: false, E4: false, E5: false },
    cores: { K1: false, K2: false, K3: false }
  });
});

test("V2 每局擁有獨立狀態，單一病患效果不修改原狀態或其他病患", () => {
  const first = createInitialV2GameState();
  const second = createInitialV2GameState();
  assert.notEqual(first.patients, second.patients);
  for (const id of ["A", "B", "C"] as const) {
    assert.notEqual(first.patients[id], second.patients[id]);
  }
  assert.notEqual(first.evidence, second.evidence);
  assert.notEqual(first.cores, second.cores);

  const updated = applyV2NumericEffect(first, { patient: { id: "B", delta: { T: 12 } }, W: 1 });
  assert.deepEqual(updated.patients.B, { H: 15, T: 42, R: 30, D: 0 });
  assert.deepEqual(updated.patients.A, first.patients.A);
  assert.deepEqual(updated.patients.C, first.patients.C);
  assert.equal(updated.W, 1);
  assert.deepEqual(first, second);
});

test("V2 病患及 W 截值，M 只檢查有限數值並保留未定案的上下限", () => {
  const state = createInitialV2GameState();
  const high = applyV2NumericEffect(state, {
    patient: { id: "A", delta: { H: 200, T: 200, R: 200, D: 200 } },
    W: 10, M: 105
  });
  assert.deepEqual(high.patients.A, { H: 100, T: 100, R: 100, D: 100 });
  assert.equal(high.W, 5);
  assert.equal(high.M, 125);

  const low = applyV2NumericEffect(high, {
    patient: { id: "A", delta: { H: -200, T: -200, R: -200, D: -200 } },
    W: -10, M: -150
  });
  assert.deepEqual(low.patients.A, { H: 0, T: 0, R: 0, D: 0 });
  assert.equal(low.W, 0);
  assert.equal(low.M, -25);
});

test("V2 數值效果拒絕非有限變化量及 M 溢位，原狀態保持完整", () => {
  const state = createInitialV2GameState();
  for (const value of [NaN, Infinity, -Infinity]) {
    for (const field of ["H", "T", "R", "D"] as const) {
      assert.throws(() => applyV2NumericEffect(state, {
        patient: { id: "C", delta: { [field]: value } }, W: 1
      }), /變化量必須是有限數字/);
    }
    assert.throws(() => applyV2NumericEffect(state, { M: value }), /M 的變化量/);
    assert.throws(() => applyV2NumericEffect(state, { W: value }), /W 的變化量/);
  }
  const largeM = applyV2NumericEffect(state, { M: Number.MAX_VALUE });
  assert.throws(() => applyV2NumericEffect(largeM, { M: Number.MAX_VALUE }), /M 的結果/);
  assert.deepEqual(state, createInitialV2GameState());
});

test("V2 AP 支援零與多點成本，餘額不足及非法成本會被拒絕", () => {
  const state = createInitialV2GameState();
  assert.equal(spendV2AP(state, 0).ap, 5);
  assert.equal(spendV2AP(state, 2).ap, 3);
  const exhausted = spendV2AP(state, 5);
  assert.equal(exhausted.ap, 0);
  assert.equal(spendV2AP(exhausted, 0).ap, 0);
  assert.throws(() => spendV2AP(exhausted, 1), /AP 不足/);
  assert.throws(() => spendV2AP(state, 6), /AP 不足/);
  for (const cost of [-1, 0.5, NaN, Infinity, -Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => spendV2AP(state, cost), /非負安全整數/);
  }
  assert.deepEqual(state, createInitialV2GameState());
});

test("V2 行動目錄記錄九種 1 AP 行動及企劃指定的效果和前置資料", () => {
  assert.deepEqual(Object.values(V2_ACTIONS).map(action => action.apCost), Array(9).fill(1));
  assert.deepEqual(Object.values(V2_ACTIONS).map(action => action.patientDelta), [
    { H: 10, T: -2, R: -5 },
    { H: 2, T: 10, R: -5 },
    { H: 18, T: -12, R: 8 },
    { H: 7, T: 7, R: -8 },
    { H: 3, T: 12, R: -6 },
    { H: 15, T: 3, R: -10 },
    { H: 0, T: 15, R: 5, D: 20 },
    { H: 22, T: -5, R: -15 },
    { H: 5, T: 5, R: -6, D: -15 }
  ]);
  assert.equal(V2_ACTIONS.forcedPruning.warningOnViolation, 1);
  assert.deepEqual(V2_ACTIONS.professionalTreatment.prerequisites, { records: true, minTrust: 25 });
  assert.deepEqual(V2_ACTIONS.transferTherapy.prerequisites, { transferDevice: true });
  assert.deepEqual(V2_ACTIONS.transferTherapy.globalDelta, { M: 15 });
});
