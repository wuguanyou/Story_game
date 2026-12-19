import assert from "node:assert/strict";
import test from "node:test";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import express from "express";
import { candidateRoutes, type CandidateRouteOptions } from "./V21CandidateRoutes.js";
import { createPersonalityEngine, personalityKey, type PersonalityRules } from "./V21Personality.js";
import { createCandidateEngine, DAYS, PATIENTS, type Core } from "./V21CandidateEngine.js";
import { fixture, syntheticEndings } from "./V21SyntheticFixture.js";
import { createStoryTemplate } from "./V21Story.js";

const key = (...parts: (string | number)[]) => JSON.stringify(parts);
const scoring: PersonalityRules = {
  mapping: {
    [key("main", 1, "daily", "next")]: { scores: { I: 1, S: 1, F: 1, J: 1 }, repeat: "once" },
    [key("action", "A", "coPlan", "default")]: { scores: { E: 1 }, repeat: "once" },
    [key("action", "B", "coPlan", "default")]: { scores: { E: 1 }, repeat: "always" }
  },
  unmapped: "unscored", tie: "lastChoice", fallback: ["I", "S", "F", "J"]
};
const options: CandidateRouteOptions = { rules: fixture(), personality: scoring, endings: syntheticEndings, profile: "synthetic" };

async function withApi(run: (base: string) => Promise<void>, settings = options) {
  const app = express();
  app.use(express.json());
  app.use("/api/v21/games", candidateRoutes(settings));
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  try { await run("http://127.0.0.1:" + (server.address() as AddressInfo).port + "/api/v21/games"); }
  finally { server.close(); }
}
async function call(url: string, body?: unknown) {
  const response = await fetch(url, body === undefined ? undefined : {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body)
  });
  return { status: response.status, body: await response.json() };
}
function send(base: string, id: string, revision: number, commandId: string, command: unknown) {
  return call(base + "/" + id + "/commands", { revision, commandId, command });
}

test("2.1 personality: explicit repeat, tie fallback, all 16 types and invalid axis mappings", () => {
  const engine = createCandidateEngine(fixture());
  const before = engine.create();
  const personality = createPersonalityEngine(scoring);
  let state = personality.score(personality.create(), before, { type: "main", step: "daily", choice: "next" });
  const command = { type: "action", patient: "A", action: "coPlan", choice: "default" } as const;
  assert.equal(personalityKey(before, command), key("action", "A", "coPlan", "default"));
  state = personality.score(state, before, command);
  state = personality.score(state, before, command);
  assert.equal(state.scores.E, 1);
  assert.equal(personality.finish(state).result?.type, "ESFJ");
  assert.equal(createPersonalityEngine({ ...scoring, tie: "unresolved" }).finish(state).result?.type, null);
  for (const e of ["E", "I"] as const) for (const s of ["S", "N"] as const)
    for (const t of ["T", "F"] as const) for (const j of ["J", "P"] as const) {
      const instance = createPersonalityEngine({ ...scoring, tie: "fallback", fallback: [e, s, t, j] });
      assert.equal(instance.finish(instance.create()).result?.type, e+s+t+j);
    }
  assert.throws(() => createPersonalityEngine({ ...scoring, mapping: { x: { scores: { E: 1, I: 1 }, repeat: "once" } } }), /同軸/);
});

test("2.1 HTTP: strict inputs, isolated games, concurrent replay and atomic AP/personality", async () => {
  await withApi(async base => {
    assert.equal((await call(base, { rules: {} })).status, 400);
    const created = await Promise.all([call(base, {}), call(base, {})]);
    assert.ok(created.every(response => response.status === 201));
    const [a, b] = created.map(response => response.body);
    assert.notEqual(a.id, b.id);
    assert.equal(a.schemaVersion, "2.1-candidate");
    assert.deepEqual(a.availableCommands, [{ type: "main", step: "daily", choice: "next" }]);
    assert.equal((await send(base, a.id, 0, "bad", { type: "main", step: "daily", choice: "next", scores: { E: 99 } })).status, 400);
    assert.equal((await send(base, a.id, 0, "premature", { type: "action", patient: "A", action: "coPlan", choice: "default" })).status, 409);
    const main = await send(base, a.id, 0, "main", { type: "main", step: "daily", choice: "next" });
    assert.equal(main.status, 200);
    assert.equal(main.body.state.ap, 5);
    assert.equal(main.body.state.personality.scores.I, 1);
    const action = { type: "action", patient: "A", action: "coPlan", choice: "default" };
    const results = await Promise.all([send(base, a.id, 1, "same", action), send(base, a.id, 1, "same", action)]);
    for (const result of results) {
      assert.equal(result.status, 200);
      assert.equal(result.body.revision, 2);
      assert.equal(result.body.state.ap, 4);
      assert.equal(result.body.state.personality.scores.E, 1);
    }
    assert.equal(results.filter(response => response.body.replayed === true).length, 1);
    assert.equal((await send(base, a.id, 2, "same", { ...action, patient: "B" })).body.error, "command_id_conflict");
    assert.equal((await send(base, a.id, 1, "stale", action)).body.error, "stale_revision");
    const next = await send(base, a.id, 2, "new", action);
    assert.equal(next.body.state.ap, 3);
    assert.equal(next.body.state.personality.scores.E, 1);
    const race = await Promise.all(["r1", "r2"].map(id => send(base, a.id, 3, id, { ...action, patient: "B" })));
    assert.deepEqual(race.map(response => response.status).sort(), [200, 409]);
    const read = (await call(base + "/" + a.id)).body;
    assert.equal(read.state.ap, 2);
    assert.equal(read.state.personality.scores.E, 2);
    assert.deepEqual((await call(base + "/" + b.id)).body, b);
  });
});

test("2.1 HTTP: rejected missing mapping leaves state untouched, strict session cap", async () => {
  await withApi(async base => {
    const created = await call(base, {});
    assert.deepEqual(created.body.availableCommands, []);
    const rejected = await send(base, created.body.id, 0, "main", { type: "main", step: "daily", choice: "next" });
    assert.equal(rejected.status, 409);
    assert.deepEqual((await call(base + "/" + created.body.id)).body, created.body);
    assert.equal((await call(base, {})).body.error, "session_limit");
  }, { ...options, maxGames: 1, personality: { ...scoring, mapping: {}, unmapped: "reject" } });
});

test("2.1 HTTP: idle sessions are released when the cap is reached, active ones are kept", async () => {
  let clock = 0;
  await withApi(async base => {
    const first = await call(base, {});
    assert.equal(first.status, 201);
    clock = 60_000;
    assert.equal((await call(base, {})).body.error, "session_limit");
    assert.equal((await call(base + "/" + first.body.id)).status, 200);
    clock = 60_000 + 3_600_001;
    const second = await call(base, {});
    assert.equal(second.status, 201);
    assert.equal((await call(base + "/" + first.body.id)).status, 404);
  }, { ...options, maxGames: 1, idleMs: 3_600_000, now: () => clock });
});

test("2.1 HTTP: all three synthetic routes play through Day 7 and lock the report", async () => {
  await withApi(async base => {
    for (const target of ["good", "normal", "bad"] as const) {
      let view = (await call(base, {})).body;
      let counter = 0;
      async function choose(command: unknown) {
        assert.ok(view.availableCommands.some((value: unknown) => JSON.stringify(value) === JSON.stringify(command)), JSON.stringify(command));
        const response = await send(base, view.id, view.revision, "cmd-" + (++counter), command);
        assert.equal(response.status, 200, JSON.stringify(response.body));
        view = response.body;
      }
      for (const day of DAYS) {
        assert.equal(view.state.day, day);
        await choose({ type: "main", step: "daily", choice: "next" });
        if (day === 6) {
          assert.equal(view.state.ap, 0);
          for (const patient of PATIENTS) await choose({ type: "rescue", patient, choice: target === "good" ? "special" : "ordinary" });
          await choose({ type: "mother", plan: "shutdown" });
        } else if (target === "bad") {
          for (let i=0; i<5; i++) await choose({ type: "action", patient: "A", action: "forcedPruning", choice: "default" });
        } else {
          for (const patient of PATIENTS) await choose({ type: "action", patient, action: "coPlan", choice: "default" });
          const core = ({ 2: "K1", 3: "K2", 4: "K3" } as Partial<Record<number, Core>>)[day];
          if (target === "good" && core) await choose({ type: "core", core, choice: "success" });
        }
        if (day < 7) await choose({ type: "advance" });
      }
      await choose({ type: "submit" });
      assert.equal(view.state.ending, target);
      assert.equal(view.state.phase, "finished");
      assert.equal(view.state.personality.result.type, target === "bad" ? "ISFJ" : "ESFJ");
      assert.deepEqual(view.availableCommands, []);
      assert.equal((await send(base, view.id, view.revision, "again", { type: "submit" })).status, 409);
      const replay = await send(base, view.id, view.revision - 1, "cmd-" + counter, { type: "submit" });
      assert.equal(replay.body.replayed, true);
      assert.deepEqual(replay.body.state, view.state);
    }
  });
});

test("2.1 HTTP story: ordered presentations survive refresh and replay without duplication", async () => {
  const story = createStoryTemplate(options.rules);
  story.speakers.push({ id: "test", name: "測試" });
  story.scenes.push({ id: "testScene", name: "合成", assetStatus: "pending", background: null, audio: [], lines: [{ speaker: "test", text: "合成演出", portrait: null, audio: null }] });
  story.events.find(event => event.id === "main-1-daily")!.choices.next.afterScenes = ["testScene"];
  story.events.find(event => event.id === "action-A-coPlan")!.choices.default.afterScenes = ["testScene"];
  await withApi(async base => {
    const first = (await call(base, {})).body;
    assert.equal(first.story.events[0].id, "main-1-daily");
    assert.deepEqual(first.story.presentations, []);
    const main = { type: "main", step: "daily", choice: "next" };
    const result = (await send(base, first.id, 0, "main", main)).body;
    const action = { type: "action", patient: "A", action: "coPlan", choice: "default" };
    const played = (await send(base, first.id, 1, "action", action)).body;
    assert.deepEqual(played.story.presentations.map((row: { revision: number }) => row.revision), [1, 2]);
    assert.equal(result.story.presentations.length, 1);
    const replay = (await send(base, first.id, 0, "main", main)).body;
    assert.equal(replay.replayed, true);
    assert.deepEqual(replay.story.presentations, played.story.presentations);
    assert.deepEqual((await call(base + "/" + first.id)).body, played);
  }, { ...options, story });
});
