import assert from "node:assert/strict";
import test from "node:test";
import { V2_CANDIDATE_PROFILES } from "./V2CandidateProfiles.js";
import { executeV2EarlyEvent, type V2EarlyEventPolicy } from "./V2EarlyEvents.js";
import { createInitialV2GameState, type V2GameState } from "./V2GameState.js";
import { executeV2MidEvent, type V2MidEventPolicy, type V2MidEventRequest } from "./V2MidEvents.js";
import { advanceV2Day, type V2SchedulePolicy } from "./V2Schedule.js";

const policy: V2MidEventPolicy = {
  trustGateScope: "wholeEvent", basementAccess: "sameVisit",
  treatmentInvestigationCost: 1, patientEventCountsAsVisit: true,
  day9AllDayCost: 3, coreMakeupLimit: "globalOnce", coreMakeupWindow: "afterMainDay",
  k2MakeupRequiresPractice: true, cutRootsBlocksE3Backup: true, bookBackupCost: 0,
  day10TrustFollowup: "disabled"
};

const earlyPolicy: V2EarlyEventPolicy = {
  treatmentInvestigationCost: 1, patientEventCountsAsVisit: true, sendCopyGrantsE1: false,
  earlyArchiveRestriction: "recordOnly", showTapeRequiresE1: true, day2RespectfulChoices: [],
  day5TrustTiming: "afterChoice", missedPromise: "stackWithNeglect"
};

const schedule: V2SchedulePolicy = {
  advanceWithRemainingAP: "allow", freeDialogueCountsAsVisit: false, day15Night: "skip", day21Night: "skip", personalityTies: "unresolved"
};

function withTrust(day: number, T: number): V2GameState {
  const state = createInitialV2GameState();
  return { ...state, day, patients: {
    A: { ...state.patients.A, T }, B: { ...state.patients.B, T }, C: { ...state.patients.C, T }
  } };
}

for (const [day, core, patient, request, expected] of [
  [8, "K1", "A", { id: "day8", choice: "chooseDisclosure" }, { H: 28, T: 65, R: 17, D: 0 }],
  [10, "K3", "C", { id: "day10", choice: "writeLetter" }, { H: 18, T: 62, R: 30, D: 0 }]
] as const) {
  test(`${core} 檢查選擇前 T=49／50，且同事件只能執行一次`, () => {
    assert.throws(() => executeV2MidEvent(withTrust(day, 49), request, policy), /T≥50/);
    const result = executeV2MidEvent(withTrust(day, 50), request, policy);
    assert.equal(result.cores[core], true);
    assert.deepEqual(result.patients[patient], expected);
    assert.deepEqual(result.visitedToday, [patient]);
    assert.equal(result.ap, 4);
    assert.throws(() => executeV2MidEvent(result, request, policy), /已選擇/);
  });
}

test("K2 同時需要選擇前 T≥50 及 Day 6 獨立練習", () => {
  const practice = executeV2EarlyEvent({ ...withTrust(6, 50) }, { id: "day6", choice: "practice" }, earlyPolicy);
  const request = { id: "day9", choice: "alone" } as const;
  const result = (T: number, practiced: boolean) => executeV2MidEvent({
    ...withTrust(9, T), ...(practiced ? { earlyEvents: practice.earlyEvents } : {})
  }, request, policy);
  assert.equal(result(49, true).cores.K2, false);
  assert.equal(result(50, false).cores.K2, false);
  const qualified = result(50, true);
  assert.equal(qualified.cores.K2, true);
  assert.equal(qualified.patients.B.T, 58);
});

for (const [profile, candidates] of Object.entries(V2_CANDIDATE_PROFILES)) {
  const makeup = { id: "makeupCore", core: "K2" } as const;
  const alone = { id: "day9", choice: "alone" } as const;
  const day9 = (T: number, practicedIndependence: boolean) => {
    const state = withTrust(9, T);
    return {
      ...state,
      patients: { ...state.patients, B: { H: 40, T, R: 40, D: 55 } },
      earlyEvents: { ...state.earlyEvents, practicedIndependence }
    };
  };
  const advance = (state: V2GameState) => advanceV2Day({ ...state, ap: 0 }, candidates.schedule);

  for (const practiced of [true, false]) {
    test(`${profile} 的 K2 跨日補做只補旗標（第 6 天練習：${practiced}）`, () => {
      const main = executeV2MidEvent(day9(49, practiced), alone, candidates.mid);
      assert.equal(main.cores.K2, false);
      assert.deepEqual(main.patients.B, { H: 48, T: 57, R: 32, D: 35 });
      const next = advance(main);
      const result = executeV2MidEvent(next, makeup, candidates.mid);
      assert.deepEqual(result.patients.B, next.patients.B);
      assert.equal(result.cores.K2, true);
      assert.equal(result.ap, next.ap - 1);
      assert.deepEqual(result.visitedToday, ["B"]);
      assert.throws(() => executeV2MidEvent(result, makeup, candidates.mid), /已完成或已補做/);
    });
  }

  test(`${profile} 維持 K2 同日補做窗口`, () => {
    const main = executeV2MidEvent(day9(49, true), alone, candidates.mid);
    if (profile === "acceptanceMidCandidate") {
      assert.throws(() => executeV2MidEvent(main, makeup, candidates.mid), /主事件日後/);
    } else {
      const result = executeV2MidEvent(main, makeup, candidates.mid);
      assert.deepEqual(result.patients.B, main.patients.B);
      assert.equal(result.cores.K2, true);
      assert.equal(result.ap, main.ap - 1);
    }
  });

  test(`${profile} 未領過第 9 天獨處數值，且未練習，補做 K2 仍給完整數值`, () => {
    const alternate = executeV2MidEvent(day9(55, false), { id: "day9", choice: "askNurse" }, candidates.mid);
    const next = advance(alternate);
    const { H, T, R, D } = next.patients.B;
    const result = executeV2MidEvent(next, makeup, candidates.mid);
    assert.deepEqual(result.patients.B, { H: H + 8, T: T + 8, R: R - 8, D: D - 20 });
    assert.equal(result.cores.K2, true);
    assert.equal(result.ap, next.ap - 1);
  });

  test(`${profile} 第 9 天直接取得 K2 維持原數值且不能再補做`, () => {
    const result = executeV2MidEvent(day9(50, true), alone, candidates.mid);
    assert.deepEqual(result.patients.B, { H: 48, T: 58, R: 32, D: 35 });
    assert.equal(result.cores.K2, true);
    assert.throws(() => executeV2MidEvent(advance(result), makeup, candidates.mid), /已完成或已補做/);
  });
}

test("Day 9 陪整天依候選設定扣總計 2 或 3 AP", () => {
  const request = { id: "day9", choice: "stayAllDay" } as const;
  const day9 = { ...withTrust(9, 50), ap: 2 };
  const before = structuredClone(day9);
  assert.throws(() => executeV2MidEvent(day9, request, policy), /AP 不足/);
  assert.deepEqual(day9, before);
  assert.equal(executeV2MidEvent(day9, request, { ...policy, day9AllDayCost: 2 }).ap, 0);
  const result = executeV2MidEvent({ ...day9, ap: 3 }, request, policy);
  assert.equal(result.ap, 0);
  assert.deepEqual(result.patients.B, { H: 15, T: 68, R: 30, D: 25 });
});

test("補做限制日期、信任、次數和 K2 前置，並防止與主事件重複取得", () => {
  const k1 = { id: "makeupCore", core: "K1" } as const;
  const k2 = { id: "makeupCore", core: "K2" } as const;
  for (const day of [7, 15]) assert.throws(() => executeV2MidEvent(withTrust(day, 50), k1, policy), /第 8～14 天/);
  assert.throws(() => executeV2MidEvent(withTrust(8, 50), k1, policy), /主事件日後/);
  assert.throws(() => executeV2MidEvent(withTrust(14, 49), k1, policy), /T≥50/);
  assert.throws(() => executeV2MidEvent(withTrust(14, 50), k2, policy), /獨立練習/);
  const first = executeV2MidEvent(withTrust(14, 50), k1, policy);
  assert.equal(first.ap, 4);
  assert.throws(() => executeV2MidEvent(first, k1, policy), /已完成或已補做/);
  assert.throws(() => executeV2MidEvent(first, k2, policy), /全局補做次數/);
  const second = executeV2MidEvent(first, k2, { ...policy, coreMakeupLimit: "perCoreOnce", k2MakeupRequiresPractice: false });
  assert.deepEqual(second.midEvents.coreMakeups, ["K1", "K2"]);
  assert.equal(second.cores.K2, true);
  const early = executeV2MidEvent(withTrust(8, 50), k1, { ...policy, coreMakeupWindow: "days8To14" });
  assert.throws(() => executeV2MidEvent(early, { id: "day8", choice: "chooseDisclosure" }, policy), /核心已完成/);
});

test("Day 11／13 E3 替代路徑、E4 與切斷支根的調查限制", () => {
  const day11 = withTrust(11, 50);
  assert.equal(executeV2MidEvent(day11, { id: "day11", choice: "tracePower" }, policy).evidence.E3, true);
  const flashed = executeV2MidEvent(day11, { id: "day11", choice: "touchFlower" }, policy);
  assert.equal(flashed.M, 30);
  assert.equal(flashed.midEvents.childhoodFlashback, true);
  const cared = executeV2MidEvent(day11, { id: "day11", choice: "settlePatient", patientId: "B" }, policy);
  assert.equal(cared.patients.B.R, 15);

  const backup = { id: "backupE3", choice: "backup" } as const;
  const day13 = advanceV2Day(advanceV2Day(flashed, schedule), schedule);
  const e4 = executeV2MidEvent(day13, { id: "day13", choice: "backupE4" }, policy);
  assert.equal(e4.evidence.E4, true);
  assert.equal(e4.W, 1);
  const e3 = executeV2MidEvent(e4, backup, policy);
  assert.equal(e3.evidence.E3, true);
  assert.equal(e3.ap, 3);
  assert.throws(() => executeV2MidEvent(e3, backup, policy), /已選擇/);
  const cut = executeV2MidEvent(day13, { id: "day13", choice: "cutRoots" }, policy);
  assert.equal(cut.M, 15);
  assert.throws(() => executeV2MidEvent(cut, backup, policy), /無法補查 E3/);
  assert.equal(executeV2MidEvent(cut, backup, { ...policy, cutRootsBlocksE3Backup: false }).evidence.E3, true);
});

test("Day 12 作證需要任一證據，地下室進入須鑰匙或 W<3", () => {
  const day12 = { ...withTrust(12, 50), W: 3 };
  const testimony = { id: "day12", choice: "askTestimony" } as const;
  const refused = executeV2MidEvent(day12, testimony, policy);
  assert.equal(refused.midEvents.nurseAssistance, false);
  assert.equal(refused.midEvents.choices.day12, "askTestimony");
  assert.throws(() => executeV2MidEvent(refused, testimony, policy), /已選擇/);
  for (const proof of ["E1", "E2"] as const) {
    const result = executeV2MidEvent({ ...day12, evidence: { ...day12.evidence, [proof]: true } }, testimony, policy);
    assert.equal(result.midEvents.nurseAssistance, true);
    assert.equal(result.midEvents.basementKey, false);
  }
  const day13 = { ...day12, day: 13 };
  const request = { id: "day13", choice: "askExplanation" } as const;
  assert.throws(() => executeV2MidEvent(day13, request, policy), /鑰匙或 W<3/);
  assert.throws(() => executeV2MidEvent(day13, { id: "backupE3", choice: "backup" }, policy), /鑰匙或 W<3/);
  const keyed = executeV2MidEvent(day12, { id: "day12", choice: "guaranteeAnonymity" }, policy);
  assert.equal(executeV2MidEvent({ ...keyed, day: 13 }, request, policy).midEvents.originExplained, true);
  assert.equal(executeV2MidEvent({ ...day13, W: 2 }, request, policy).W, 1);
  assert.equal(executeV2MidEvent(day12, { id: "day12", choice: "deferToDirector" }, policy).W, 1);
});

test("Day 14 隔離與外援分開驗證，換日保留準備而無危機效果", () => {
  const day14 = withTrust(14, 50);
  const isolation = { id: "prepareIsolation" } as const;
  const booking = { id: "bookBackup" } as const;
  const exhausted = { ...day14, ap: 0 };
  const before = structuredClone(exhausted);
  assert.throws(() => executeV2MidEvent(exhausted, isolation, policy), /AP 不足/);
  assert.deepEqual(exhausted, before);
  assert.throws(() => executeV2MidEvent(day14, booking, policy), /E1–E4 與 L/);
  assert.throws(() => executeV2MidEvent(withTrust(13, 50), isolation, policy), /第 14 天/);

  const ready = executeV2MidEvent(day14, isolation, policy);
  assert.equal(ready.ap, 4);
  assert.deepEqual(ready.patients, day14.patients);
  assert.throws(() => executeV2MidEvent(ready, isolation, policy), /已準備/);
  const proof = { ...ready, evidence: { E1: true, E2: true, E3: true, E4: true, E5: false } };
  assert.throws(() => executeV2MidEvent(proof, booking, policy), /E1–E4 與 L/);
  const assisted = { ...proof, midEvents: { ...proof.midEvents, nurseAssistance: true } };
  const booked = executeV2MidEvent(assisted, booking, { ...policy, bookBackupCost: 1 });
  assert.equal(booked.ap, 3);
  assert.throws(() => executeV2MidEvent(booked, booking, policy), /已預約外援/);
  const sentCopy = executeV2EarlyEvent(createInitialV2GameState(), { id: "prologue", choice: "sendCopy" }, earlyPolicy);
  assert.throws(() => executeV2MidEvent({ ...assisted, earlyEvents: sentCopy.earlyEvents }, booking, policy), /已預約外援/);
  const day15 = advanceV2Day(booked, schedule);
  assert.equal(day15.ap, 0);
  assert.equal(day15.midEvents.isolationReady, true);
  assert.equal(day15.midEvents.externalBackupBooked, true);
  assert.equal(day15.day15CrisisCompleted, false);
  assert.throws(() => advanceV2Day(day15, schedule), /危機尚未完成/);
});

test("Day 8／10 非核心選項是否受 T≥50 限制由候選設定明確決定", () => {
  for (const [day, request] of [
    [8, { id: "day8", choice: "keepSecret" }],
    [10, { id: "day10", choice: "analyze" }]
  ] as const) {
    assert.throws(() => executeV2MidEvent(withTrust(day, 49), request, policy), /T≥50/);
    assert.equal(executeV2MidEvent(withTrust(day, 50), request, policy).ap, 4);
    assert.equal(executeV2MidEvent(withTrust(day, 49), request, { ...policy, trustGateScope: "coreChoice" }).ap, 4);
  }
});

test("Day 5 追問未達門檻時，Day 10 仍標示補信任前置，不補造效果", () => {
  const missed = executeV2EarlyEvent(withTrust(5, 10), { id: "day5", choice: "askPhoto" }, earlyPolicy);
  assert.equal(missed.earlyEvents.needsTrustFollowup, true);
  const day10 = { ...withTrust(10, 50), earlyEvents: missed.earlyEvents };
  const before = structuredClone(day10);
  assert.throws(() => executeV2MidEvent(day10, { id: "day10", choice: "writeLetter" }, policy), /需要先完成補信任事件/);
  assert.deepEqual(day10, before);
});

test("Day 13 E4 使 W 從 2 升到 3 時，E3 補查依入場候選口徑處理", () => {
  const state = { ...withTrust(13, 50), W: 2 };
  const e4 = { id: "day13", choice: "backupE4" } as const;
  const e3 = { id: "backupE3", choice: "backup" } as const;
  const afterE4 = executeV2MidEvent(state, e4, policy);
  assert.equal(afterE4.W, 3);
  assert.equal(executeV2MidEvent(afterE4, e3, policy).evidence.E3, true);
  const recheck = { ...policy, basementAccess: "recheck" } as const;
  const before = structuredClone(afterE4);
  assert.throws(() => executeV2MidEvent(afterE4, e3, recheck), /鑰匙或 W<3/);
  assert.deepEqual(afterE4, before);
  const reverse = executeV2MidEvent(executeV2MidEvent(state, e3, recheck), e4, recheck);
  assert.equal(reverse.evidence.E3 && reverse.evidence.E4, true);
});

test("候選規則：第 10～14 天一次性 0 AP 補信任事件清除旗標，並與 K3 補做一致檢查", () => {
  const candidatePolicy: V2MidEventPolicy = {
    ...policy,
    day10TrustFollowup: "freeDialogue",
    k2MakeupRequiresPractice: false
  };
  const missed = executeV2EarlyEvent(withTrust(5, 10), { id: "day5", choice: "askPhoto" }, earlyPolicy);
  assert.equal(missed.earlyEvents.needsTrustFollowup, true);

  // 未啟用候選設定時維持原有拒絕行為，且一般狀態不可執行
  const day10Low = { ...withTrust(10, 50), earlyEvents: missed.earlyEvents };
  assert.throws(() => executeV2MidEvent(day10Low, { id: "trustFollowup" }, policy), /未啟用/);
  assert.throws(() => executeV2MidEvent({ ...withTrust(9, 50), earlyEvents: missed.earlyEvents }, { id: "trustFollowup" }, candidatePolicy), /第 10～14 天/);
  assert.throws(() => executeV2MidEvent({ ...withTrust(15, 50), earlyEvents: missed.earlyEvents }, { id: "trustFollowup" }, candidatePolicy), /第 8～14 天/);
  assert.throws(() => executeV2MidEvent(withTrust(10, 50), { id: "trustFollowup" }, candidatePolicy), /不需要補信任/);
  assert.throws(() => executeV2MidEvent({ ...day10Low, nightSettled: true }, { id: "trustFollowup" }, candidatePolicy), /已結算/);
  assert.throws(
    () => executeV2MidEvent(day10Low, { id: "trustFollowup", choice: "extra" } as unknown as V2MidEventRequest, candidatePolicy),
    /額外參數/
  );

  // 旗標未清除前，Day 10 主事件與後續 K3 補做皆遭封鎖
  const day11Blocked = { ...withTrust(11, 50), earlyEvents: missed.earlyEvents };
  assert.throws(() => executeV2MidEvent(day10Low, { id: "day10", choice: "writeLetter" }, candidatePolicy), /補信任事件/);
  assert.throws(() => executeV2MidEvent(day11Blocked, { id: "makeupCore", core: "K3" }, candidatePolicy), /補做 K3 前需要先完成補信任事件/);

  // Day 10 執行一次：0 AP、不改數值與探訪、僅清除旗標並記錄完成
  const clearedDay10 = executeV2MidEvent(day10Low, { id: "trustFollowup" }, candidatePolicy);
  assert.equal(clearedDay10.ap, day10Low.ap);
  assert.deepEqual(clearedDay10.patients, day10Low.patients);
  assert.deepEqual(clearedDay10.visitedToday, []);
  assert.equal(clearedDay10.earlyEvents.needsTrustFollowup, false);
  assert.equal(clearedDay10.midEvents.trustFollowupCompleted, true);
  assert.throws(() => executeV2MidEvent(clearedDay10, { id: "trustFollowup" }, candidatePolicy), /補信任事件已完成/);

  // 清除後 K3 仍須符合 T>=50
  assert.throws(
    () => executeV2MidEvent({ ...clearedDay10, patients: { ...clearedDay10.patients, C: { ...clearedDay10.patients.C, T: 49 } } }, { id: "day10", choice: "writeLetter" }, candidatePolicy),
    /T≥50/
  );
  assert.equal(executeV2MidEvent(clearedDay10, { id: "day10", choice: "writeLetter" }, candidatePolicy).cores.K3, true);

  // 錯過第 10 天後，第 11～14 天仍可執行一次並解鎖 K3 補做，避免永久封鎖
  const day14Blocked = { ...withTrust(14, 50), earlyEvents: missed.earlyEvents };
  const clearedDay14 = executeV2MidEvent(day14Blocked, { id: "trustFollowup" }, candidatePolicy);
  assert.equal(clearedDay14.earlyEvents.needsTrustFollowup, false);
  assert.equal(executeV2MidEvent(clearedDay14, { id: "makeupCore", core: "K3" }, candidatePolicy).cores.K3, true);
});
