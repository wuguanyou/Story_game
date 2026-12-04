import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { V2_ACCEPTANCE_CANDIDATES } from "./V2CandidateProfiles.js";
import { applyV2Command, createV2Game, getV2TransitionEventIds, isKnownV2OutcomeEventId } from "./V2Game.js";
import { createInitialV2GameState } from "./V2GameState.js";
import { compileV2Story, getV2StoryView, resolveV2TransitionPresentation } from "./V2Story.js";

const sourceFile = new URL("../../stories/v2-prologue-day02.json", import.meta.url);
const crisisEndingFile = new URL("../../stories/v2-crisis-ending.fixture.json", import.meta.url);
const batch = () => JSON.parse(readFileSync(sourceFile, "utf8"));
const crisisEndingFixture = () => JSON.parse(readFileSync(crisisEndingFile, "utf8"));

test("V2 劇情以當日可用指令與同日順序篩選事件，解析引用且未選前不外洩選後場景", () => {
  const input = batch();
  input.assets.push(
    { id: "screen", kind: "background", path: "/assets/backgrounds/screen.png" },
    { id: "news", kind: "portrait", path: "/assets/portraits/news.png" },
    { id: "static", kind: "audio", path: "/assets/audio/static.ogg" }
  );
  Object.assign(input.scenes[0], { background: "screen", audio: ["static"] });
  Object.assign(input.scenes[0].lines[0], { portrait: "news", audio: "static" });
  const compiled = compileV2Story(input);
  const initial = createInitialV2GameState();
  const prologueCommand = { choice: "keepTape", id: "prologue", type: "earlyEvent" };
  const day1Command = { choice: "acceptRules", id: "day1", type: "earlyEvent" };

  // 序章與第 1 天同時可用時，先呈現序章以避免無意間跳過。
  const day1Both = getV2StoryView(compiled, initial, [prologueCommand, day1Command], 0);
  assert.deepEqual(day1Both.events.map(event => event.id), ["prologue"]);
  assert.equal(day1Both.presentation.id, "rev-0:initial");
  assert.deepEqual(day1Both.presentation.beats, []);
  assert.equal("afterScenes" in day1Both.events[0].options[0], false);

  const scene = day1Both.events[0].scenes[0];
  assert.equal(scene.background?.id, "screen");
  assert.equal(scene.audio[0].id, "static");
  assert.equal(scene.lines[0].speaker.name, "新聞主播");
  assert.equal(scene.lines[0].portrait?.id, "news");
  assert.equal(scene.lines[0].audio?.id, "static");

  // 選擇序章後，回傳選後巴士轉場，且第 1 天入院事件接續出現。
  const afterPrologue = getV2StoryView(compiled, initial, [day1Command], 1, {
    revision: 1,
    commandId: "cmd-1",
    day: 1,
    command: prologueCommand,
    outcomeEventIds: []
  });
  assert.deepEqual(afterPrologue.events.map(event => event.id), ["day1"]);
  assert.equal(afterPrologue.presentation.id, "rev-1:cmd-1");
  assert.equal(afterPrologue.presentation.beats.length, 1);
  assert.equal(afterPrologue.presentation.beats[0].kind, "choice");
  assert.deepEqual(afterPrologue.presentation.beats[0].scenes.map(item => item.id), ["busTransition"]);

  assert.deepEqual(getV2StoryView(compiled, { ...initial, day: 2 }, [prologueCommand]).events, []);
  assert.deepEqual(getV2StoryView(compiled, initial, []).events, []);

  // 連續演出紀錄與無演出轉換：resolveV2TransitionPresentation + presentationHistory 保留順序且略過空 beats
  const p1 = resolveV2TransitionPresentation(compiled, {
    revision: 1, commandId: "cmd-1", day: 1, command: prologueCommand, outcomeEventIds: []
  });
  const p2 = resolveV2TransitionPresentation(compiled, {
    revision: 2, commandId: "cmd-2", day: 1, command: day1Command, outcomeEventIds: []
  });
  const pEmpty = resolveV2TransitionPresentation(compiled, {
    revision: 3, commandId: "cmd-3", day: 1, command: { type: "action", id: "coPlan", patientId: "A" }, outcomeEventIds: []
  });
  assert.deepEqual(pEmpty.beats, []);
  const queuedView = getV2StoryView(compiled, initial, [], 3, {
    revision: 3, commandId: "cmd-3", day: 1, command: { type: "action", id: "coPlan", patientId: "A" }, outcomeEventIds: []
  }, [p1, p2]);
  assert.deepEqual(queuedView.presentation.beats, []);
  assert.deepEqual(queuedView.presentations.map(item => item.id), ["rev-1:cmd-1", "rev-2:cmd-2"]);
});

test("V2 引擎延遲後果事件 ID（序章錄影帶曝光、第 2 天兩種夜間結果）可由劇情資料對應演出", () => {
  const compiled = compileV2Story(batch());
  assert.equal(isKnownV2OutcomeEventId("prologue_tapeExposed"), true);
  assert.equal(isKnownV2OutcomeEventId("night_day2_askedForHelp"), true);
  assert.equal(isKnownV2OutcomeEventId("night_day2_nurseIntervened"), true);
  assert.equal(isKnownV2OutcomeEventId("invented_event"), false);

  const game0 = createV2Game(V2_ACCEPTANCE_CANDIDATES);
  const game1 = applyV2Command(game0, {
    commandId: "p1", type: "earlyEvent", request: { id: "prologue", choice: "keepTape" }
  });
  const exposeCmd = { commandId: "p2", type: "exposePrologueTape" } as const;
  const game2 = applyV2Command(game1, exposeCmd);
  const emitted = getV2TransitionEventIds(game1, game2, exposeCmd);
  assert.deepEqual(emitted, ["prologue_tapeExposed"]);

  const view = getV2StoryView(compiled, game2, [], 2, {
    revision: 2,
    commandId: "p2",
    day: 1,
    command: { type: "earlyEvent", id: "day1", choice: "acceptRules" },
    outcomeEventIds: emitted
  });
  assert.ok(view.presentation.beats.some(beat => beat.kind === "outcome" && beat.sourceId === "prologue_tapeExposed"));
  assert.ok(view.presentation.beats.some(beat => beat.scenes.some(scene => scene.id === "prologueTapeExposedScene")));
});

test("V2 危機與結局測試資料可編譯並於危機階段及結局鎖定（availableCommands 為空）呈現", () => {
  const compiled = compileV2Story(crisisEndingFixture());
  const base = createInitialV2GameState();
  const crisisView = getV2StoryView(compiled, {
    ...base,
    day: 15,
    crisisStage: "rescue",
    crisis: {
      policy: V2_ACCEPTANCE_CANDIDATES.crisis,
      nightTiming: "afterCrisis",
      rescues: { A: "openWithConsent" },
      routes: { support: false, vessel: false, evacuate: false, publish: false }
    }
  }, [
    { type: "rescue", patientId: "B", choice: "releaseIndependently" },
    { type: "rescue", patientId: "C", choice: "returnPhoto" }
  ], 10);

  assert.equal(crisisView.crisis?.stage, "rescue");
  assert.equal(crisisView.crisis?.stagePresentation?.stage, "rescue");
  assert.equal(crisisView.crisis?.patients.A.rescued, true);
  assert.equal(crisisView.crisis?.patients.A.presentation?.scenes[0].id, "crisisRescueAOpen");
  assert.equal(crisisView.crisis?.patients.B.rescued, false);
  assert.deepEqual(crisisView.events.map(event => event.id), ["crisisRescueB", "crisisRescueC"]);

  const endingView = getV2StoryView(compiled, {
    ...base,
    day: 21,
    finalReport: {
      ending: "fallback_ordinary",
      achievementId: null,
      epilogues: { A: ["autonomous_recovery"], B: ["dependent_care"], C: ["long_term_care"] },
      personality: null,
      skill: null,
      confinedToGreenhouse: true,
      crisisUncontrolled: false,
      finalStats: { ap: 0, patients: base.patients, M: 0, W: 0, irreversibleInjuries: { A: false, B: false, C: true } },
      decisions: {
        earlyChoices: {}, middleChoices: {}, lateChoices: {}, rescues: {}, motherPlan: "vessel",
        routes: { support: false, vessel: true, evacuate: false, publish: false, stay: false },
        evidence: base.evidence, cores: base.cores, nurseAssistance: false,
        finalDay: { evidenceOrganized: false, farewells: [] }
      }
    }
  }, [], 99);

  assert.deepEqual(endingView.events, []);
  assert.equal(endingView.ending?.id, "fallback_ordinary");
  assert.equal(endingView.ending?.confinedToGreenhouse, true);
  assert.equal(endingView.ending?.presentation?.scenes[0].id, "endingFallbackScene");
  assert.equal(endingView.ending?.epilogues.A[0].presentation?.scenes[0].id, "epilogueAutonomous");
  assert.equal(endingView.ending?.epilogues.B[0].presentation?.scenes[0].id, "epilogueDependent");
  assert.equal(endingView.ending?.epilogues.C[0].presentation?.scenes[0].id, "epilogueLongTerm");

  // 專用演出（crisis / endings / epilogues）與 outcomes 統一解析至 presentation.beats，不漏播亦不重複。
  const resolvedCrisis = resolveV2TransitionPresentation(compiled, {
    revision: 15,
    commandId: "c15",
    day: 15,
    command: { type: "resolveMotherPlant", plan: "shutdown" },
    outcomeEventIds: ["crisis_motherPlant_shutdown", "crisis_injury_A", "crisis_complete"]
  });
  assert.deepEqual(
    resolvedCrisis.beats.map(beat => ({ sourceId: beat.sourceId, scenes: beat.scenes.map(s => s.id) })),
    [
      { sourceId: "crisis_motherPlant_shutdown", scenes: ["crisisMotherShutdown"] },
      { sourceId: "crisis_injury_A", scenes: ["crisisInjuryA"] },
      { sourceId: "crisis_complete", scenes: ["crisisStageComplete"] }
    ]
  );

  // 若無專用區塊，outcomes 中的結果仍可作為後備解析。
  const fallbackOnly = crisisEndingFixture();
  fallbackOnly.crisis.stages = fallbackOnly.crisis.stages.filter((item: { stage: string }) => item.stage !== "complete");
  fallbackOnly.outcomes.push({
    id: "crisis_complete",
    title: "滿月危機結算（outcomes 後備）",
    summary: "由 outcomes 提供的後備段落。",
    sourcePages: [20],
    dialogueStatus: "pending",
    scenes: ["crisisStageComplete"]
  });
  const compiledFallback = compileV2Story(fallbackOnly);
  const resolvedFallback = resolveV2TransitionPresentation(compiledFallback, {
    revision: 16,
    commandId: "c16",
    day: 15,
    command: { type: "resolveMotherPlant", plan: "shutdown" },
    outcomeEventIds: ["crisis_complete"]
  });
  assert.equal(resolvedFallback.beats.length, 1);
  assert.equal(resolvedFallback.beats[0].title, "滿月危機結算（outcomes 後備）");
});

test("V2 劇情驗證拒絕專用危機／結局／後日談與 outcomes 或危機 afterScenes 重複綁定", () => {
  const duplicateCases: [string, (input: ReturnType<typeof crisisEndingFixture>) => void, RegExp][] = [
    ["crisis.stages.inactive + outcomes.crisis_alarm", input => {
      input.outcomes.push({ id: "crisis_alarm", title: "重複", summary: "重複", sourcePages: [16], dialogueStatus: "pending", scenes: ["crisisAlarm"] });
    }, /outcomes\.crisis_alarm: 與專用演出區塊重複綁定/],
    ["crisis.stages.complete + outcomes.crisis_complete", input => {
      input.outcomes.push({ id: "crisis_complete", title: "重複", summary: "重複", sourcePages: [20], dialogueStatus: "pending", scenes: ["crisisStageComplete"] });
    }, /outcomes\.crisis_complete: 與專用演出區塊重複綁定/],
    ["crisis.stages.rescue + outcomes.crisis_begin", input => {
      input.outcomes.push({ id: "crisis_begin", title: "重複", summary: "重複", sourcePages: [20], dialogueStatus: "pending", scenes: ["crisisStageRescue"] });
    }, /outcomes\.crisis_begin: 與專用演出區塊重複綁定/],
    ["crisis.rescues + outcomes.crisis_rescue_A_openWithConsent", input => {
      input.outcomes.push({ id: "crisis_rescue_A_openWithConsent", title: "重複", summary: "重複", sourcePages: [20], dialogueStatus: "pending", scenes: ["crisisRescueAOpen"] });
    }, /outcomes\.crisis_rescue_A_openWithConsent: 與專用演出區塊重複綁定/],
    ["crisis.motherPlants + outcomes.crisis_motherPlant_evacuate", input => {
      input.outcomes.push({ id: "crisis_motherPlant_evacuate", title: "重複", summary: "重複", sourcePages: [20], dialogueStatus: "pending", scenes: ["crisisMotherEvacuate"] });
    }, /outcomes\.crisis_motherPlant_evacuate: 與專用演出區塊重複綁定/],
    ["endings + outcomes.ending_06_dawn_gate", input => {
      input.outcomes.push({ id: "ending_06_dawn_gate", title: "重複", summary: "重複", sourcePages: [24], dialogueStatus: "pending", scenes: ["ending06Scene"] });
    }, /outcomes\.ending_06_dawn_gate: 與專用演出區塊重複綁定/],
    ["epilogues + outcomes.epilogue_A_autonomous_recovery", input => {
      input.outcomes.push({ id: "epilogue_A_autonomous_recovery", title: "重複", summary: "重複", sourcePages: [25], dialogueStatus: "pending", scenes: ["epilogueAutonomous"] });
    }, /outcomes\.epilogue_A_autonomous_recovery: 與專用演出區塊重複綁定/],
    ["beginCrisis afterScenes + crisis.stages.rescue", input => {
      input.events.find((e: { id: string }) => e.id === "crisisBegin").options[0].afterScenes = ["crisisStageRescue"];
    }, /events\.crisisBegin\.options\.begin\.afterScenes: 與結果演出重複綁定/],
    ["rescue afterScenes + crisis.rescues", input => {
      input.events.find((e: { id: string }) => e.id === "crisisRescueA").options[0].afterScenes = ["crisisRescueAOpen"];
    }, /events\.crisisRescueA\.options\.openWithConsent\.afterScenes: 與結果演出重複綁定/],
    ["resolveMotherPlant afterScenes + crisis.motherPlants", input => {
      input.events.find((e: { id: string }) => e.id === "crisisMotherPlant").options[0].afterScenes = ["crisisMotherSupport"];
    }, /events\.crisisMotherPlant\.options\.support\.afterScenes: 與結果演出重複綁定/],
    ["personalitySkill afterScenes + outcomes.crisis_skill_*", input => {
      input.events.push({
        id: "crisisPersonalitySkill",
        day: 15,
        after: ["crisisBegin"],
        title: "人格技能",
        summary: "發動技能",
        sourcePages: [8, 20],
        dialogueStatus: "pending",
        scenes: ["crisisStageRescue"],
        options: [{
          id: "useISFJ",
          label: "安全庇護",
          command: { type: "personalitySkill", target: "A" },
          afterScenes: ["crisisSkillISFJ"]
        }]
      });
    }, /events\.crisisPersonalitySkill\.options\.useISFJ\.afterScenes: 與結果演出重複綁定（outcomes\.crisis_skill_ISFJ）/]
  ];

  for (const [name, mutate, expected] of duplicateCases) {
    const input = crisisEndingFixture();
    mutate(input);
    assert.throws(() => compileV2Story(input), expected, name);
  }
});

test("V2 劇情驗證拒絕重複 ID、缺欄位、規則欄位、無效指令、錯誤引用與無效契約欄位", () => {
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
    ["選後場景引用", input => { input.events[0].options[0].afterScenes = ["missing"]; }, /未知引用/],
    ["同日依賴跨日", input => { input.events[2].after = ["prologue"]; }, /依賴事件須在同一天/],
    ["同日依賴自我", input => { input.events[0].after = ["prologue"]; }, /不可依賴自己/],
    ["同日依賴循環", input => { input.events[0].after = ["day1"]; }, /循環依賴/],
    ["未知引擎結果事件", input => { input.outcomes[0].id = "unknown_outcome"; }, /未知的 V2 引擎結果事件 ID/],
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

  const badEnding = crisisEndingFixture();
  badEnding.endings[0].id = "99_invented";
  assert.throws(() => compileV2Story(badEnding), /未知的結局 ID/);

  const badEpilogue = crisisEndingFixture();
  badEpilogue.epilogues[0].epilogueId = "invented_epilogue";
  assert.throws(() => compileV2Story(badEpilogue), /未知的個人後日談 ID/);

  const badRescue = crisisEndingFixture();
  badRescue.crisis.rescues[0].choice = "invented_rescue";
  assert.throws(() => compileV2Story(badRescue), /無此危機救援選項/);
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

test("第 14→15 天換日自動發出 crisis_alarm 並解析 crisis.stages.inactive（不漏播）", () => {
  const compiled = compileV2Story(crisisEndingFixture());
  assert.equal(isKnownV2OutcomeEventId("crisis_alarm"), true);

  let state = createV2Game(V2_ACCEPTANCE_CANDIDATES);
  const dailyCare = ["A", "B", "C", "A", "B"] as const;
  while (state.day < 14) {
    for (let ap = 0; ap < 5; ap++) {
      state = applyV2Command(state, { commandId: `d${state.day}-a${ap}`, type: "action", request: { id: "coPlan", patientId: dailyCare[ap] } });
    }
    state = applyV2Command(state, { commandId: `d${state.day}-adv`, type: "advanceDay" });
  }
  for (let ap = 0; ap < 5; ap++) {
    state = applyV2Command(state, { commandId: `d14-a${ap}`, type: "action", request: { id: "coPlan", patientId: dailyCare[ap] } });
  }
  const adv15 = { commandId: "d14-adv", type: "advanceDay" } as const;
  const day15 = applyV2Command(state, adv15);
  assert.equal(day15.day, 15);
  const emitted = getV2TransitionEventIds(state, day15, adv15);
  assert.deepEqual(emitted, ["night_day14", "crisis_alarm"]);

  const pres = resolveV2TransitionPresentation(compiled, {
    revision: 80,
    commandId: "d14-adv",
    day: 14,
    command: { type: "advanceDay" },
    outcomeEventIds: emitted
  });
  assert.deepEqual(
    pres.beats.map(beat => ({ kind: beat.kind, sourceId: beat.sourceId, scenes: beat.scenes.map(s => s.id) })),
    [{ kind: "outcome", sourceId: "crisis_alarm", scenes: ["crisisAlarm"] }]
  );
});

test("累積式正式劇情檔 v2-story.json 涵蓋序章至第 21 天台詞、選項、夜間、危機、結局與後日談", () => {
  const officialFile = new URL("../../stories/v2-story.json", import.meta.url);
  const compiled = compileV2Story(JSON.parse(readFileSync(officialFile, "utf8")));
  const allEvents = [...compiled.eventsByDay.values()].flat();
  assert.deepEqual(
    allEvents.map(event => `${event.day}:${event.id}`),
    [
      "1:prologue",
      "1:day1",
      "2:day2",
      "3:day3",
      "4:day4",
      "5:day5",
      "6:day6",
      "7:archiveEscort",
      "7:day7",
      "7:backupE1",
      "8:day8",
      "8:makeupCoreDay8",
      "9:day9",
      "9:makeupCoreDay9",
      "9:makeupCoreK2Day9",
      "10:trustFollowupDay10",
      "10:day10",
      "10:makeupCoreDay10",
      "10:makeupCoreK3Day10",
      "11:trustFollowupDay11",
      "11:day11",
      "11:makeupCoreDay11",
      "12:trustFollowupDay12",
      "12:day12",
      "12:makeupCoreDay12",
      "13:trustFollowupDay13",
      "13:day13",
      "13:backupE3",
      "13:makeupCoreDay13",
      "14:trustFollowupDay14",
      "14:day14",
      "15:crisisBegin",
      "15:crisisRescueA",
      "15:crisisRescueB",
      "15:crisisRescueC",
      "15:crisisPersonalitySkill",
      "15:crisisProceedMotherPlant",
      "15:crisisMotherPlant",
      "16:day16",
      "17:day17",
      "18:day18",
      "18:makeupL",
      "19:day19",
      "20:day20",
      "21:day21",
      "21:day21SubmitReport"
    ]
  );
  assert.equal(compiled.outcomes.size, 36);
  assert.equal(compiled.crisis.stages.size, 4);
  assert.equal(compiled.crisis.rescues.size, 9);
  assert.equal(compiled.crisis.motherPlants.size, 4);
  assert.equal(compiled.endings.size, 7);
  assert.equal(compiled.epilogues.size, 15);
  assert.deepEqual(
    [...compiled.outcomes.keys()].slice(0, 17),
    [
      "night_day1",
      "night_day2_askedForHelp",
      "night_day2_nurseIntervened",
      "prologue_tapeExposed",
      "night_day4_promise_kept",
      "night_day4_promise_missed",
      "day5_sisterDisclosed",
      "day5_needsTrustFollowup",
      "night_resonance",
      "night_alarm_A",
      "night_alarm_B",
      "night_alarm_C",
      "day11_childhoodFlashback",
      "day12_testimonyAccepted",
      "day12_testimonyRefused",
      "day13_originExplained",
      "day10_trustFollowup"
    ]
  );

  // 核對第 3～21 天企劃原文引文與選項
  assert.equal(compiled.eventsByDay.get(3)?.[0].scenes[0].lines[0].text, "你走了以後，還會回來嗎？");
  assert.equal(compiled.eventsByDay.get(4)?.[0].scenes[0].lines[0].text, "數字下降，不代表他們真的好起來。");
  assert.equal(compiled.eventsByDay.get(5)?.[0].scenes[0].lines[0].text, "誰准你們翻我的東西？");
  assert.equal(compiled.eventsByDay.get(6)?.[0].scenes[0].lines[0].text, "我會變乖，請不要走");
  assert.equal(compiled.eventsByDay.get(7)?.find(event => event.id === "day7")?.scenes[0].lines[0].text, "你沒有閱讀權限。");
  assert.deepEqual(compiled.eventsByDay.get(7)?.map(e => e.id), ["archiveEscort", "day7", "backupE1"]);

  assert.equal(compiled.eventsByDay.get(8)?.[0].scenes[0].lines[0].text, "我不想再把自己交給任何人。");
  assert.deepEqual(
    compiled.eventsByDay.get(9)?.find(e => e.id === "day9")?.options.map(o => o.id),
    ["stayAllDay", "alone", "askNurse"]
  );
  assert.equal(compiled.eventsByDay.get(10)?.find(e => e.id === "day10")?.scenes[0].lines[0].text, "我活著，她卻不在。");
  assert.equal(compiled.eventsByDay.get(11)?.find(e => e.id === "day11")?.scenes[0].lines[0].text, "你終於回來了");
  assert.deepEqual(
    compiled.eventsByDay.get(11)?.find(e => e.id === "day11")?.options.map(o => o.id),
    ["settlePatientA", "settlePatientB", "settlePatientC", "tracePower", "touchFlower"]
  );
  assert.equal(compiled.eventsByDay.get(12)?.find(e => e.id === "day12")?.scenes[0].lines[0].text, "我曾經也是病患。痛苦沒有消失，只是被集中起來。");
  assert.equal(compiled.eventsByDay.get(13)?.find(e => e.id === "day13")?.scenes[0].lines[0].text, "我等你回來，已經等了很多年。");
  assert.deepEqual(compiled.eventsByDay.get(13)?.map(e => e.id), ["trustFollowupDay13", "day13", "backupE3", "makeupCoreDay13"]);
  assert.deepEqual(
    compiled.eventsByDay.get(14)?.find(e => e.id === "day14")?.options.map(o => o.id),
    ["makeupK1", "makeupK2", "makeupK3", "prepareIsolation", "bookBackup"]
  );
  assert.equal(compiled.eventsByDay.get(15)?.find(e => e.id === "crisisBegin")?.scenes[0].lines[0].text, "我不值得被救");
  assert.deepEqual(
    compiled.eventsByDay.get(20)?.find(e => e.id === "day20")?.scenes[0].lines.map(l => l.text),
    ["謝謝你讓我決定。", "離別不代表我不值得被愛。", "活下去不是背叛過去。"]
  );
  assert.equal(compiled.eventsByDay.get(21)?.find(e => e.id === "day21")?.scenes[0].lines[0].text, "你找到自己想成為的植心師了嗎？");
  assert.equal(compiled.endings.get("01_symbiotic_flower")?.scenes[0].lines[0].text, "這一次，是我自己選擇相信你。");
  assert.equal(compiled.endings.get("06_dawn_gate")?.scenes[0].lines[1].text, "去任何我們自己想去的地方。");

  // 驗證第 10～14 天補信任事件、第 11 天童年閃回與第 13 天身世資訊僅由 outcomes 解析單一段落，不重複播放
  const day10Followup = resolveV2TransitionPresentation(compiled, {
    revision: 10,
    commandId: "c10",
    day: 10,
    command: { type: "midEvent", id: "trustFollowup" },
    outcomeEventIds: ["day10_trustFollowup"]
  });
  assert.deepEqual(
    day10Followup.beats.map(beat => ({ kind: beat.kind, sourceId: beat.sourceId, scenes: beat.scenes.map(s => s.id) })),
    [{ kind: "outcome", sourceId: "day10_trustFollowup", scenes: ["day10TrustFollowupScene"] }]
  );

  const day11Touch = resolveV2TransitionPresentation(compiled, {
    revision: 11,
    commandId: "c11",
    day: 11,
    command: { type: "midEvent", id: "day11", choice: "touchFlower" },
    outcomeEventIds: ["day11_childhoodFlashback"]
  });
  assert.deepEqual(
    day11Touch.beats.map(beat => ({ kind: beat.kind, sourceId: beat.sourceId, scenes: beat.scenes.map(s => s.id) })),
    [{ kind: "outcome", sourceId: "day11_childhoodFlashback", scenes: ["day11ChildhoodFlashbackScene"] }]
  );

  const day13Explain = resolveV2TransitionPresentation(compiled, {
    revision: 13,
    commandId: "c13",
    day: 13,
    command: { type: "midEvent", id: "day13", choice: "askExplanation" },
    outcomeEventIds: ["day13_originExplained"]
  });
  assert.deepEqual(
    day13Explain.beats.map(beat => ({ kind: beat.kind, sourceId: beat.sourceId, scenes: beat.scenes.map(s => s.id) })),
    [{ kind: "outcome", sourceId: "day13_originExplained", scenes: ["day13OriginExplainedScene"] }]
  );
});
