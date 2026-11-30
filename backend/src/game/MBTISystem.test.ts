import assert from "node:assert/strict";
import { test } from "node:test";

import { createInitialGameState, type MBTIDimension } from "./GameState.js";
import { applyMBTIEffect } from "./MBTISystem.js";

const allDimensions: MBTIDimension[] = ["E", "I", "S", "N", "T", "F", "J", "P"];

test("累積各 MBTI 傾向分數且不修改其他維度與原始狀態", () => {
  const state = createInitialGameState();

  const first = applyMBTIEffect(state, { T: 2, J: 1 });
  assert.equal(first.mbti.T, 2);
  assert.equal(first.mbti.J, 1);
  assert.equal(first.mbti.F, 0);
  assert.equal(first.mbti.E, 0);
  assert.equal(state.mbti.T, 0);

  const second = applyMBTIEffect(first, { T: 3 });
  assert.equal(second.mbti.T, 5);

  const allUpdated = applyMBTIEffect(state, {
    E: 1, I: 2, S: 3, N: 4, T: 5, F: 6, J: 7, P: 8
  });
  assert.deepEqual(allUpdated.mbti, {
    E: 1, I: 2, S: 3, N: 4, T: 5, F: 6, J: 7, P: 8
  });
  assert.deepEqual(state.mbti, {
    E: 0, I: 0, S: 0, N: 0, T: 0, F: 0, J: 0, P: 0
  });
});

test("0 變化與空變更合法且分數維持不變", () => {
  const state = applyMBTIEffect(createInitialGameState(), { F: 3 });

  const zeroChange = applyMBTIEffect(state, { E: 0, F: 0, T: -0 });
  assert.deepEqual(zeroChange.mbti, state.mbti);

  const emptyChange = applyMBTIEffect(state, {});
  assert.deepEqual(emptyChange.mbti, state.mbti);
});

test("MBTI 鎖定後忽略所有分數累積", () => {
  const base = applyMBTIEffect(createInitialGameState(), { T: 5, J: 1 });
  const lockedState = { ...base, mbtiLocked: true };

  const result = applyMBTIEffect(lockedState, {
    E: 10, I: 10, S: 10, N: 10, T: 10, F: 10, J: 10, P: 10
  });
  assert.equal(result, lockedState);
  assert.deepEqual(result.mbti, {
    E: 0, I: 0, S: 0, N: 0, T: 5, F: 0, J: 1, P: 0
  });
});

test("MBTI 分數變化為負數、NaN、Infinity 或 -Infinity 時拋出錯誤且不改變原狀態", () => {
  const state = applyMBTIEffect(createInitialGameState(), { E: 2 });

  for (const bad of [-1, -0.001, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
    for (const dimension of allDimensions) {
      assert.throws(
        () => applyMBTIEffect(state, { [dimension]: bad }),
        /MBTI 分數變化必須是非負的有效數字/,
        `${dimension}: ${String(bad)}`
      );
    }
  }

  // 部分合法、部分非法的混合輸入同樣拒絕且不留下局部副作用
  assert.throws(
    () => applyMBTIEffect(state, { E: 1, F: Number.NaN }),
    /MBTI 分數變化必須是非負的有效數字/
  );
  assert.throws(
    () => applyMBTIEffect(state, { E: 1, P: Number.POSITIVE_INFINITY }),
    /MBTI 分數變化必須是非負的有效數字/
  );
  assert.deepEqual(state.mbti, {
    E: 2, I: 0, S: 0, N: 0, T: 0, F: 0, J: 0, P: 0
  });
});
