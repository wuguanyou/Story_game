import assert from "node:assert/strict";
import test from "node:test";
import type { MBTIScores } from "../game/GameState.js";
import { beginV2Crisis, finishV2Rescues, rescueV2Patient, resolveV2MotherPlant, type V2CrisisPolicy } from "./V2Crisis.js";
import { createInitialV2GameState } from "./V2GameState.js";
import { lockV2Personality, recordV2PersonalityChoice, type V2PersonalityType } from "./V2Personality.js";
import { useV2PersonalitySkill, V2_PERSONALITY_SKILLS } from "./V2PersonalitySkills.js";
import { advanceV2Day, type V2SchedulePolicy } from "./V2Schedule.js";

const policy: V2SchedulePolicy = {
  advanceWithRemainingAP: "allow", freeDialogueCountsAsVisit: false,
  day15Night: "skip", day21Night: "skip", personalityTies: "lastRelatedChoice"
};

const crisisPolicy: V2CrisisPolicy = {
  injuryTiming: "afterMother", evacuationRequiresBackup: false,
  entryClamping: "combined", skillWindow: "anyRescue", motherLoadBounds: null
};

function lockedType(type: V2PersonalityType) {
  const scores = Object.fromEntries([...type].map(dimension => [dimension, 1])) as Partial<MBTIScores>;
  const game = recordV2PersonalityChoice({ ...createInitialV2GameState(), day: 14 }, {
    choiceId: "neutral", weight: "ordinary", scores
  });
  return beginV2Crisis(advanceV2Day(game, policy), crisisPolicy, policy);
}

test("普通／重大選項累積 1／2～3 分，保留獨立的選擇紀錄", () => {
  const state = createInitialV2GameState();
  const first = recordV2PersonalityChoice(state, { choiceId: "neutral-a", weight: "ordinary", scores: { E: 1 } });
  const scores = { S: 2, F: 3 };
  const second = recordV2PersonalityChoice(first, { choiceId: "neutral-b", weight: "major", scores });
  scores.S = 3;
  assert.deepEqual(second.personality.scores, { E: 1, I: 0, S: 2, N: 0, T: 0, F: 3, J: 0, P: 0 });
  assert.deepEqual(second.personality.history, [
    { choiceId: "neutral-a", weight: "ordinary", scores: { E: 1 } },
    { choiceId: "neutral-b", weight: "major", scores: { S: 2, F: 3 } }
  ]);
  assert.deepEqual(state.personality.history, []);
  assert.notEqual(second.personality.history, first.personality.history);
});

test("四軸同分最後一次相關選擇各自生效，零分無歷史維持未判定", () => {
  const first = { choiceId: "a", weight: "major", scores: { E: 2, S: 2, T: 2, J: 2 } } as const;
  const second = { choiceId: "b", weight: "major", scores: { I: 2, N: 2, F: 2, P: 2 } } as const;
  const base = { ...createInitialV2GameState(), day: 14 };
  const tied = recordV2PersonalityChoice(recordV2PersonalityChoice(base, first), second);
  const reverse = recordV2PersonalityChoice(recordV2PersonalityChoice(base, second), first);
  assert.deepEqual(advanceV2Day(tied, policy).personality.locked, { axes: ["I", "N", "F", "P"], type: "INFP" });
  assert.equal(advanceV2Day(reverse, policy).personality.locked?.type, "ESTJ");
  assert.deepEqual(advanceV2Day(tied, { ...policy, personalityTies: "unresolved" }).personality.locked,
    { axes: [null, null, null, null], type: null });
  assert.deepEqual(advanceV2Day(base, policy).personality.locked, { axes: [null, null, null, null], type: null });
  const partial = recordV2PersonalityChoice(base, { choiceId: "one", weight: "ordinary", scores: { E: 1 } });
  assert.deepEqual(advanceV2Day(partial, policy).personality.locked, { axes: ["E", null, null, null], type: null });
});

test("人格只在 Day 15 鎖定，之後無法累積或更換同分方案重新鎖定", () => {
  const day13 = { ...createInitialV2GameState(), day: 13 };
  const day14 = advanceV2Day(day13, policy);
  assert.equal(day14.personality.locked, null);
  assert.throws(() => lockV2Personality(day14, "unresolved"), /只在第 15 天/);
  const day15 = advanceV2Day(day14, policy);
  const input = { choiceId: "neutral", weight: "ordinary", scores: { I: 1 } } as const;
  assert.throws(() => recordV2PersonalityChoice(day15, input), /人格已鎖定/);
  assert.throws(() => recordV2PersonalityChoice({ ...day14, day: 15 }, input), /人格已鎖定/);
  assert.equal(lockV2Personality(day15, "unresolved"), day15);
  let crisis = beginV2Crisis(day15, crisisPolicy, policy);
  crisis = rescueV2Patient(crisis, { patientId: "A", choice: "wait" });
  crisis = rescueV2Patient(crisis, { patientId: "B", choice: "acceptClinging" });
  crisis = rescueV2Patient(crisis, { patientId: "C", choice: "accompany" });
  const day16 = advanceV2Day(resolveV2MotherPlant(finishV2Rescues(crisis), "shutdown"), policy);
  assert.equal(day16.personality, day15.personality);
  assert.throws(() => recordV2PersonalityChoice(day16, input), /人格已鎖定/);
});

test("拒絕非法權重和分數、同軸雙側與溢位，狀態不變", () => {
  const state = createInitialV2GameState();
  type Choice = Parameters<typeof recordV2PersonalityChoice>[1];
  for (const choice of [
    { choiceId: "neutral", weight: "ordinary", scores: {} },
    ...[NaN, Infinity, -1, 0, 1.5, 2].map(E => ({ choiceId: "neutral", weight: "ordinary", scores: { E } })),
    { choiceId: "neutral", weight: "major", scores: { E: 1 } },
    { choiceId: "neutral", weight: "major", scores: { E: 4 } },
    { choiceId: "neutral", weight: "ordinary", scores: { E: 1, I: 1 } },
    { choiceId: "neutral", weight: "invalid", scores: { E: 1 } },
    { choiceId: "neutral", weight: "ordinary", scores: { X: 1 } },
    { choiceId: " ", weight: "ordinary", scores: { E: 1 } }
  ]) {
    assert.throws(() => recordV2PersonalityChoice(state, choice as unknown as Choice));
  }
  const limit = { ...state, personality: { ...state.personality, scores: { ...state.personality.scores, E: Number.MAX_SAFE_INTEGER } } };
  assert.throws(() => recordV2PersonalityChoice(limit, { choiceId: "overflow", weight: "ordinary", scores: { E: 1 } }),
    /安全整數/);
  assert.deepEqual(state, createInitialV2GameState());
});

const expected = {
  INTJ: [20, 0, 0], INTP: [15, 0, -10], ENTJ: [0, 0, -12], ENTP: [12, 8, 0],
  INFJ: [0, 18, -10], INFP: [0, 20, 0], ENFJ: [12, 15, 0], ENFP: [0, 15, -12],
  ISTJ: [18, 0, -8], ISFJ: [0, 15, -15], ESTJ: [8, 0, 0], ESFJ: [0, 10, 0],
  ISTP: [0, 0, -25], ISFP: [10, 15, 0], ESTP: [15, 0, -15], ESFP: [0, 12, -18]
} as const satisfies Record<V2PersonalityType, readonly [number, number, number]>;

for (const type of Object.keys(expected) as V2PersonalityType[]) {
  test(`${type} 鎖定人格與技能效果符合企劃`, () => {
    const game = lockedType(type);
    const patient = { H: 50, T: 50, R: 50, D: 10 };
    const state = { ...game, crisisStage: "rescue", patients: { A: patient, B: patient, C: patient } } as const;
    assert.equal(state.personality.locked?.type, type);
    assert.ok(V2_PERSONALITY_SKILLS[type].name);
    const all = type === "ENTJ" || type === "ESTJ" || type === "ESFJ";
    const [H, T, R] = expected[type];
    const affected = { H: 50 + H, T: 50 + T, R: 50 + R, D: 10 };
    const result = useV2PersonalitySkill(state, all ? undefined : "B");
    assert.deepEqual(result.patients, { A: all ? affected : patient, B: affected, C: all ? affected : patient });
    assert.equal(result.personalitySkillUsed, true);
    assert.equal(result.ap, 0);
    assert.equal(result.day15CrisisCompleted, false);
    assert.equal(result.crisisStage, "rescue");
    assert.equal(state.personalitySkillUsed, false);
  });
}

test("技能目標、階段、人格與一次性限制失敗時保持原狀，且不能傳入任意技能 ID", () => {
  const single = { ...lockedType("ISFJ"), crisisStage: "rescue" } as const;
  const all = { ...lockedType("ESTJ"), crisisStage: "rescue" } as const;
  const before = structuredClone(single);

  assert.throws(() => useV2PersonalitySkill(single), /有效病患/);
  assert.throws(() => useV2PersonalitySkill(single, "ESTJ" as never), /有效病患/);
  assert.throws(() => useV2PersonalitySkill(all, "A"), /全體技能/);
  for (const invalid of [
    { ...single, day: 14 }, { ...single, day: 16 },
    { ...single, crisisStage: "inactive" as const }, { ...single, crisisStage: "motherPlant" as const },
    { ...single, day15CrisisCompleted: true }
  ]) assert.throws(() => useV2PersonalitySkill(invalid, "A"), /危機救援期間/);
  const noType = advanceV2Day({ ...createInitialV2GameState(), day: 14 }, policy);
  assert.throws(() => useV2PersonalitySkill(beginV2Crisis(noType, crisisPolicy, policy), "A"), /完整人格/);
  const done = useV2PersonalitySkill(single, "A");
  assert.throws(() => useV2PersonalitySkill(done, "B"), /已使用/);
  assert.deepEqual(single, before);
});

test("人格技能沿用截值，不改變其他欄位", () => {
  const base = lockedType("ESFP");
  const state = {
    ...base, crisisStage: "rescue",
    patients: { ...base.patients, A: { H: 25, T: 95, R: 5, D: 3 } }
  } as const;
  const result = useV2PersonalitySkill(state, "A");
  assert.deepEqual(result.patients.A, { H: 25, T: 100, R: 0, D: 3 });
  assert.deepEqual(result.patients.B, state.patients.B);
  assert.equal(result.M, state.M);
  assert.equal(result.W, state.W);
});
