import assert from "node:assert/strict";
import test from "node:test";
import { executeV2Action } from "./V2ActionEngine.js";
import { getV2CareMode } from "./V2Care.js";
import { beginV2Crisis, finishV2Rescues, rescueV2Patient, resolveV2MotherPlant, type V2MotherPlantPlan } from "./V2Crisis.js";
import { createInitialV2GameState, type V2GameState } from "./V2GameState.js";
import { lockV2Personality } from "./V2Personality.js";
import { executeV2PostCrisisEvent, type V2PostCrisisPolicy, type V2PostCrisisRequest } from "./V2PostCrisisEvents.js";
import { advanceV2Day, settleV2Night, type V2SchedulePolicy } from "./V2Schedule.js";

const policy: V2PostCrisisPolicy = {
  professionalTreatmentDailyLimit: null, transferAfterEvacuation: "allow",
  treatmentInvestigationCost: 1, patientEventCountsAsVisit: true,
  day16TreatmentTarget: "anyPatient", day18WarningReduction: null
};
const schedule: V2SchedulePolicy = {
  advanceWithRemainingAP: "allow", freeDialogueCountsAsVisit: false,
  day15Night: "skip", day21Night: "skip", personalityTies: "unresolved"
};

function afterCrisis(day: number, plan: V2MotherPlantPlan = "shutdown", wounded = false): V2GameState {
  const initial = createInitialV2GameState();
  const start = lockV2Personality({
    ...initial, day: 15, ap: 0, W: 4, M: wounded ? 95 : 50,
    evidence: { E1: true, E2: true, E3: true, E4: true, E5: false },
    midEvents: { ...initial.midEvents, nurseAssistance: plan === "evacuate" },
    earlyEvents: { ...initial.earlyEvents, hasRecords: true, hasTransferDevice: true },
    patients: { ...initial.patients, A: { H: 50, T: 50, R: wounded ? 95 : 50, D: 30 } }
  }, "unresolved");
  let state = beginV2Crisis(start, {
    injuryTiming: "beforeMother", evacuationRequiresBackup: false,
    entryClamping: "combined", skillWindow: "anyRescue", motherLoadBounds: null
  }, schedule);
  state = rescueV2Patient(state, { patientId: "A", choice: "wait" });
  state = rescueV2Patient(state, { patientId: "B", choice: "acceptClinging" });
  state = rescueV2Patient(state, { patientId: "C", choice: "accompany" });
  state = resolveV2MotherPlant(finishV2Rescues(state), plan);
  while (state.day < day) state = advanceV2Day(state, schedule);

  const patient = { H: 50, T: 50, R: 50, D: 30 };
  return { ...state, M: 30, patients: { A: patient, B: patient, C: patient } };
}

const patientChoices = [
  [16, { id: "day16", choice: "treatInjured", patientId: "A" }, { H: 58, T: 50, R: 35, D: 30 }],
  [17, { id: "day17", choice: "professionalTreatment", patientId: "A" }, { H: 65, T: 53, R: 40, D: 30 }],
  [17, { id: "day17", choice: "changeCaregiver", patientId: "A" }, { H: 50, T: 47, R: 50, D: 10 }],
  [19, { id: "day19", choice: "planFuture", patientId: "A" }, { H: 55, T: 58, R: 50, D: 20 }],
  [19, { id: "day19", choice: "alwaysStay", patientId: "A" }, { H: 50, T: 65, R: 50, D: 50 }],
  [19, { id: "day19", choice: "referPatient", patientId: "A" }, { H: 60, T: 50, R: 40, D: 30 }],
  [20, { id: "day20", choice: "farewell", patientId: "A" }, { H: 50, T: 58, R: 50, D: 20 }]
] as const;

for (const [day, request, expected] of patientChoices) {
  test(`危機後選項 ${request.choice} 僅套用專屬效果與一次 AP`, () => {
    const state = afterCrisis(day);
    const result = executeV2PostCrisisEvent(state, request, policy);
    assert.deepEqual(result.patients, { ...state.patients, A: expected });
    assert.deepEqual(result.visitedToday, ["A"]);
    assert.equal(result.ap, 4);
    assert.equal(result.postCrisis.choices[request.id], request.choice);
    if (request.choice === "referPatient") assert.equal(result.postCrisis.referredPatient, "A");
    if (request.choice === "changeCaregiver") assert.equal(result.postCrisis.alternateCarePatient, "A");
    const before = structuredClone(result);
    assert.throws(() => executeV2PostCrisisEvent(result, request, policy), /已選擇/);
    assert.deepEqual(result, before);
  });
}

test("Day 16 修設備降 M、聯絡照護安排轉診，兩個選項互斥", () => {
  const day16 = afterCrisis(16);
  const repaired = executeV2PostCrisisEvent(day16, { id: "day16", choice: "repairEquipment" }, policy);
  assert.equal(repaired.M, 20);
  assert.equal(repaired.ap, 4);
  assert.throws(() => executeV2PostCrisisEvent(repaired, { id: "day16", choice: "arrangeReferral" }, policy), /已選擇/);
  const referral = executeV2PostCrisisEvent(day16, { id: "day16", choice: "arrangeReferral" }, policy);
  assert.equal(referral.postCrisis.referralArranged, true);
  assert.equal(referral.ap, 4);
});

test("Day 17 共同活動全體 T+5；免費且不計探訪由候選設定控制", () => {
  const state = afterCrisis(17);
  const result = executeV2PostCrisisEvent(state, { id: "day17", choice: "groupActivity" },
    { ...policy, treatmentInvestigationCost: 0, patientEventCountsAsVisit: false });
  assert.deepEqual(Object.values(result.patients).map(patient => patient.T), [55, 55, 55]);
  assert.equal(result.ap, 5);
  assert.deepEqual(result.visitedToday, []);
  const counted = executeV2PostCrisisEvent(state, { id: "day17", choice: "groupActivity" }, policy);
  assert.deepEqual(counted.visitedToday, ["A", "B", "C"]);
});

test("Day 18 公開錄音、停研與資源互斥；未指定 W 降幅時只記錄選擇", () => {
  const state = afterCrisis(18);
  const publicAudio = executeV2PostCrisisEvent(state, { id: "day18", choice: "releaseRecording" }, policy);
  assert.equal(publicAudio.evidence.E5, true);
  assert.equal(publicAudio.ap, state.ap);
  const stop = { id: "day18", choice: "requestStop" } as const;
  assert.equal(executeV2PostCrisisEvent(state, stop, policy).W, state.W);
  assert.equal(executeV2PostCrisisEvent(state, stop, { ...policy, day18WarningReduction: 2 }).W, state.W - 2);
  const exchanged = executeV2PostCrisisEvent(state, { id: "day18", choice: "exchangeResources" }, policy);
  assert.equal(exchanged.M, 20);
  assert.equal(exchanged.evidence.E5, false);
  assert.throws(() => executeV2PostCrisisEvent(exchanged, { id: "day18", choice: "releaseRecording" }, policy), /已選擇/);
});

test("E1–E4 齊全才可補 L，治療、E5 和 L 都不回溯改變傷害或撤離", () => {
  const wounded = afterCrisis(16, "shutdown", true);
  assert.equal(wounded.irreversibleInjuries.A, true);
  const treated = executeV2PostCrisisEvent(wounded, { id: "day16", choice: "treatInjured", patientId: "A" },
    { ...policy, day16TreatmentTarget: "irreversibleOnly" });
  assert.deepEqual(treated.irreversibleInjuries, wounded.irreversibleInjuries);
  assert.throws(() => executeV2PostCrisisEvent(wounded, { id: "day16", choice: "treatInjured", patientId: "B" },
    { ...policy, day16TreatmentTarget: "irreversibleOnly" }), /永久傷害/);

  const day18 = afterCrisis(18, "shutdown", true);
  for (const proof of ["E1", "E2", "E3", "E4"] as const) {
    const missing = { ...day18, evidence: { ...day18.evidence, [proof]: false } };
    assert.throws(() => executeV2PostCrisisEvent(missing, { id: "makeupL" }, policy), /E1–E4/);
    assert.equal(executeV2PostCrisisEvent(missing, { id: "day18", choice: "releaseRecording" }, policy).evidence.E5, true);
  }
  const released = executeV2PostCrisisEvent(day18, { id: "day18", choice: "releaseRecording" }, policy);
  const assisted = executeV2PostCrisisEvent(released, { id: "makeupL" }, policy);
  assert.equal(assisted.midEvents.nurseAssistance, true);
  assert.deepEqual(assisted.crisis, day18.crisis);
  assert.equal(assisted.crisis?.routes.evacuate, false);
  assert.deepEqual(assisted.irreversibleInjuries, day18.irreversibleInjuries);
  assert.throws(() => executeV2PostCrisisEvent(assisted, { id: "makeupL" }, policy), /已取得/);
});

test("Day 20 記錄 Stay 或 Publish，保持危機撤離紀錄與 Day 21 交界", () => {
  const state = afterCrisis(20);
  const stay = executeV2PostCrisisEvent(state, { id: "day20", choice: "applyStay" }, policy);
  const publish = executeV2PostCrisisEvent(state, { id: "day20", choice: "handOverEvidence" }, policy);
  assert.equal(stay.postCrisis.stay, true);
  assert.equal(publish.postCrisis.publish, true);
  assert.equal(publish.crisis?.routes.evacuate, false);
  assert.equal(publish.ap, 5);
  const day21 = advanceV2Day(publish, schedule);
  assert.equal(day21.day, 21);
  assert.equal(day21.postCrisis.publish, true);
  assert.throws(() => executeV2PostCrisisEvent(day21, { id: "day20", choice: "applyStay" }, policy), /第 16～20 天/);
});

test("容器本人限於溫室，病患行動必須由葉眠代理且依原成本扣 AP", () => {
  const state = afterCrisis(17, "vessel");
  assert.equal(getV2CareMode(state), "nurseProxy");
  const event = { id: "day17", choice: "professionalTreatment", patientId: "A" } as const;
  const action = { id: "coPlan", patientId: "B" } as const;
  const before = structuredClone(state);
  assert.throws(() => executeV2PostCrisisEvent(state, event, policy), /葉眠代理/);
  assert.throws(() => executeV2Action(state, action, { actor: "protagonist" }), /葉眠代理/);
  const nurse = executeV2PostCrisisEvent(state, event, policy, { actor: "nurse" });
  const next = executeV2Action(nurse, action, { actor: "nurse" });
  assert.equal(next.ap, 3);
  assert.deepEqual(next.postCrisis.proxyCare, { day: 17, patients: ["A", "B"] });
  assert.deepEqual(state, before);
});

test("專業治療上限於同人同日共享，換日及其他病患不互相影響", () => {
  const state = afterCrisis(17);
  const capped = { ...policy, professionalTreatmentDailyLimit: 1 };
  const event = { id: "day17", choice: "professionalTreatment", patientId: "A" } as const;
  const action = { id: "professionalTreatment", patientId: "A" } as const;
  const fromEvent = executeV2PostCrisisEvent(state, event, capped);
  const fromAction = executeV2Action(state, action, { policy: capped });
  assert.throws(() => executeV2Action(fromEvent, action, { policy: capped }), /當日上限/);
  assert.throws(() => executeV2PostCrisisEvent(fromAction, event, capped), /當日上限/);
  assert.equal(executeV2Action(fromEvent, { ...action, patientId: "B" }, { policy: capped }).ap, 3);
  assert.equal(executeV2Action(advanceV2Day(fromEvent, schedule), action, { policy: capped }).ap, 4);
  assert.equal(executeV2Action(fromEvent, action, { policy }).ap, 3);
  const missing = { ...state, earlyEvents: { ...state.earlyEvents, hasRecords: false } };
  assert.throws(() => executeV2PostCrisisEvent(missing, event, policy), /需要病歷/);
  const low = { ...state, patients: { ...state.patients, A: { ...state.patients.A, T: 24 } } };
  assert.throws(() => executeV2PostCrisisEvent(low, event, policy), /T≥25/);
});

test("疏散後轉移療法由候選設定控制，與後來 Publish 無關", () => {
  const state = afterCrisis(16, "evacuate");
  const action = { id: "transferTherapy", patientId: "A" } as const;
  const before = structuredClone(state);
  assert.throws(() => executeV2Action(state, action), /候選設定/);
  assert.throws(() => executeV2Action(state, action, { policy: { ...policy, transferAfterEvacuation: "block" } }), /禁止疏散後/);
  assert.equal(executeV2Action(state, action, { policy }).M, 45);
  assert.deepEqual(state, before);
});

test("危機未完成、日期不合、AP 不足、結算後或非法目標時原狀態不變", () => {
  const state = afterCrisis(16);
  const request = { id: "day16", choice: "treatInjured", patientId: "A" } as const;
  const invalid = [
    [{ ...state, day15CrisisCompleted: false }, request, /危機完成後/],
    [{ ...state, day: 17 }, request, /僅限第 16 天/],
    [{ ...state, ap: 0 }, request, /AP 不足/],
    [settleV2Night(state, schedule), request, /今日已結算/],
    [state, { ...request, patientId: "Z" } as unknown as V2PostCrisisRequest, /有效病患/]
  ] as const;
  for (const [input, choice, message] of invalid) {
    const before = structuredClone(input);
    assert.throws(() => executeV2PostCrisisEvent(input, choice, policy), message);
    assert.deepEqual(input, before);
  }
});
