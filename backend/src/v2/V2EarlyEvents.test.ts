import assert from "node:assert/strict";
import test from "node:test";
import { executeV2Action } from "./V2ActionEngine.js";
import { executeV2EarlyEvent, exposeV2PrologueTape, type V2EarlyEventPolicy, type V2EarlyEventRequest } from "./V2EarlyEvents.js";
import { applyV2NumericEffect, createInitialV2GameState, spendV2AP } from "./V2GameState.js";
import { advanceV2Day, settleV2Night, type V2SchedulePolicy } from "./V2Schedule.js";

const policy: V2EarlyEventPolicy = {
  treatmentInvestigationCost: 1, patientEventCountsAsVisit: true,
  sendCopyGrantsE1: false, earlyArchiveRestriction: "requireEscort", showTapeRequiresE1: true,
  day2RespectfulChoices: ["accompany", "coPlan"],
  day5TrustTiming: "afterChoice", missedPromise: "stackWithNeglect"
};
const schedule: V2SchedulePolicy = {
  advanceWithRemainingAP: "allow", freeDialogueCountsAsVisit: false,
  day15Night: "skip", day21Night: "skip", personalityTies: "unresolved"
};

test("序章三路只選一次，寄副本的 E1 由候選設定決定，錄影帶曝光才增加警戒", () => {
  const initial = createInitialV2GameState();
  const keep = executeV2EarlyEvent(initial, { id: "prologue", choice: "keepTape" }, policy);
  assert.equal(keep.evidence.E1, true);
  assert.equal(keep.W, 0);
  const exposed = exposeV2PrologueTape(keep);
  assert.equal(exposed.W, 1);
  assert.equal(exposed.ap, keep.ap);
  assert.equal(exposed.earlyEvents.tapeExposed, true);
  assert.equal(exposeV2PrologueTape({ ...keep, W: 5 }).W, 5);
  assert.throws(() => exposeV2PrologueTape(exposed), /已曝光/);
  assert.throws(() => executeV2EarlyEvent(keep, { id: "prologue", choice: "photoOnly" }, policy), /已選擇/);

  const copy = executeV2EarlyEvent(initial, { id: "prologue", choice: "sendCopy" }, policy);
  assert.equal(copy.earlyEvents.externalBackupBooked, true);
  assert.equal(copy.earlyEvents.earlyArchiveRestriction, true);
  assert.equal(copy.evidence.E1, false);
  assert.throws(() => exposeV2PrologueTape(copy), /無法觸發/);
  assert.equal(executeV2EarlyEvent(initial, { id: "prologue", choice: "sendCopy" },
    { ...policy, sendCopyGrantsE1: true }).evidence.E1, true);

  const photo = executeV2EarlyEvent(initial, { id: "prologue", choice: "photoOnly" }, policy);
  assert.equal(photo.evidence.E1, false);
  assert.equal(photo.earlyEvents.externalBackupBooked, false);
  assert.throws(() => exposeV2PrologueTape(photo), /無法觸發/);
  assert.equal(initial.ap, 5);
});

test("第 7 天 W 由 2 到 3 後需請葉眠陪同，補證據仍扣原有 1 AP", () => {
  const request = { id: "archiveEscort", choice: "request" } as const;
  const backup = { id: "backupE1", choice: "backup" } as const;
  const day7 = { ...createInitialV2GameState(), day: 7, W: 2 };
  assert.throws(() => executeV2EarlyEvent(day7, request, policy), /無須/);
  const noted = executeV2EarlyEvent(day7, { id: "day7", choice: "noteCode" }, policy);
  assert.equal(noted.W, 3);
  assert.throws(() => executeV2EarlyEvent(noted, backup, policy), /需要葉眠陪同/);
  const escorted = executeV2EarlyEvent(noted, request, policy);
  assert.equal(escorted.ap, noted.ap);
  assert.equal(escorted.W, noted.W);
  assert.deepEqual(escorted.evidence, noted.evidence);
  assert.throws(() => executeV2EarlyEvent(escorted, request, policy), /已選擇/);
  const backedUp = executeV2EarlyEvent(escorted, backup, policy);
  assert.equal(backedUp.evidence.E1, true);
  assert.equal(backedUp.ap, escorted.ap - 1);
  assert.throws(() => executeV2EarlyEvent({ ...escorted, day: 8 }, request, policy), /第 7 天/);
});

test("Day 1 記錄調查與提醒；Day 2 夜間依候選分流", () => {
  const initial = { ...createInitialV2GameState(), W: 2 };
  const followUp = executeV2EarlyEvent(initial, { id: "day1", choice: "askWestWing" }, policy);
  assert.equal(followUp.W, 3);
  assert.equal(followUp.earlyEvents.westWingInquiry, true);
  assert.equal(executeV2EarlyEvent(initial, { id: "day1", choice: "acceptRules" }, policy).W, 1);
  assert.equal(executeV2EarlyEvent(initial, { id: "day1", choice: "askNurse" }, policy)
    .earlyEvents.nightWarningHeard, true);

  const day2 = { ...initial, day: 2 };
  const respectful = executeV2EarlyEvent(day2, { id: "day2", choice: "accompany" }, policy);
  const inspect = executeV2EarlyEvent(day2, { id: "day2", choice: "inspect" }, policy);
  assert.equal(settleV2Night(respectful, schedule).earlyEvents.day2NightOutcome, "askedForHelp");
  assert.equal(settleV2Night(inspect, schedule).earlyEvents.day2NightOutcome, "nurseIntervened");
  assert.equal(settleV2Night(day2, schedule).earlyEvents.day2NightOutcome, undefined);
});

test("Day 2、3、5、6 專屬數值符合企劃且只套用一次", () => {
  const rows: readonly [number, "A" | "B" | "C", V2EarlyEventRequest, number, number, number, number][] = [
    [2, "A", { id: "day2", choice: "inspect" }, 30, 5, 20, 10],
    [2, "A", { id: "day2", choice: "accompany" }, 22, 20, 20, 10],
    [2, "A", { id: "day2", choice: "coPlan" }, 27, 17, 17, 10],
    [3, "B", { id: "day3", choice: "alwaysStay" }, 15, 45, 35, 30],
    [3, "B", { id: "day3", choice: "promise" }, 22, 38, 22, 10],
    [3, "B", { id: "day3", choice: "cutVine" }, 30, 18, 38, 10],
    [5, "C", { id: "day5", choice: "calm" }, 18, 0, 35, 10],
    [5, "C", { id: "day5", choice: "askPhoto" }, 10, 15, 35, 10],
    [5, "C", { id: "day5", choice: "returnPhoto" }, 10, 13, 30, 10],
    [6, "B", { id: "day6", choice: "readTogether" }, 15, 42, 24, 10],
    [6, "B", { id: "day6", choice: "express" }, 20, 37, 30, 0],
    [6, "B", { id: "day6", choice: "practice" }, 20, 35, 24, 0]
  ];
  for (const [day, patientId, request, H, T, R, D] of rows) {
    const base = applyV2NumericEffect({ ...createInitialV2GameState(), day }, { patient: { id: patientId, delta: { D: 10 } } });
    const result = executeV2EarlyEvent(base, request, policy);
    assert.deepEqual(result.patients, { ...base.patients, [patientId]: { H, T, R, D } });
    assert.deepEqual(result.visitedToday, [patientId]);
    assert.equal(result.ap, 4);
    assert.equal(result.earlyEvents.choices[request.id], request.choice);
    assert.throws(() => executeV2EarlyEvent(result, request, policy), /已選擇/);
  }
  const day6 = { ...createInitialV2GameState(), day: 6 };
  const practice = executeV2EarlyEvent(day6, { id: "day6", choice: "practice" },
    { ...policy, treatmentInvestigationCost: 0, patientEventCountsAsVisit: false });
  assert.equal(practice.earlyEvents.practicedIndependence, true);
  assert.equal(practice.ap, 5);
  assert.deepEqual(practice.visitedToday, []);
  assert.throws(() => executeV2EarlyEvent(practice, { id: "day6", choice: "express" }, policy), /已選擇/);
});

test("Day 4 守約與失約於結算一次處理，候選方案可選擇是否疊加忽略", () => {
  for (const missedPromise of ["stackWithNeglect", "replaceNeglect"] as const) {
    const day3 = { ...createInitialV2GameState(), day: 3 };
    const promised = executeV2EarlyEvent(day3, { id: "day3", choice: "promise" }, { ...policy, missedPromise });
    const day4 = advanceV2Day(promised, schedule);
    assert.equal(day4.earlyEvents.promiseOutcome, undefined);
    const missed = settleV2Night(day4, schedule);
    const stacked = missedPromise === "stackWithNeglect";
    assert.equal(missed.earlyEvents.promiseOutcome, "missed");
    assert.deepEqual(missed.patients.B, { H: stacked ? 18 : 22, T: stacked ? 25 : 28, R: stacked ? 30 : 22, D: 10 });
    assert.throws(() => settleV2Night(missed, schedule), /今日夜間已結算/);
    assert.deepEqual(advanceV2Day(missed, schedule).patients, missed.patients);

    const visit = executeV2Action(day4, { id: "coPlan", patientId: "B" });
    const kept = advanceV2Day(visit, schedule);
    assert.equal(kept.earlyEvents.promiseOutcome, "kept");
    assert.deepEqual(kept.patients.B, visit.patients.B);
  }
});

test("Day 4 解鎖來源為後端事件狀態，病歷與設備互斥", () => {
  const day4 = { ...createInitialV2GameState(), day: 4 };
  const records = executeV2EarlyEvent(day4, { id: "day4", choice: "negotiateRecords" }, policy);
  const device = executeV2EarlyEvent(day4, { id: "day4", choice: "acceptDevice" }, policy);
  assert.equal(records.ap, 4);
  assert.equal(executeV2Action(records, { id: "professionalTreatment", patientId: "B" }).patients.B.H, 30);
  assert.throws(() => executeV2Action(records, { id: "transferTherapy", patientId: "B" }), /需要已解鎖設備/);
  assert.throws(() => executeV2Action(device, { id: "professionalTreatment", patientId: "B" }), /需要病歷/);
  assert.equal(executeV2Action(device, { id: "transferTherapy", patientId: "B" }).M, 35);
  assert.throws(() => executeV2EarlyEvent(records, { id: "day4", choice: "acceptDevice" }, policy), /已選擇/);
  assert.equal(executeV2EarlyEvent(day4, { id: "day4", choice: "refuseDevice" }, policy).W, 1);
});

test("Day 5 妹妹線索依候選判準檢查信任，未達追問標記後續", () => {
  const day5 = applyV2NumericEffect({ ...createInitialV2GameState(), day: 5 }, { patient: { id: "C", delta: { T: 10 } } });
  const ask = { id: "day5", choice: "askPhoto" } as const;
  const before = executeV2EarlyEvent(day5, ask, { ...policy, day5TrustTiming: "beforeChoice" });
  const after = executeV2EarlyEvent(day5, ask, policy);
  assert.equal(before.earlyEvents.needsTrustFollowup, true);
  assert.equal(before.earlyEvents.sisterDisclosed, false);
  assert.equal(after.earlyEvents.sisterDisclosed, true);
  assert.equal(after.earlyEvents.needsTrustFollowup, false);
});

test("Day 7 支援受限檔案室、E1 備份、E2 及錄影帶線索", () => {
  const initial = createInitialV2GameState();
  const copy = executeV2EarlyEvent(initial, { id: "prologue", choice: "sendCopy" }, policy);
  const day7 = { ...copy, day: 7 };
  const backup = { id: "backupE1", choice: "backup" } as const;
  assert.throws(() => executeV2EarlyEvent(day7, backup, policy), /需要葉眠陪同/);
  const backed = executeV2EarlyEvent(day7, backup, policy, { escortedByNurse: true });
  assert.equal(backed.evidence.E1, true);
  assert.equal(backed.ap, 4);
  assert.throws(() => executeV2EarlyEvent(backed, backup, policy, { escortedByNurse: true }), /已選擇/);
  assert.throws(() => executeV2EarlyEvent({ ...initial, day: 7 }, { id: "day7", choice: "showTape" }, policy), /需要 E1/);
  const shown = executeV2EarlyEvent(backed, { id: "day7", choice: "showTape" }, policy, { escortedByNurse: true });
  assert.equal(shown.earlyEvents.tapeExplanationHeard, true);
  assert.equal(shown.W, 2);
  const evidence = executeV2EarlyEvent(day7, { id: "day7", choice: "noteCode" },
    { ...policy, earlyArchiveRestriction: "recordOnly" });
  assert.equal(evidence.evidence.E2, true);
  assert.equal(evidence.W, 1);
  const highW = { ...initial, day: 7, W: 3 };
  assert.throws(() => executeV2EarlyEvent(highW, { id: "day7", choice: "returnRecord" }, policy), /需要葉眠陪同/);
  assert.equal(executeV2EarlyEvent(highW, { id: "day7", choice: "returnRecord" }, policy, { escortedByNurse: true }).W, 2);
});

test("事件遇 AP 不足、日期不符、非法選項或夜間已結算時保持原狀", () => {
  const day2 = { ...createInitialV2GameState(), day: 2 };
  const choice = { id: "day2", choice: "inspect" } as const;
  const cases = [
    [spendV2AP(day2, 5), choice, /AP 不足/],
    [{ ...day2, day: 1 }, choice, /僅適用於第 2 天/],
    [day2, { id: "day2", choice: "toString" } as unknown as V2EarlyEventRequest, /未知選項/],
    [settleV2Night(day2, schedule), choice, /今日已結算/]
  ] as const;
  for (const [state, request, error] of cases) {
    const before = structuredClone(state);
    assert.throws(() => executeV2EarlyEvent(state, request, policy), error);
    assert.deepEqual(state, before);
  }
});
