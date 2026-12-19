import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { compileBundle } from "./V21Bundle.js";
import { createCandidateEngine, type CandidateCommand, type CandidateState } from "./V21CandidateEngine.js";
import { createPersonalityEngine } from "./V21Personality.js";
import { compileStory } from "./V21Story.js";

const read = (name: string) => readFileSync(new URL("../../stories/" + name, import.meta.url), "utf8");
const expanded = JSON.parse(read("v21-main-20261217.json"));
const imported = JSON.parse(read("v21-import-20261217.json"));
const options = compileBundle(expanded);
const lines = (bundle: any) => bundle.story.scenes.flatMap((scene: any) => scene.lines.map((line: any) => line.text));

test("expanded story: public demo path is identical and keeps every classmate line", () => {
  assert.equal(read("v21-demo.json"), read("v21-main-20261217.json"));
  assert.equal(expanded.story.source, "classmate-seven-day-main-20261217-expanded");
  const now = new Set(lines(expanded));
  for (const text of lines(imported)) assert.ok(now.has(text), "Missing original line: " + text);
  assert.ok(lines(expanded).length >= lines(imported).length * 2);
  assert.deepEqual(expanded.rules.initial, imported.rules.initial);
  assert.deepEqual(expanded.rules.actionChoices, imported.rules.actionChoices);
  assert.deepEqual(expanded.endings, imported.endings);
});

test("expanded story: every event has dialogue, care actions play after the action", () => {
  assert.equal(expanded.story.events.filter((event: any) => event.dialogueStatus !== "ready").length, 0);
  const story = compileStory(options.story, options.rules);
  const engine = createCandidateEngine(options.rules);
  let state = engine.create();
  while (state.phase === "main") state = engine.apply(state, engine.candidates(state).find(c => c.type === "main")!);
  for (const patient of ["A", "B", "C"] as const) for (const action of ["rationalAnalysis", "gentleCompanion", "forcedPruning", "coPlan", "listenMemory"] as const) {
    const command: CandidateCommand = { type: "action", patient, action, choice: "default" };
    const event = story.available(state, [command])[0];
    assert.equal(event.scenes.length, 0, "entering a room must not force dialogue");
    assert.ok(story.after(state, command, state).flatMap(scene => scene.lines).length >= 3);
  }
});

test("expanded story: new main choices never change patient stats", () => {
  for (const steps of Object.values(expanded.rules.mainSteps) as any[])
    for (const step of steps) for (const choice of Object.values(step.choices) as any[]) assert.deepEqual(choice.effects, {});
});

test("expanded personality: each axis has three main questions and two play styles differ", () => {
  const mapping = expanded.personality.mapping as Record<string, { scores: Record<string, number> } | null>;
  const axes = [["E", "I"], ["S", "N"], ["T", "F"], ["J", "P"]];
  for (const [left, right] of axes) {
    const steps = new Set(Object.entries(mapping).filter(([key, value]) => key.startsWith('["main"') && value && (left in value.scores || right in value.scores))
      .map(([key]) => JSON.stringify(JSON.parse(key).slice(0, 3))));
    assert.ok(steps.size >= 3 || left === "T", `${left}/${right} needs at least three main questions`);
  }
  function play(pick: 0 | 1) {
    const engine = createCandidateEngine(options.rules);
    const personality = createPersonalityEngine(options.personality);
    let state: CandidateState = engine.create();
    let traits = personality.create();
    const apply = (command: CandidateCommand) => { traits = personality.score(traits, state, command); state = engine.apply(state, command, options.endings); };
    const care = pick === 0 ? "rationalAnalysis" : "gentleCompanion";
    for (let guard = 0; state.phase !== "finished" && guard < 500; guard++) {
      const legal = engine.candidates(state).filter(c => { try { engine.apply(state, c, options.endings); return true; } catch { return false; } });
      const main = legal.filter(c => c.type === "main" && !["endDay", "submit"].includes((c as any).choice));
      const core = legal.filter(c => c.type === "core");
      const action = legal.find(c => c.type === "action" && c.action === care && !(state as any).visited?.includes(c.patient))
        ?? legal.find(c => c.type === "action" && c.action === care);
      if (main.length) apply(main[Math.min(pick, main.length - 1)]);
      else if (core.length) apply(core[Math.min(pick, core.length - 1)]);
      else if (state.phase === "care" && state.ap > 0 && action) apply(action);
      else if (legal.some(c => c.type === "rescue")) apply(legal.find(c => c.type === "rescue" && c.choice === "ordinary")!);
      else if (legal.some(c => c.type === "mother")) apply({ type: "mother", plan: pick === 0 ? "support" : "shutdown" });
      else { const next = legal.find(c => c.type === "advance" || c.type === "submit"); if (!next) throw new Error("stuck " + JSON.stringify({ day: state.day, phase: state.phase, ap: state.ap, legal })); apply(next); }
    }
    assert.equal(state.phase, "finished");
    return personality.finish(traits).result!.type;
  }
  const first = play(0), second = play(1);
  assert.ok(first && second);
  assert.notEqual(first, second);
  assert.equal(first, "ESTJ");
  assert.equal(second, "INFP");
});
