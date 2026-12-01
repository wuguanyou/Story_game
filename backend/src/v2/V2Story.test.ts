import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { compileV2Story, getV2StoryView } from "./V2Story.js";

const sourceFile = new URL("../../stories/v2-prologue-day02.json", import.meta.url);
const batch = () => JSON.parse(readFileSync(sourceFile, "utf8"));

test("V2 劇情以當日可用指令篩選事件與選項，並解析說話者與素材引用", () => {
  const input = batch();
  input.assets.push(
    { id: "screen", kind: "background", path: "/assets/backgrounds/screen.png" },
    { id: "news", kind: "portrait", path: "/assets/portraits/news.png" },
    { id: "static", kind: "audio", path: "/assets/audio/static.ogg" }
  );
  Object.assign(input.scenes[0], { background: "screen", audio: ["static"] });
  Object.assign(input.scenes[0].lines[0], { portrait: "news", audio: "static" });
  const compiled = compileV2Story(input);
  const command = { choice: "keepTape", id: "prologue", type: "earlyEvent" };
  const view = getV2StoryView(compiled, 1, [command]);
  assert.deepEqual(view.events.map(event => event.id), ["prologue"]);
  assert.deepEqual(view.events[0].options.map(option => option.command), [command]);
  const scene = view.events[0].scenes[0];
  assert.equal(scene.background?.id, "screen");
  assert.equal(scene.audio[0].id, "static");
  assert.equal(scene.lines[0].speaker.name, "新聞主播");
  assert.equal(scene.lines[0].portrait?.id, "news");
  assert.equal(scene.lines[0].audio?.id, "static");
  assert.deepEqual(getV2StoryView(compiled, 2, [command]).events, []);
  assert.deepEqual(getV2StoryView(compiled, 1, []).events, []);
});

test("V2 劇情驗證拒絕重複 ID、缺欄位、規則欄位、無效指令與錯誤引用", () => {
  const cases: [string, (input: ReturnType<typeof batch>) => void, RegExp][] = [
    ["事件 ID", input => { input.events[1].id = input.events[0].id; }, /events: 重複 ID/],
    ["選項 ID", input => { input.events[0].options[1].id = input.events[0].options[0].id; }, /options: 重複 ID/],
    ["重複指令", input => { input.events[0].options[1].command = input.events[0].options[0].command; }, /當日指令重複/],
    ["缺欄位", input => { delete input.scenes[0].lines[0].text; }, /text: 缺少欄位/],
    ["數值效果", input => { input.events[0].options[0].effect = { ap: 0 }; }, /effect: 未知欄位/],
    ["未知指令", input => { input.events[0].options[0].command.type = "invented"; }, /不存在的 V2 指令/],
    ["錯誤選項", input => { input.events[0].options[0].command.choice = "notAChoice"; }, /不存在的 V2 指令/],
    ["額外參數", input => { input.events[0].options[0].command.actor = "nurse"; }, /不存在的 V2 指令/],
    ["錯誤日期", input => { input.events[2].day = 1; }, /事件日期/],
    ["場景引用", input => { input.events[0].scenes[0] = "missing"; }, /未知引用/],
    ["說話者引用", input => { input.scenes[0].lines[0].speaker = "missing"; }, /未知引用/],
    ["素材引用", input => { input.scenes[0].background = "missing"; }, /未知引用/],
    ["素材種類", input => {
      input.assets.push({ id: "clip", kind: "audio", path: "/assets/clip.ogg" });
      input.scenes[0].background = "clip";
    }, /素材類型須為 background/],
    ["素材路徑", input => { input.assets.push({ id: "clip", kind: "audio", path: "/assets/../clip.ogg" }); }, /本機素材路徑/],
    ["未交付台詞", input => {
      input.events[2].dialogueStatus = "ready";
      input.scenes.find((scene: { id: string }) => scene.id === "shenWuRoom").lines = [];
    }, /ready 事件須有台詞/]
  ];
  for (const [name, change, expected] of cases) {
    const input = batch();
    change(input);
    assert.throws(() => compileV2Story(input), expected, name);
  }
});

test("V2 劇情驗證拒絕固定日期之外的指令綁定", () => {
  const invalid: [number, Record<string, string>][] = [
    [1, { type: "beginCrisis" }],
    [14, { type: "rescue", patientId: "A", choice: "openWithConsent" }],
    [16, { type: "personalitySkill", target: "A" }],
    [14, { type: "finishRescues" }],
    [16, { type: "resolveMotherPlant", plan: "evacuate" }],
    [7, { type: "midEvent", id: "makeupCore", core: "K1" }],
    [15, { type: "midEvent", id: "makeupCore", core: "K3" }],
    [13, { type: "midEvent", id: "prepareIsolation" }],
    [15, { type: "midEvent", id: "bookBackup" }],
    [17, { type: "postCrisisEvent", id: "makeupL" }],
    [20, { type: "finalDayAction", id: "organizeEvidence" }],
    [20, { type: "finalDayAction", id: "farewell", patientId: "A" }],
    [20, { type: "submitReport" }],
    [21, { type: "advanceDay" }],
    [15, { type: "action", id: "coPlan", patientId: "A" }]
  ];
  for (const [day, command] of invalid) {
    assert.throws(() => compileV2Story(storyWithCommand(day, command)), /事件日期/, JSON.stringify({ day, command }));
  }
});

function storyWithCommand(day: number, command: Record<string, string>) {
  const input = batch();
  input.events = [{ ...input.events[0], day, options: [{ id: "testOption", label: "測試選項", command }] }];
  return input;
}

test("V2 劇情允許正確日期的指令，即使仍需在遊戲中達成解鎖條件", () => {
  const valid: [number, Record<string, string>][] = [
    [15, { type: "beginCrisis" }],
    [15, { type: "rescue", patientId: "A", choice: "openWithConsent" }],
    [15, { type: "personalitySkill", target: "A" }],
    [15, { type: "personalitySkill" }],
    [15, { type: "finishRescues" }],
    [15, { type: "resolveMotherPlant", plan: "evacuate" }],
    [8, { type: "midEvent", id: "makeupCore", core: "K1" }],
    [14, { type: "midEvent", id: "makeupCore", core: "K3" }],
    [8, { type: "midEvent", id: "day8", choice: "chooseDisclosure" }],
    [14, { type: "midEvent", id: "prepareIsolation" }],
    [14, { type: "midEvent", id: "bookBackup" }],
    [18, { type: "postCrisisEvent", id: "makeupL" }],
    [21, { type: "finalDayAction", id: "organizeEvidence" }],
    [21, { type: "finalDayAction", id: "farewell", patientId: "A" }],
    [21, { type: "submitReport" }],
    [20, { type: "advanceDay" }],
    [15, { type: "freeDialogue", patientId: "A" }],
    [21, { type: "settleNight" }],
    [4, { type: "action", id: "professionalTreatment", patientId: "A" }]
  ];
  for (const [day, command] of valid) {
    const story = compileV2Story(storyWithCommand(day, command));
    assert.deepEqual(story.eventsByDay.get(day)?.[0].options[0].command, command);
  }
});
