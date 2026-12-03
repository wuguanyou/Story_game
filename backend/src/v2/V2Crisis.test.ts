import assert from "node:assert/strict";
import test from "node:test";
import { executeV2Action } from "./V2ActionEngine.js";
import { V2_CANDIDATE_PROFILES } from "./V2CandidateProfiles.js";
import { beginV2Crisis, finishV2Rescues, rescueV2Patient, resolveV2MotherPlant, type V2CrisisPolicy, type V2MotherPlantPlan, type V2RescueRequest } from "./V2Crisis.js";
import { createInitialV2GameState, type V2GameState } from "./V2GameState.js";
import { lockV2Personality, recordV2PersonalityChoice } from "./V2Personality.js";
import { useV2PersonalitySkill } from "./V2PersonalitySkills.js";
import { advanceV2Day, settleV2Night, type V2SchedulePolicy } from "./V2Schedule.js";

const policy: V2CrisisPolicy = {
  injuryTiming: "afterMother", evacuationRequiresBackup: false,
  entryClamping: "combined", skillWindow: "anyRescue", motherLoadBounds: null
};
const schedule: V2SchedulePolicy = {
  advanceWithRemainingAP: "allow", freeDialogueCountsAsVisit: false,
  day15Night: "skip", day21Night: "skip", personalityTies: "unresolved"
};

function day15(R = 30, M = 20): V2GameState {
  const base = createInitialV2GameState();
  const patient = { H: 50, T: 50, R, D: 30 };
  return lockV2Personality({
    ...base, day: 15, ap: 0, M, patients: { A: patient, B: patient, C: patient }
  }, "unresolved");
}

function rescueAll(state: V2GameState): V2GameState {
  const first = rescueV2Patient(state, { patientId: "A", choice: "wait" });
  const second = rescueV2Patient(first, { patientId: "B", choice: "acceptClinging" });
  return rescueV2Patient(second, { patientId: "C", choice: "accompany" });
}

function readyForMother(config = policy) {
  return finishV2Rescues(rescueAll(beginV2Crisis(day15(), config, schedule)));
}

function withEvacuationEvidence(state: V2GameState): V2GameState {
  return {
    ...state, evidence: { ...state.evidence, E1: true, E2: true, E3: true, E4: true },
    midEvents: { ...state.midEvents, nurseAssistance: true }
  };
}

for (const [profile, candidates] of Object.entries(V2_CANDIDATE_PROFILES)) {
  test(`${profile} 對照企劃 p.25 沈霧危機、換日及一次專業治療的完整數值`, () => {
    assert.equal(candidates.schedule.day15Night, "afterCrisis");
    const setup = day15(65, 20);
    const initial: V2GameState = {
      ...setup,
      patients: { ...setup.patients, A: { H: 70, T: 75, R: 65, D: 0 } },
      cores: { ...setup.cores, K1: true },
      evidence: { ...setup.evidence, E3: true },
      earlyEvents: { ...setup.earlyEvents, hasRecords: true },
      midEvents: { ...setup.midEvents, isolationReady: true }
    };
    for (const [timing, nextDay, afterTreatment] of [
      ["afterCrisis", { H: 66, T: 80, R: 38, D: 0 }, { H: 81, T: 83, R: 28, D: 0 }],
      ["skip", { H: 70, T: 83, R: 30, D: 0 }, { H: 85, T: 86, R: 20, D: 0 }]
    ] as const) {
      const day15Schedule = { ...candidates.schedule, day15Night: timing };
      const entered = beginV2Crisis(initial, candidates.crisis, day15Schedule);
      assert.deepEqual(entered.patients.A, { H: 70, T: 75, R: 80, D: 0 });
      const opened = rescueV2Patient(entered, { patientId: "A", choice: "openWithConsent" });
      assert.deepEqual(opened.patients.A, { H: 70, T: 83, R: 50, D: 0 });
      const supported = rescueV2Patient(opened, { patientId: "B", choice: "cutVine" });
      const rescued = rescueV2Patient(supported, { patientId: "C", choice: "accompany" });
      const shutdown = resolveV2MotherPlant(finishV2Rescues(rescued), "shutdown");
      assert.deepEqual(shutdown.patients.A, { H: 70, T: 83, R: 30, D: 0 });
      assert.equal(shutdown.irreversibleInjuries.A, false);
      assert.equal(shutdown.M, 0);
      assert.deepEqual(shutdown.visitedToday, []);
      const day16 = advanceV2Day(shutdown, day15Schedule);
      assert.equal(day16.day, 16);
      assert.deepEqual(day16.patients.A, nextDay);
      const treated = executeV2Action(day16, { id: "professionalTreatment", patientId: "A" }, { policy: candidates.post });
      assert.equal(treated.ap, day16.ap - 1);
      assert.deepEqual(treated.patients.A, afterTreatment);
    }
  });
}

for (const [request, expected, core] of [
  [{ patientId: "A", choice: "openWithConsent" }, { H: 50, T: 58, R: 25, D: 30 }, "K1"],
  [{ patientId: "A", choice: "forceOpen" }, { H: 50, T: 35, R: 35, D: 30 }, undefined],
  [{ patientId: "A", choice: "wait" }, { H: 50, T: 55, R: 45, D: 30 }, undefined],
  [{ patientId: "B", choice: "releaseIndependently" }, { H: 50, T: 50, R: 25, D: 10 }, "K2"],
  [{ patientId: "B", choice: "cutVine" }, { H: 50, T: 35, R: 30, D: 30 }, undefined],
  [{ patientId: "B", choice: "acceptClinging" }, { H: 50, T: 50, R: 40, D: 55 }, undefined],
  [{ patientId: "C", choice: "returnPhoto" }, { H: 50, T: 58, R: 25, D: 30 }, "K3"],
  [{ patientId: "C", choice: "sedate" }, { H: 55, T: 40, R: 30, D: 30 }, undefined],
  [{ patientId: "C", choice: "accompany" }, { H: 50, T: 58, R: 43, D: 30 }, undefined]
] as const) {
  test(`危機救援 ${request.choice} 套用正確效果且同病患限一次`, () => {
    const entry = beginV2Crisis(day15(), policy, schedule);
    if (core) assert.throws(() => rescueV2Patient(entry, request), new RegExp(core));
    const ready = core ? { ...entry, cores: { ...entry.cores, [core]: true } } : entry;
    const result = rescueV2Patient(ready, request);
    assert.deepEqual(result.patients, { ...ready.patients, [request.patientId]: expected });
    const before = structuredClone(result);
    assert.throws(() => rescueV2Patient(result, request), /已救援/);
    assert.deepEqual(result, before);
  });
}

test("危機入場依 M、隔離和截值順序調整 R，暫達 100 不記傷害", () => {
  const base = day15(80, 60);
  assert.equal(beginV2Crisis(day15(30, 59), policy, schedule).patients.A.R, 55);
  assert.equal(beginV2Crisis(day15(30, 60), policy, schedule).patients.A.R, 65);
  const bare = beginV2Crisis(base, policy, schedule);
  assert.equal(bare.patients.A.R, 100);
  assert.deepEqual(bare.irreversibleInjuries, { A: false, B: false, C: false });
  const isolated = { ...base, midEvents: { ...base.midEvents, isolationReady: true } };
  assert.equal(beginV2Crisis({ ...isolated, M: 59 }, policy, schedule).patients.A.R, 95);
  assert.equal(beginV2Crisis(isolated, policy, schedule).patients.A.R, 100);
  assert.equal(beginV2Crisis(isolated, { ...policy, entryClamping: "stepwise" }, schedule).patients.A.R, 90);
});

test("未完成救援不得選母株方案；跳過技能仍可完成並解鎖 Day 16", () => {
  const entry = beginV2Crisis(day15(), policy, schedule);
  const before = structuredClone(entry);
  assert.throws(() => beginV2Crisis(entry, policy, schedule), /首次進入/);
  assert.throws(() => finishV2Rescues(entry), /三位病患/);
  assert.throws(() => rescueV2Patient(entry, { patientId: "B", choice: "wait" } as unknown as V2RescueRequest), /沒有該救援/);
  for (const plan of ["support", "shutdown", "vessel", "evacuate"] as const) {
    assert.throws(() => resolveV2MotherPlant(entry, plan), /危機階段/);
  }
  assert.throws(() => advanceV2Day({ ...entry, day15CrisisCompleted: true }, schedule), /危機尚未完成/);
  assert.deepEqual(entry, before);
  const closed = finishV2Rescues(rescueAll(entry));
  assert.throws(() => finishV2Rescues(closed), /危機階段/);
  assert.throws(() => rescueV2Patient(closed, { patientId: "A", choice: "wait" }), /危機階段/);
  const completed = resolveV2MotherPlant(closed, "shutdown");
  assert.equal(completed.personalitySkillUsed, false);
  assert.equal(completed.crisisStage, "complete");
  assert.equal(completed.day15CrisisCompleted, true);
  const final = structuredClone(completed);
  assert.throws(() => resolveV2MotherPlant(completed, "shutdown"), /危機階段/);
  assert.deepEqual(completed, final);
  assert.equal(advanceV2Day(completed, schedule).day, 16);
});

test("支持、關閉、容器、疏散依企劃結算並各自保存路線旗標", () => {
  const ready = readyForMother();
  const supported = resolveV2MotherPlant(ready, "support");
  assert.deepEqual(supported.patients, {
    A: { H: 70, T: 45, R: 25, D: 30 }, B: { H: 70, T: 40, R: 20, D: 55 },
    C: { H: 70, T: 48, R: 23, D: 30 }
  });
  assert.equal(supported.M, 50);
  assert.deepEqual(supported.crisis?.routes, { support: true, vessel: false, evacuate: false, publish: false });
  const shutdown = resolveV2MotherPlant(ready, "shutdown");
  assert.equal(shutdown.patients.A.R, 35);
  assert.equal(shutdown.M, 0);
  const equipped = withEvacuationEvidence(ready);
  assert.equal(resolveV2MotherPlant(equipped, "shutdown").patients.A.R, 25);
  assert.throws(() => resolveV2MotherPlant(ready, "vessel"), /E2 與 E4/);
  assert.throws(() => resolveV2MotherPlant(ready, "evacuate"), /E1–E4 與 L/);
  const vessel = resolveV2MotherPlant(equipped, "vessel");
  assert.equal(vessel.patients.A.R, 10);
  assert.equal(vessel.M, 0);
  assert.deepEqual(vessel.crisis?.routes, { support: false, vessel: true, evacuate: false, publish: false });
  const evacuated = resolveV2MotherPlant(equipped, "evacuate");
  assert.equal(evacuated.patients.A.R, 20);
  assert.equal(evacuated.M, -10);
  assert.deepEqual(evacuated.crisis?.routes, { support: false, vessel: false, evacuate: true, publish: true });
  assert.throws(() => resolveV2MotherPlant(equipped, "other" as V2MotherPlantPlan), /未知母株/);
});

test("疏散的外援要求可配置，序章與 Day 14 任一合法預約皆可通過", () => {
  const state = withEvacuationEvidence(readyForMother({ ...policy, evacuationRequiresBackup: true }));
  const before = structuredClone(state);
  assert.throws(() => resolveV2MotherPlant(state, "evacuate"), /預約外援/);
  const early = { ...state, earlyEvents: { ...state.earlyEvents, externalBackupBooked: true } };
  const mid = { ...state, midEvents: { ...state.midEvents, externalBackupBooked: true } };
  assert.equal(resolveV2MotherPlant(early, "evacuate").day15CrisisCompleted, true);
  assert.equal(resolveV2MotherPlant(mid, "evacuate").day15CrisisCompleted, true);
  assert.deepEqual(state, before);
});

test("傷害判定精確涵蓋 R=79／80／99／100 與 M=89／90，既有傷害永久保留", () => {
  for (const M of [89, 90]) {
    for (const R of [79, 80, 99, 100]) {
      const ready = readyForMother({ ...policy, injuryTiming: "beforeMother" });
      const state = { ...ready, M, patients: { ...ready.patients, A: { ...ready.patients.A, R } } };
      const result = resolveV2MotherPlant(state, "shutdown");
      assert.equal(result.irreversibleInjuries.A, R === 100 || (M === 90 && R >= 80), `M=${M} R=${R}`);
    }
  }
  const ready = readyForMother();
  const hurt = resolveV2MotherPlant({ ...ready, irreversibleInjuries: { A: true, B: false, C: false } }, "shutdown");
  assert.equal(advanceV2Day(hurt, schedule).irreversibleInjuries.A, true);
});

test("傷害時點可切換，R 降至 80 且 M 低於 90 時不會因入場曾達 100 就被標記", () => {
  for (const injuryTiming of ["beforeMother", "afterMother"] as const) {
    const full = beginV2Crisis(day15(95, 95), { ...policy, injuryTiming }, schedule);
    assert.equal(full.patients.A.R, 100);
    assert.equal(full.irreversibleInjuries.A, false);
    const rescued = finishV2Rescues(rescueAll(full));
    assert.equal(rescued.patients.A.R, 90);
    const result = resolveV2MotherPlant(rescued, "shutdown");
    assert.equal(result.patients.A.R, 80);
    assert.equal(result.M, 75);
    assert.equal(result.irreversibleInjuries.A, injuryTiming === "beforeMother");
  }
  const ready = readyForMother();
  const threshold = { ...ready, M: 60, patients: { ...ready.patients, A: { ...ready.patients.A, R: 100 } } };
  assert.equal(resolveV2MotherPlant(threshold, "support").irreversibleInjuries.A, true);
});

test("M 上下限由危機候選設定控制，容器仍歸零", () => {
  const ready = readyForMother({ ...policy, motherLoadBounds: { min: 0, max: 40 } });
  const equipped = withEvacuationEvidence(ready);
  assert.equal(resolveV2MotherPlant(ready, "support").M, 40);
  assert.equal(resolveV2MotherPlant(equipped, "evacuate").M, 0);
  assert.equal(resolveV2MotherPlant(equipped, "vessel").M, 0);
  assert.throws(() => beginV2Crisis(day15(), { ...policy, motherLoadBounds: { min: 1, max: 80 } }, schedule), /包含 0/);
});

test("技能依鎖定人格與候選窗口，完成救援後可用一次或直接跳過", () => {
  const before = recordV2PersonalityChoice({ ...createInitialV2GameState(), day: 14 }, {
    choiceId: "neutral", weight: "ordinary", scores: { E: 1, N: 1, T: 1, J: 1 }
  });
  const day15 = advanceV2Day(before, schedule);
  const entered = beginV2Crisis(day15, { ...policy, skillWindow: "afterAllRescues" }, schedule);
  assert.throws(() => useV2PersonalitySkill(entered), /三位病患/);
  assert.equal(useV2PersonalitySkill(beginV2Crisis(day15, policy, schedule)).personalitySkillUsed, true);
  const rescued = rescueAll(entered);
  const skilled = useV2PersonalitySkill(rescued);
  assert.equal(skilled.patients.A.R, Math.max(0, rescued.patients.A.R - 12));
  assert.throws(() => useV2PersonalitySkill(skilled), /已使用/);
  assert.throws(() => useV2PersonalitySkill(finishV2Rescues(rescued)), /救援期間/);
  assert.equal(resolveV2MotherPlant(finishV2Rescues(rescued), "shutdown").personalitySkillUsed, false);
});

test("夜間候選分別在入場前、危機後或略過，危機開始後不能更換", () => {
  const before = { ...schedule, day15Night: "beforeCrisis" } as const;
  const after = { ...schedule, day15Night: "afterCrisis" } as const;
  assert.throws(() => beginV2Crisis(day15(), policy, before), /夜間結算/);
  const preSettled = settleV2Night(day15(), before);
  const entered = beginV2Crisis(preSettled, policy, before);
  assert.throws(() => settleV2Night(entered, before), /已結算/);
  const preDone = resolveV2MotherPlant(finishV2Rescues(rescueAll(entered)), "shutdown");
  assert.deepEqual(advanceV2Day(preDone, before).patients, preDone.patients);
  assert.throws(() => advanceV2Day(preDone, after), /不得更改/);

  const postEntered = beginV2Crisis(day15(), policy, after);
  assert.throws(() => settleV2Night(postEntered, after), /不是所選/);
  assert.throws(() => settleV2Night(postEntered, before), /不得更改/);
  const postDone = resolveV2MotherPlant(finishV2Rescues(rescueAll(postEntered)), "shutdown");
  const explicit = settleV2Night(postDone, after);
  assert.deepEqual(advanceV2Day(postDone, after), advanceV2Day(explicit, after));
  assert.throws(() => settleV2Night(explicit, after), /已結算/);
});
