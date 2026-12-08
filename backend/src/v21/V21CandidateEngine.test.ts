import assert from "node:assert/strict";
import test from "node:test";
import { ACTIONS, CORES, DAYS, PATIENTS, createCandidateEngine, resolveEnding, type CandidateRules, type CandidateState, type EndingRules, type Patient, type Core } from "./V21CandidateEngine.js";

// 合成測試資料，不是評分組核定的正式規則或數值。
function fixture(): CandidateRules {
  return {
    initial: { A: { H: 40, T: 40, R: 40 }, B: { H: 40, T: 40, R: 40 }, C: { H: 40, T: 40, R: 40 } },
    actionEffects: {
      rationalAnalysis: { H: 10, T: -2, R: -5 },
      gentleCompanion: { H: 2, T: 10, R: -5 },
      forcedPruning: { H: 18, T: -12, R: 8 },
      coPlan: { H: 7, T: 7, R: -8 },
      listenMemory: { H: 3, T: 12, R: -6 }
    },
    mainChoices: {
      1: { next: { effects: {} } }, 2: { next: { effects: {} } }, 3: { next: { effects: {} } },
      4: { next: { effects: {} } }, 5: { next: { effects: {} } }, 6: { next: { effects: {} } },
      7: { next: { effects: {} } }
    },
    coreChoices: {
      K1: { success: { cost: 1, grantsCore: true, effects: {}, countsAsVisit: true }, fail: { cost: 1, grantsCore: false, effects: {}, countsAsVisit: false } },
      K2: { success: { cost: 1, grantsCore: true, effects: {}, countsAsVisit: true } },
      K3: { success: { cost: 1, grantsCore: true, effects: {}, countsAsVisit: true } }
    },
    failedCoreCanRetry: false,
    neglect: { H: -4, T: -3, R: 8 },
    remainingAP: "allow", finalRemainingAP: "allow",
    crisisNight: "skip", finalNight: "apply", rescueCountsAsVisit: true,
    rescueChoices: {
      A: { ordinary: { requiresCore: false, delta: {} }, special: { requiresCore: true, delta: { R: -20 } } },
      B: { ordinary: { requiresCore: false, delta: {} }, special: { requiresCore: true, delta: { R: -20 } } },
      C: { ordinary: { requiresCore: false, delta: {} }, special: { requiresCore: true, delta: { R: -20 } } }
    },
    motherEffects: { support: {}, shutdown: {} }
  };
}

const syntheticEndings: EndingRules = {
  good: state => CORES.every(core => state.cores[core]),
  bad: state => PATIENTS.some(patient => state.patients[patient].R === 100),
  overlap: "bad"
};

type Engine = ReturnType<typeof createCandidateEngine>;

function reachCare(engine: Engine, day: number): CandidateState {
  let state = engine.create();
  while (state.day < day) {
    state = engine.apply(state, { type: "main", choice: "next" });
    state = engine.apply(state, { type: "advance" });
  }
  return engine.apply(state, { type: "main", choice: "next" });
}

test("2.1 candidate: main checkpoint is free, all five actions are 1 AP and state is immutable", () => {
  const engine = createCandidateEngine(fixture());
  const initial = engine.create();
  assert.throws(() => engine.apply(initial, { type: "action", patient: "A", action: "coPlan" }), /目前不能/);
  assert.throws(() => engine.apply(initial, { type: "advance" }), /尚未完成/);
  let state = engine.apply(initial, { type: "main", choice: "next" });
  assert.equal(state.ap, 5);
  assert.throws(() => engine.apply(state, { type: "main", choice: "next" }), /不可重複/);
  for (const action of ACTIONS) state = engine.apply(state, { type: "action", action, patient: "A" });
  assert.equal(state.ap, 0);
  assert.deepEqual(state.visited, ["A"]);
  assert.deepEqual(initial.patients.A, { H: 40, T: 40, R: 40 });
  assert.equal(initial.ap, 5);
  assert.throws(() => engine.apply(state, { type: "action", patient: "B", action: "coPlan" }), /AP 不足/);
  const next = engine.apply(state, { type: "advance" });
  assert.equal(next.day, 2);
  assert.equal(next.ap, 5);
  assert.deepEqual(next.visited, []);
  assert.deepEqual(next.patients.B, { H: 36, T: 37, R: 48 });
  assert.deepEqual(next.patients.A, state.patients.A);
});

test("2.1 candidate: numeric clamp and explicit remaining-AP policy", () => {
  const rules = { ...fixture(), remainingAP: "requireEmpty" as const, initial: { A: { H: 99, T: 1, R: 99 }, B: { H: 40, T: 40, R: 40 }, C: { H: 40, T: 40, R: 40 } } };
  const engine = createCandidateEngine(rules);
  let state = reachCare(engine, 1);
  assert.throws(() => engine.apply(state, { type: "advance" }), /尚有 AP/);
  state = engine.apply(state, { type: "action", patient: "A", action: "forcedPruning" });
  assert.deepEqual(state.patients.A, { H: 100, T: 0, R: 100 });
  for (let i = 0; i < 4; i++) state = engine.apply(state, { type: "action", patient: "A", action: "coPlan" });
  assert.equal(engine.apply(state, { type: "advance" }).day, 2);
});

test("2.1 candidate: core unlock dates, attempt policies and cutoff", () => {
  const engine = createCandidateEngine(fixture());
  let state = reachCare(engine, 1);
  assert.throws(() => engine.apply(state, { type: "core", core: "K1", choice: "success" }), /未開放/);
  state = reachCare(engine, 2);
  assert.throws(() => engine.apply(state, { type: "core", core: "K2", choice: "success" }), /未開放/);
  state = engine.apply(state, { type: "core", core: "K1", choice: "fail" });
  assert.equal(state.cores.K1, false);
  assert.throws(() => engine.apply(state, { type: "core", core: "K1", choice: "success" }), /已完成/);

  const retry = createCandidateEngine({ ...fixture(), failedCoreCanRetry: true });
  let attempt = reachCare(retry, 2);
  attempt = retry.apply(attempt, { type: "core", core: "K1", choice: "fail" });
  attempt = retry.apply(attempt, { type: "core", core: "K1", choice: "success" });
  assert.equal(attempt.cores.K1, true);
  assert.throws(() => retry.apply(attempt, { type: "core", core: "K1", choice: "success" }), /已完成/);
  assert.throws(() => engine.apply(reachCare(engine, 3), { type: "core", core: "K3", choice: "success" }), /未開放/);
  for (const core of CORES) assert.equal(engine.apply(reachCare(engine, 5), { type: "core", core, choice: "success" }).cores[core], true);
  assert.throws(() => engine.apply(reachCare(engine, 6), { type: "core", core: "K3", choice: "success" }), /未開放/);
});

test("2.1 candidate: crisis is 0 AP, ordered rescue, core gating and two device options", () => {
  const engine = createCandidateEngine(fixture());
  let state = reachCare(engine, 6);
  assert.equal(state.ap, 0);
  assert.throws(() => engine.apply(state, { type: "action", patient: "A", action: "coPlan" }), /不能執行/);
  assert.throws(() => engine.apply(state, { type: "advance" }), /尚未完成/);
  assert.throws(() => engine.apply(state, { type: "mother", plan: "shutdown" }), /先完成/);
  assert.throws(() => engine.apply(state, { type: "rescue", patient: "B", choice: "ordinary" }), /依序/);
  assert.throws(() => engine.apply(state, { type: "rescue", patient: "A", choice: "special" }), /核心/);
  for (const patient of PATIENTS) state = engine.apply(state, { type: "rescue", patient, choice: "ordinary" });
  assert.equal(state.phase, "mother");
  const supported = engine.apply(state, { type: "mother", plan: "support" });
  const shutdown = engine.apply(state, { type: "mother", plan: "shutdown" });
  assert.equal(supported.motherPlan, "support");
  assert.equal(shutdown.motherPlan, "shutdown");
  assert.equal(engine.apply(shutdown, { type: "advance" }).ap, 5);
});

test("2.1 candidate: three synthetic full seven-day routes, final lock and no default ending rules", () => {
  for (const target of ["good", "normal", "bad"] as const) {
    const engine = createCandidateEngine(fixture());
    let state = engine.create();
    for (const day of DAYS) {
      assert.equal(state.day, day);
      state = engine.apply(state, { type: "main", choice: "next" });
      if (day === 6) {
        for (const patient of PATIENTS) state = engine.apply(state, { type: "rescue", patient, choice: target === "good" ? "special" : "ordinary" });
        state = engine.apply(state, { type: "mother", plan: "shutdown" });
      } else if (target !== "bad") {
        // Visit every patient to avoid the synthetic neglect penalty.
        for (const patient of PATIENTS) state = engine.apply(state, { type: "action", patient, action: "coPlan" });
        const core = ({ 2: "K1", 3: "K2", 4: "K3" } as Partial<Record<number, Core>>)[day];
        if (target === "good" && core) state = engine.apply(state, { type: "core", core, choice: "success" });
      } else {
        for (let i = 0; i < 5; i++) state = engine.apply(state, { type: "action", patient: "A", action: "forcedPruning" });
      }
      if (day < 7) state = engine.apply(state, { type: "advance" });
    }
    assert.throws(() => engine.apply(state, { type: "advance" }), /提交報告/);
    assert.throws(() => engine.apply(state, { type: "submit" }), /尚未提供/);
    const result = engine.apply(state, { type: "submit" }, syntheticEndings);
    assert.equal(result.ending, target);
    assert.equal(result.phase, "finished");
    assert.deepEqual(result.mainDone, DAYS);
    assert.throws(() => engine.apply(result, { type: "submit" }, syntheticEndings), /已結束/);
  }
});

test("2.1 candidate: overlapping endings need explicit precedence, unmatched state is normal", () => {
  const state = createCandidateEngine(fixture()).create();
  const yes = () => true, no = () => false;
  assert.equal(resolveEnding(state, { good: yes, bad: yes, overlap: "good" }), "good");
  assert.equal(resolveEnding(state, { good: yes, bad: yes, overlap: "bad" }), "bad");
  assert.equal(resolveEnding(state, { good: no, bad: no, overlap: "bad" }), "normal");
});
