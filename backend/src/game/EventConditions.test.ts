import assert from "node:assert/strict";
import { test } from "node:test";

import { createInitialGameState, type MBTIDimension } from "./GameState.js";
import { checkEventCondition, type EventCondition } from "./EventConditions.js";

test("day 與 flag 條件基本判斷且不修改原始狀態", () => {
  const state = createInitialGameState();

  assert.equal(checkEventCondition(state, { type: "day", value: 1 }), true);
  assert.equal(checkEventCondition(state, { type: "day", value: 5 }), false);

  assert.equal(checkEventCondition(state, { type: "flag", value: "test_event_completed" }), false);

  const completedState = {
    ...state,
    flags: ["test_event_completed"]
  };
  assert.equal(checkEventCondition(completedState, { type: "flag", value: "test_event_completed" }), true);
  assert.deepEqual(state.flags, []);
});

test("slot 條件依剩餘 AP 對應五個時段，AP 0、超出範圍與第 15 天皆不成立", () => {
  const slots = ["morning", "lateMorning", "afternoon", "evening", "night"] as const;
  const apToSlot: readonly [number, (typeof slots)[number]][] = [
    [5, "morning"],
    [4, "lateMorning"],
    [3, "afternoon"],
    [2, "evening"],
    [1, "night"]
  ];

  for (const [ap, expected] of apToSlot) {
    const state = { ...createInitialGameState(), day: 3, ap };
    for (const slot of slots) {
      assert.equal(
        checkEventCondition(state, { type: "slot", value: slot }),
        slot === expected,
        `AP ${ap} 對 ${slot}`
      );
    }
  }

  for (const ap of [0, -1, 6]) {
    const state = { ...createInitialGameState(), day: 3, ap };
    for (const slot of slots) {
      assert.equal(checkEventCondition(state, { type: "slot", value: slot }), false, `AP ${ap} 對 ${slot}`);
    }
  }

  for (const ap of [0, 5]) {
    const day15 = { ...createInitialGameState(), day: 15, ap, mbtiLocked: true };
    for (const slot of slots) {
      assert.equal(
        checkEventCondition(day15, { type: "slot", value: slot }),
        false,
        `第 15 天 AP ${ap} 對 ${slot}`
      );
    }
  }
});

test("lockedPreference 僅在 MBTI 已鎖定且嚴格高於相反傾向時成立，同分不成立", () => {
  const pairs: readonly [MBTIDimension, MBTIDimension][] = [
    ["E", "I"],
    ["S", "N"],
    ["T", "F"],
    ["J", "P"]
  ];

  // 未鎖定時即使有嚴格優勢也不成立
  const unlocked = createInitialGameState();
  unlocked.mbti.E = 5;
  unlocked.mbti.S = 3;
  unlocked.mbti.T = 2;
  unlocked.mbti.J = 1;
  for (const [left, right] of pairs) {
    assert.equal(checkEventCondition(unlocked, { type: "lockedPreference", value: left }), false);
    assert.equal(checkEventCondition(unlocked, { type: "lockedPreference", value: right }), false);
  }

  // 已鎖定且皆為 0（同分）不成立
  const lockedZero = { ...createInitialGameState(), mbtiLocked: true };
  for (const [left, right] of pairs) {
    assert.equal(checkEventCondition(lockedZero, { type: "lockedPreference", value: left }), false);
    assert.equal(checkEventCondition(lockedZero, { type: "lockedPreference", value: right }), false);
  }

  // 已鎖定且非零同分不成立
  const lockedTied = {
    ...createInitialGameState(),
    mbtiLocked: true,
    mbti: { E: 4, I: 4, S: 2, N: 2, T: 1, F: 1, J: 7, P: 7 }
  };
  for (const [left, right] of pairs) {
    assert.equal(checkEventCondition(lockedTied, { type: "lockedPreference", value: left }), false);
    assert.equal(checkEventCondition(lockedTied, { type: "lockedPreference", value: right }), false);
  }

  // 逐組驗證嚴格高於相反傾向，且不影響其他軸向
  for (const [left, right] of pairs) {
    const leftWins = {
      ...createInitialGameState(),
      mbtiLocked: true,
      mbti: { ...createInitialGameState().mbti, [left]: 3, [right]: 2 }
    };
    assert.equal(checkEventCondition(leftWins, { type: "lockedPreference", value: left }), true);
    assert.equal(checkEventCondition(leftWins, { type: "lockedPreference", value: right }), false);

    const rightWins = {
      ...createInitialGameState(),
      mbtiLocked: true,
      mbti: { ...createInitialGameState().mbti, [left]: 2, [right]: 3 }
    };
    assert.equal(checkEventCondition(rightWins, { type: "lockedPreference", value: left }), false);
    assert.equal(checkEventCondition(rightWins, { type: "lockedPreference", value: right }), true);

    for (const [otherLeft, otherRight] of pairs) {
      if (otherLeft === left) continue;
      assert.equal(checkEventCondition(leftWins, { type: "lockedPreference", value: otherLeft }), false);
      assert.equal(checkEventCondition(leftWins, { type: "lockedPreference", value: otherRight }), false);
    }
  }
});

test("patient 條件涵蓋大於、等於、小於門檻與極端門檻，且各病患彼此獨立", () => {
  const state = createInitialGameState();
  const patientState = {
    ...state,
    patients: {
      ...state.patients,
      A: { healing: 35, trust: 60 },
      C: { healing: 100, trust: 50 }
    }
  };

  assert.equal(checkEventCondition(patientState, { type: "patient", patientId: "A", field: "trust", minimum: 50 }), true);
  assert.equal(checkEventCondition(patientState, { type: "patient", patientId: "A", field: "trust", minimum: 60 }), true);
  assert.equal(checkEventCondition(patientState, { type: "patient", patientId: "A", field: "trust", minimum: 61 }), false);
  assert.equal(checkEventCondition(patientState, { type: "patient", patientId: "A", field: "trust", minimum: 70 }), false);
  assert.equal(checkEventCondition(patientState, { type: "patient", patientId: "A", field: "healing", minimum: 30 }), true);
  assert.equal(checkEventCondition(patientState, { type: "patient", patientId: "A", field: "healing", minimum: 35 }), true);
  assert.equal(checkEventCondition(patientState, { type: "patient", patientId: "A", field: "healing", minimum: 36 }), false);

  // 邊界門檻：0、負數、100、超過 100
  assert.equal(checkEventCondition(state, { type: "patient", patientId: "B", field: "trust", minimum: 0 }), true);
  assert.equal(checkEventCondition(state, { type: "patient", patientId: "B", field: "trust", minimum: -10 }), true);
  assert.equal(checkEventCondition(patientState, { type: "patient", patientId: "B", field: "trust", minimum: 50 }), false);
  assert.equal(checkEventCondition(patientState, { type: "patient", patientId: "C", field: "trust", minimum: 50 }), true);
  assert.equal(checkEventCondition(patientState, { type: "patient", patientId: "C", field: "trust", minimum: 51 }), false);
  assert.equal(checkEventCondition(patientState, { type: "patient", patientId: "C", field: "healing", minimum: 100 }), true);
  assert.equal(checkEventCondition(patientState, { type: "patient", patientId: "C", field: "healing", minimum: 101 }), false);

  // 原始狀態未受修改
  assert.equal(state.patients.A.trust, 0);
});

test("all 與 any 複合條件、空條件陣列與多層巢狀條件", () => {
  const state = createInitialGameState();
  const patientState = {
    ...state,
    patients: {
      ...state.patients,
      A: { healing: 35, trust: 60 }
    }
  };

  // 基本 AND / OR 與空條件
  const andCondition: EventCondition = {
    type: "all",
    conditions: [
      { type: "day", value: 1 },
      { type: "patient", patientId: "A", field: "trust", minimum: 50 }
    ]
  };
  assert.equal(checkEventCondition(state, andCondition), false);
  assert.equal(checkEventCondition(patientState, andCondition), true);

  assert.equal(checkEventCondition(state, {
    type: "any",
    conditions: [
      { type: "day", value: 5 },
      { type: "day", value: 1 }
    ]
  }), true);
  assert.equal(checkEventCondition(state, {
    type: "any",
    conditions: [
      { type: "day", value: 5 },
      { type: "flag", value: "missing" }
    ]
  }), false);
  assert.equal(checkEventCondition(state, { type: "all", conditions: [] }), false);
  assert.equal(checkEventCondition(state, { type: "any", conditions: [] }), false);

  // 巢狀：all 包含 any
  const allWithAny: EventCondition = {
    type: "all",
    conditions: [
      { type: "day", value: 15 },
      {
        type: "any",
        conditions: [
          { type: "lockedPreference", value: "F" },
          { type: "patient", patientId: "A", field: "trust", minimum: 50 }
        ]
      }
    ]
  };
  const day15Base = { ...createInitialGameState(), day: 15, ap: 0, mbtiLocked: true };
  assert.equal(checkEventCondition(day15Base, allWithAny), false);
  assert.equal(
    checkEventCondition({ ...day15Base, mbti: { ...day15Base.mbti, F: 2 } }, allWithAny),
    true
  );
  assert.equal(
    checkEventCondition({
      ...day15Base,
      patients: { ...day15Base.patients, A: { healing: 0, trust: 50 } }
    }, allWithAny),
    true
  );
  assert.equal(
    checkEventCondition({ ...day15Base, day: 14, mbti: { ...day15Base.mbti, F: 2 } }, allWithAny),
    false
  );

  // 巢狀：any 包含 all（三層混合）
  const deepNested: EventCondition = {
    type: "any",
    conditions: [
      {
        type: "all",
        conditions: [
          { type: "day", value: 1 },
          { type: "slot", value: "evening" }
        ]
      },
      {
        type: "all",
        conditions: [
          { type: "flag", value: "day15_event_completed" },
          {
            type: "any",
            conditions: [
              { type: "lockedPreference", value: "N" },
              {
                type: "all",
                conditions: [
                  { type: "day", value: 16 },
                  { type: "slot", value: "morning" }
                ]
              }
            ]
          }
        ]
      }
    ]
  };
  assert.equal(checkEventCondition(state, deepNested), false);
  assert.equal(checkEventCondition({ ...state, ap: 2 }, deepNested), true);
  assert.equal(
    checkEventCondition({
      ...state,
      day: 16,
      ap: 5,
      mbtiLocked: true,
      flags: ["day15_event_completed"]
    }, deepNested),
    true
  );
  assert.equal(
    checkEventCondition({
      ...state,
      day: 16,
      ap: 4,
      mbtiLocked: true,
      flags: ["day15_event_completed"]
    }, deepNested),
    false
  );

  // 巢狀空陣列行為
  assert.equal(checkEventCondition(state, {
    type: "all",
    conditions: [{ type: "day", value: 1 }, { type: "any", conditions: [] }]
  }), false);
  assert.equal(checkEventCondition(state, {
    type: "any",
    conditions: [{ type: "all", conditions: [] }, { type: "day", value: 1 }]
  }), true);
  assert.equal(checkEventCondition(state, {
    type: "any",
    conditions: [{ type: "all", conditions: [] }, { type: "any", conditions: [] }]
  }), false);
});
