import assert from "node:assert/strict";
import { test } from "node:test";

import { createInitialGameState } from "./GameState.js";
import { applyPatientEffect } from "./PatientSystem.js";

test("更新指定病患數值且不影響其他病患與原始狀態", () => {
  const state = createInitialGameState();

  const updatedA = applyPatientEffect(state, "A", { healing: 20, trust: 15 });
  assert.equal(updatedA.patients.A.healing, 20);
  assert.equal(updatedA.patients.A.trust, 15);
  assert.equal(updatedA.patients.B.healing, 0);
  assert.equal(updatedA.patients.C.trust, 0);
  assert.equal(state.patients.A.healing, 0);

  // 單一欄位更新與空變更
  const trustOnly = applyPatientEffect(updatedA, "A", { trust: 5 });
  assert.equal(trustOnly.patients.A.healing, 20);
  assert.equal(trustOnly.patients.A.trust, 20);

  const healingOnly = applyPatientEffect(trustOnly, "B", { healing: 30 });
  assert.equal(healingOnly.patients.B.healing, 30);
  assert.equal(healingOnly.patients.B.trust, 0);
  assert.equal(healingOnly.patients.A.trust, 20);

  const unchanged = applyPatientEffect(healingOnly, "C", {});
  assert.deepEqual(unchanged.patients.C, { healing: 0, trust: 0 });
});

test("病患數值邊界限制在 0～100，包含精準邊界、極大有限數與 -0", () => {
  const state = createInitialGameState();

  // 超過上下限
  const mid = applyPatientEffect(state, "A", { healing: 20, trust: 15 });
  const clamped = applyPatientEffect(mid, "A", { healing: 200, trust: -100 });
  assert.equal(clamped.patients.A.healing, 100);
  assert.equal(clamped.patients.A.trust, 0);

  // 精準邊界 0 與 100
  const at100 = applyPatientEffect(state, "B", { healing: 100, trust: 100 });
  assert.deepEqual(at100.patients.B, { healing: 100, trust: 100 });

  const stayAt100 = applyPatientEffect(at100, "B", { healing: 1, trust: 0 });
  assert.deepEqual(stayAt100.patients.B, { healing: 100, trust: 100 });

  const backTo0 = applyPatientEffect(at100, "B", { healing: -100, trust: -100 });
  assert.deepEqual(backTo0.patients.B, { healing: 0, trust: 0 });

  const stayAt0 = applyPatientEffect(backTo0, "B", { healing: -1, trust: 0 });
  assert.deepEqual(stayAt0.patients.B, { healing: 0, trust: 0 });

  // 極大／極小有限數與 -0
  const extremeMax = applyPatientEffect(state, "C", {
    healing: Number.MAX_VALUE,
    trust: -Number.MAX_VALUE
  });
  assert.deepEqual(extremeMax.patients.C, { healing: 100, trust: 0 });

  const negativeZero = applyPatientEffect(state, "C", { healing: -0, trust: -0 });
  assert.equal(Object.is(negativeZero.patients.C.healing, 0), true);
  assert.equal(Object.is(negativeZero.patients.C.trust, 0), true);
});

test("病患數值變化為 NaN、Infinity 或 -Infinity 時拋出錯誤且不改變原狀態", () => {
  const state = applyPatientEffect(createInitialGameState(), "A", { healing: 40, trust: 50 });

  const invalidCases = [
    { healing: Number.NaN },
    { trust: Number.NaN },
    { healing: Number.POSITIVE_INFINITY },
    { healing: Number.NEGATIVE_INFINITY },
    { trust: Number.POSITIVE_INFINITY },
    { trust: Number.NEGATIVE_INFINITY },
    { healing: 10, trust: Number.NaN },
    { healing: Number.POSITIVE_INFINITY, trust: -5 }
  ];

  for (const changes of invalidCases) {
    assert.throws(
      () => applyPatientEffect(state, "A", changes),
      /病患數值變化必須是有效數字/
    );
  }

  assert.deepEqual(state.patients.A, { healing: 40, trust: 50 });
});
