import assert from "node:assert/strict";
import test from "node:test";
import { createCandidateEngine, type CandidateRules } from "./V21CandidateEngine.js";
import { compileStory, createStoryTemplate, storyCatalog } from "./V21Story.js";
import { fixture } from "./V21SyntheticFixture.js";

export function multiStepRules(): CandidateRules {
  const rules = fixture();
  return {
    ...rules,
    mainSteps: { ...rules.mainSteps, 1: [
      { id: "intro", choices: { next: { effects: {} } } },
      { id: "arrival", choices: { next: { effects: { A: { H: 1 } } }, alternate: { effects: { A: { T: 1 } } } } }
    ] },
    actionChoices: { ...rules.actionChoices, A: { ...rules.actionChoices.A, coPlan: { calm: { H: 7, T: 7, R: -8 }, listen: { T: 12 } } } }
  };
}

test("2.1 multistep main: every checkpoint is free; duplicate or out-of-order steps cannot skip care", () => {
  const engine = createCandidateEngine(multiStepRules());
  const start = engine.create();
  assert.throws(() => engine.apply(start, { type: "main", step: "arrival", choice: "next" }), /順序/);
  const middle = engine.apply(start, { type: "main", step: "intro", choice: "next" });
  assert.equal(middle.ap, 5);
  assert.equal(middle.phase, "main");
  assert.deepEqual(middle.mainDone, []);
  assert.throws(() => engine.apply(middle, { type: "main", step: "intro", choice: "next" }), /順序/);
  assert.throws(() => engine.apply(middle, { type: "advance" }), /尚未完成/);
  const care = engine.apply(middle, { type: "main", step: "arrival", choice: "next" });
  assert.equal(care.phase, "care");
  assert.equal(care.ap, 5);
  assert.deepEqual(care.mainDone, [1]);
  const calm = engine.apply(care, { type: "action", patient: "A", action: "coPlan", choice: "calm" });
  const listen = engine.apply(care, { type: "action", patient: "A", action: "coPlan", choice: "listen" });
  assert.deepEqual(calm.patients.A, { H: 48, T: 47, R: 32 });
  assert.deepEqual(listen.patients.A, { H: 41, T: 52, R: 40 });
  assert.equal(calm.ap, 4);
  assert.equal(listen.ap, 4);
  assert.throws(() => engine.apply(care, { type: "action", patient: "A", action: "coPlan", choice: "default" }), /未知選項/);
  const day2 = engine.apply(calm, { type: "advance" });
  assert.equal(day2.mainStepIndex, 0);
  assert.deepEqual(engine.candidates(day2), [{ type: "main", step: "daily", choice: "next" }]);
});

test("2.1 story template: all groups, options and endings are present, no invented dialogue", () => {
  const rules = multiStepRules();
  const input = createStoryTemplate(rules);
  const story = compileStory(input, rules);
  assert.equal(input.events.length, storyCatalog(rules).length);
  assert.equal(input.events.filter(event => event.id.startsWith("action-")).length, 15);
  assert.deepEqual(Object.keys(input.events.find(event => event.id === "action-A-coPlan")!.choices), ["calm", "listen"]);
  assert.ok(input.events.every(event => event.dialogueStatus === "pending" && event.scenes.length === 0));
  assert.deepEqual(Object.keys(input.endings), ["good", "normal", "bad"]);
  assert.equal(story.source, "candidate-template");
});

test("2.1 story validation: rejects missing/extra choices, duplicate ids, broken references and fake readiness", () => {
  const rules = multiStepRules();
  const make = () => createStoryTemplate(rules);
  const missing = make();
  missing.events.pop();
  assert.throws(() => compileStory(missing, rules), /缺少事件/);
  const duplicate = make();
  duplicate.events.push(duplicate.events[0]);
  assert.throws(() => compileStory(duplicate, rules), /重複 ID/);
  const badChoice = make();
  badChoice.events[0].choices.extra = { label: "測試", afterScenes: [] };
  assert.throws(() => compileStory(badChoice, rules), /欄位不符/);
  const badReference = make();
  badReference.events[0].scenes.push("absent");
  assert.throws(() => compileStory(badReference, rules), /未知場景/);
  const ready = make();
  ready.events[0].dialogueStatus = "ready";
  assert.throws(() => compileStory(ready, rules), /缺少完整台詞/);
  const unsafe = make();
  unsafe.assets.push({ id: "portrait", kind: "portrait", path: "/assets/../secret.png" });
  assert.throws(() => compileStory(unsafe, rules), /路徑不合法/);
});

test("2.1 story resolves speakers and assets, filters choices, and returns selected after-scenes", () => {
  const rules = multiStepRules();
  const input = createStoryTemplate(rules);
  input.speakers.push({ id: "test", name: "測試角色" });
  input.assets.push({ id: "portrait", kind: "portrait", path: "/assets/characters/A-i.PNG" });
  input.scenes.push({
    id: "testScene", name: "合成測試場景", assetStatus: "pending", background: null, audio: [],
    lines: [{ speaker: "test", text: "合成測試台詞", portrait: "portrait", audio: null }]
  });
  const first = input.events.find(event => event.id === "main-1-intro")!;
  first.dialogueStatus = "ready";
  first.scenes = ["testScene"];
  first.choices.next.afterScenes = ["testScene"];
  const compiled = compileStory(input, rules);
  const engine = createCandidateEngine(rules);
  const start = engine.create();
  const command = { type: "main", step: "intro", choice: "next" } as const;
  const group = compiled.available(start, [command])[0];
  assert.equal(group.id, first.id);
  assert.equal(group.scenes[0].lines[0].speaker.name, "測試角色");
  assert.equal(group.scenes[0].lines[0].portrait?.path, "/assets/characters/A-i.PNG");
  const next = engine.apply(start, command);
  assert.equal(compiled.after(start, command, next)[0].id, "testScene");
  input.scenes[0].lines[0].portrait = "missing";
  assert.throws(() => compileStory(input, rules), /找不到相符素材/);
});
