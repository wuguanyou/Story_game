import assert from "node:assert/strict";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import test from "node:test";
import { fileURLToPath } from "node:url";
import express from "express";
import {
  V2_ACCEPTANCE_LEGACY_CANDIDATES,
  V2_ACCEPTANCE_MID_CANDIDATE,
  V2_CANDIDATE_PROFILES
} from "./V2CandidateProfiles.js";
import { playV2Route } from "./V2Playthrough.js";
import {
  dawnGateRoute,
  entangledRoute,
  ordinaryFallbackRoute,
  sterileGreenhouseRoute,
  symbioticFlowerRoute,
  whiteGardenRoute,
  witheredAllRoute
} from "./V2PlaythroughRoutes.js";
import { v2GameRoutes, type V2ClientCommand, type V2RouteOptions } from "./V2Routes.js";
import { compileV2Story, loadV2Story } from "./V2Story.js";

const PROVISIONAL_PERSONALITY: V2RouteOptions["personality"] = command => {
  if (command.type !== "earlyEvent") return undefined;
  const key = `${command.id}/${command.choice}`;
  if (key === "day1/acceptRules") return { choiceId: "accept-rules", weight: "ordinary", scores: { I: 1, S: 1, F: 1, J: 1 } };
  if (key === "day2/coPlan") return { choiceId: "day2-co-plan", weight: "major", scores: { F: 2, J: 2 } };
  if (key === "day3/promise") return { choiceId: "day3-promise", weight: "ordinary", scores: { I: 1, S: 1 } };
  return undefined;
};

type View = {
  id: string;
  revision: number;
  profile: string;
  careMode: string;
  replayed?: boolean;
  state: Record<string, any>;
  availableCommands: V2ClientCommand[];
  story?: {
    events: Array<{ id: string; scenes: Array<{ lines: Array<{ text: string }> }>; options: Array<{ id: string; command: V2ClientCommand }> }>;
    presentation: { id: string; outcomeEventIds: string[]; beats: Array<{ kind: string; sourceId: string; scenes: Array<{ id: string }> }> };
    presentations: Array<{ id: string; beats: Array<{ kind: string; sourceId: string; scenes: Array<{ id: string }> }> }>;
  };
};

class Api {
  constructor(readonly base: string) {}
  async create() {
    const res = await fetch(this.base, { method: "POST" });
    return { status: res.status, body: (await res.json()) as View };
  }
  async get(id: string) {
    const res = await fetch(`${this.base}/${id}`);
    return { status: res.status, body: (await res.json()) as View };
  }
  async send(id: string, body: unknown) {
    const res = await fetch(`${this.base}/${id}/commands`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
    return { status: res.status, body: (await res.json()) as any };
  }
}

async function withApi(options: V2RouteOptions, run: (api: Api) => Promise<void>) {
  const app = express();
  app.use(express.json());
  app.use("/api/v2/games", v2GameRoutes(options));
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v2/games`;
  try {
    await run(new Api(base));
  } finally {
    server.close();
  }
}

class Player {
  private count = 0;
  constructor(readonly api: Api, public view: View) {}

  storyEvents() {
    return this.view.story!.events;
  }

  async command(command: V2ClientCommand): Promise<{ commandId: string; revisionBefore: number; view: View }> {
    assert.ok(
      this.view.availableCommands.some(candidate => JSON.stringify(candidate) === JSON.stringify(command)),
      `Day ${this.view.state.day}, revision ${this.view.revision} 缺少可用指令 ${JSON.stringify(command)}`
    );
    const commandId = `cmd-${++this.count}`;
    const revisionBefore = this.view.revision;
    const res = await this.api.send(this.view.id, { revision: revisionBefore, commandId, command });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    this.view = res.body;
    return { commandId, revisionBefore, view: this.view };
  }

  async spendRemainingAp(patientId: "A" | "B" | "C" = "B") {
    while (this.view.state.ap > 0) {
      await this.command({ type: "action", id: "coPlan", patientId });
    }
  }
}

test("acceptanceLegacy 保留補做窗口及第 10 天入口差異，並允許其他路線補做 K2", async () => {
  assert.equal(V2_CANDIDATE_PROFILES.acceptanceLegacy, V2_ACCEPTANCE_LEGACY_CANDIDATES);
  assert.equal(V2_ACCEPTANCE_LEGACY_CANDIDATES.mid.day10TrustFollowup, "disabled");
  assert.equal(V2_ACCEPTANCE_LEGACY_CANDIDATES.mid.k2MakeupRequiresPractice, false);
  assert.equal(V2_ACCEPTANCE_LEGACY_CANDIDATES.mid.coreMakeupWindow, "days8To14");
  assert.equal(V2_ACCEPTANCE_LEGACY_CANDIDATES.mid.trustGateScope, "coreChoice");
  assert.equal(V2_ACCEPTANCE_LEGACY_CANDIDATES.mid.day9AllDayCost, 3);

  const story = loadV2Story(fileURLToPath(new URL("../../stories/v2-mid-candidate.fixture.json", import.meta.url)));
  await withApi({ profile: "acceptanceLegacy", candidates: V2_ACCEPTANCE_LEGACY_CANDIDATES, story }, async api => {
    const player = new Player(api, (await api.create()).body);
    for (let day = 1; day < 5; day++) {
      await player.spendRemainingAp("A");
      await player.command({ type: "advanceDay" });
    }
    await player.command({ type: "earlyEvent", id: "day5", choice: "askPhoto" });
    assert.equal(player.view.state.earlyEvents.needsTrustFollowup, true);
    await player.spendRemainingAp("C");
    await player.command({ type: "advanceDay" }); // Day 6
    await player.command({ type: "earlyEvent", id: "day6", choice: "readTogether" }); // 未練習
    for (let day = 6; day < 8; day++) {
      await player.spendRemainingAp("B");
      await player.command({ type: "advanceDay" });
    }
    // acceptance 維持原 days8To14 窗口。
    assert.ok(player.view.availableCommands.some(c => c.type === "midEvent" && c.id === "makeupCore" && c.core === "K1"));
    await player.spendRemainingAp("C");
    await player.command({ type: "advanceDay" }); // Day 9
    assert.equal(player.view.state.earlyEvents.practicedIndependence, false);
    await player.command({ type: "midEvent", id: "day9", choice: "askNurse" });
    await player.command({ type: "midEvent", id: "makeupCore", core: "K2" });
    assert.equal(player.view.state.cores.K2, true);
    await player.spendRemainingAp("C");
    await player.command({ type: "advanceDay" }); // Day 10
    // acceptance 在 Day 10 仍不提供 trustFollowup。
    assert.equal(player.view.availableCommands.some(c => c.type === "midEvent" && c.id === "trustFollowup"), false);
  });
});

test("第 8～14 天候選修正 HTTP 驗證：補信任、不提前顯示關鍵台詞、afterMainDay、K2 補做與冪等重送", async () => {
  const story = loadV2Story(fileURLToPath(new URL("../../stories/v2-mid-candidate.fixture.json", import.meta.url)));
  assert.equal(V2_ACCEPTANCE_MID_CANDIDATE.mid.day9AllDayCost, 3);

  await withApi({
    profile: "acceptanceMidCandidate",
    candidates: V2_ACCEPTANCE_MID_CANDIDATE,
    story
  }, async api => {
    const player = new Player(api, (await api.create()).body);
    assert.equal(player.view.profile, "acceptanceMidCandidate");

    // Day 1–4：控制 A.T<50、B.T>=50、C.T<25
    for (let i = 0; i < 5; i++) await player.command({ type: "action", id: "rationalAnalysis", patientId: "C" });
    await player.command({ type: "advanceDay" }); // Day 2: A.T=7, B.T=27, C.T=0

    for (let i = 0; i < 3; i++) await player.command({ type: "action", id: "listenMemory", patientId: "B" });
    for (let i = 0; i < 2; i++) await player.command({ type: "action", id: "rationalAnalysis", patientId: "C" });
    await player.command({ type: "advanceDay" }); // Day 3: A.T=4, B.T=63, C.T=0

    for (let i = 0; i < 2; i++) await player.command({ type: "action", id: "listenMemory", patientId: "A" });
    for (let i = 0; i < 3; i++) await player.command({ type: "action", id: "rationalAnalysis", patientId: "C" });
    await player.command({ type: "advanceDay" }); // Day 4: A.T=28, B.T=60, C.T=0

    await player.command({ type: "action", id: "coPlan", patientId: "B" });
    await player.command({ type: "action", id: "listenMemory", patientId: "A" });
    for (let i = 0; i < 3; i++) await player.command({ type: "action", id: "rationalAnalysis", patientId: "C" });
    await player.command({ type: "advanceDay" }); // Day 5: A.T=40, B.T=67, C.T=0

    await player.command({ type: "earlyEvent", id: "day5", choice: "askPhoto" });
    assert.equal(player.view.state.earlyEvents.needsTrustFollowup, true);
    await player.spendRemainingAp("B");
    await player.command({ type: "advanceDay" }); // Day 6: A.T=37, C.T=10

    await player.command({ type: "earlyEvent", id: "day6", choice: "readTogether" }); // 未選獨立練習
    assert.equal(player.view.state.earlyEvents.practicedIndependence, false);
    await player.spendRemainingAp("B");
    await player.command({ type: "advanceDay" }); // Day 7: A.T=34, C.T=7

    await player.command({ type: "action", id: "listenMemory", patientId: "A" }); // A.T=46
    for (let i = 0; i < 2; i++) await player.command({ type: "action", id: "listenMemory", patientId: "C" }); // C.T=31
    await player.spendRemainingAp("B");
    await player.command({ type: "advanceDay" }); // Day 8: A.T=46, B.T>=50, C.T=31

    // Day 8: A.T < 50 不提前顯示日記台詞；afterMainDay 不提供任何 makeupCore
    assert.equal(player.view.state.day, 8);
    assert.deepEqual(player.storyEvents(), []);
    assert.equal(player.view.availableCommands.some(c => c.type === "midEvent" && c.id === "makeupCore"), false);

    await player.command({ type: "action", id: "listenMemory", patientId: "A" }); // A.T=58
    assert.deepEqual(player.storyEvents().map(e => e.id), ["day8"]);
    assert.equal(player.storyEvents()[0].scenes[0].lines[0].text, "我不想再把自己交給任何人。");
    await player.command({ type: "midEvent", id: "day8", choice: "keepSecret" });
    assert.equal(player.view.state.cores.K1, false);
    assert.equal(player.view.availableCommands.some(c => c.type === "midEvent" && c.id === "makeupCore"), false);
    await player.command({ type: "action", id: "listenMemory", patientId: "C" }); // C.T=43 (<50)
    await player.spendRemainingAp("B");
    await player.command({ type: "advanceDay" }); // Day 9: C.T=40 (<50)

    // Day 9: K1 可補做，K2/K3 依 afterMainDay 尚不可補做；未練習者 Day 9 直接選 alone 仍不給 K2
    assert.equal(player.view.state.day, 9);
    const day9Makeups = player.view.availableCommands.filter(c => c.type === "midEvent" && c.id === "makeupCore");
    assert.deepEqual(day9Makeups.map(c => c.core), ["K1"]);

    await player.command({ type: "midEvent", id: "day9", choice: "alone" });
    assert.equal(player.view.state.cores.K2, false);
    await player.command({ type: "midEvent", id: "makeupCore", core: "K1" });
    assert.equal(player.view.state.cores.K1, true);
    assert.equal(player.view.availableCommands.some(c => c.type === "midEvent" && c.id === "makeupCore" && c.core === "K1"), false);
    const repeatK1 = await api.send(player.view.id, {
      revision: player.view.revision,
      commandId: "repeat-k1",
      command: { type: "midEvent", id: "makeupCore", core: "K1" }
    });
    assert.equal(repeatK1.status, 409);
    await player.spendRemainingAp("B");
    await player.command({ type: "advanceDay" }); // Day 10: C.T=37 (<50)

    // Day 10: needsTrustFollowup 為真且 C.T<50，不露出妹妹台詞；K2 可於第 10 天不需練習補做，K3 依 afterMainDay 尚不可
    assert.equal(player.view.state.day, 10);
    assert.deepEqual(
      player.storyEvents().map(e => e.id),
      ["trustFollowupDay10", "makeupCoreDay10"]
    );
    assert.equal(
      player.storyEvents().some(e => e.scenes.some(s => s.lines.some(l => l.text.includes("我活著")))),
      false
    );
    assert.deepEqual(
      player.view.availableCommands.filter(c => c.type === "midEvent" && c.id === "makeupCore").map(c => c.core),
      ["K2"]
    );

    const apBeforeFollowup = player.view.state.ap;
    const patientsBeforeFollowup = structuredClone(player.view.state.patients);
    const visitedBeforeFollowup = [...player.view.state.visitedToday];
    const followupTurn = await player.command({ type: "midEvent", id: "trustFollowup" });
    assert.equal(player.view.state.ap, apBeforeFollowup);
    assert.deepEqual(player.view.state.patients, patientsBeforeFollowup);
    assert.deepEqual(player.view.state.visitedToday, visitedBeforeFollowup);
    assert.equal(player.view.state.earlyEvents.needsTrustFollowup, false);
    assert.equal(player.view.state.midEvents.trustFollowupCompleted, true);
    assert.deepEqual(player.view.story!.presentation.outcomeEventIds, ["day10_trustFollowup"]);
    assert.equal(player.view.story!.presentation.beats.length, 1);

    // 冪等重送不重複播放演出，且同一事件不可用新 commandId 重複執行
    const replayFollowup = await api.send(player.view.id, {
      revision: followupTurn.revisionBefore,
      commandId: followupTurn.commandId,
      command: { type: "midEvent", id: "trustFollowup" }
    });
    assert.equal(replayFollowup.status, 200);
    assert.equal(replayFollowup.body.replayed, true);
    assert.deepEqual(replayFollowup.body.story, player.view.story);

    const secondFollowup = await api.send(player.view.id, {
      revision: player.view.revision,
      commandId: "second-followup",
      command: { type: "midEvent", id: "trustFollowup" }
    });
    assert.equal(secondFollowup.status, 409);

    // 清除後只要 C.T 仍 <50，仍不提前顯示妹妹關鍵台詞
    assert.equal(player.storyEvents().some(e => e.id === "day10"), false);

    // 將 C.T 提升至 >=50，才解鎖第 10 天妹妹台詞與 K3，並完成無練習 K2 補做
    await player.command({ type: "action", id: "listenMemory", patientId: "C" });
    await player.command({ type: "action", id: "listenMemory", patientId: "C" }); // C.T=61
    const day10Event = player.storyEvents().find(e => e.id === "day10");
    assert.ok(day10Event);
    assert.equal(day10Event.scenes[0].lines[0].text, "我活著，她卻不在。");

    await player.command({ type: "midEvent", id: "day10", choice: "writeLetter" });
    assert.equal(player.view.state.cores.K3, true);
    await player.command({ type: "midEvent", id: "makeupCore", core: "K2" });
    assert.equal(player.view.state.cores.K2, true);
    assert.equal(player.view.availableCommands.some(c => c.type === "midEvent" && c.id === "makeupCore" && c.core === "K2"), false);
  });

  // 驗證第 9 天陪整天仍維持總成本 3 AP，且同日依 afterMainDay 不允許直接疊加補做 K2
  await withApi({
    profile: "acceptanceMidCandidate",
    candidates: V2_ACCEPTANCE_MID_CANDIDATE,
    story
  }, async api => {
    const player = new Player(api, (await api.create()).body);
    for (let day = 1; day < 9; day++) {
      await player.spendRemainingAp("B");
      await player.command({ type: "advanceDay" });
    }
    const dBefore = player.view.state.patients.B.D;
    await player.command({ type: "midEvent", id: "day9", choice: "stayAllDay" });
    assert.equal(player.view.state.ap, 2); // 5 - 3 = 2 AP
    assert.equal(player.view.state.patients.B.D, dBefore + 25);
    assert.equal(player.view.availableCommands.some(c => c.type === "midEvent" && c.id === "makeupCore" && c.core === "K2"), false);
  });
});

test("第 8～14 天候選修正 HTTP 驗證：錯過第 10 天後第 11～14 天補信任解除 K3 封鎖、第 14 天截止與第 15 天拒絕", async () => {
  const story = loadV2Story(fileURLToPath(new URL("../../stories/v2-mid-candidate.fixture.json", import.meta.url)));

  // 路線 A：第 10 天未執行補信任，第 11 天確認 K3 補做同受阻，直到第 14 天截止日執行補信任並取得 K3
  await withApi({
    profile: "acceptanceMidCandidate",
    candidates: V2_ACCEPTANCE_MID_CANDIDATE,
    story
  }, async api => {
    const player = new Player(api, (await api.create()).body);
    for (let day = 1; day < 5; day++) {
      await player.spendRemainingAp("A");
      await player.command({ type: "advanceDay" });
    }
    await player.command({ type: "earlyEvent", id: "day5", choice: "askPhoto" });
    assert.equal(player.view.state.earlyEvents.needsTrustFollowup, true);
    await player.spendRemainingAp("C");
    await player.command({ type: "advanceDay" }); // Day 6

    for (let day = 6; day < 11; day++) {
      await player.spendRemainingAp("C"); // 在第 10 天故意不執行 trustFollowup，同時把 C.T 拉過 50
      await player.command({ type: "advanceDay" });
    }

    // 第 11 天：C.T >= 50 且過了第 10 天，但因 needsTrustFollowup 未清除，K3 補做與主事件採一致判定同遭封鎖
    assert.equal(player.view.state.day, 11);
    assert.ok(player.view.state.patients.C.T >= 50);
    assert.equal(player.view.availableCommands.some(c => c.type === "midEvent" && c.id === "makeupCore" && c.core === "K3"), false);
    assert.equal(player.view.availableCommands.some(c => c.type === "midEvent" && c.id === "trustFollowup"), true);
    const blockedK3 = await api.send(player.view.id, {
      revision: player.view.revision,
      commandId: "blocked-k3-day11",
      command: { type: "midEvent", id: "makeupCore", core: "K3" }
    });
    assert.equal(blockedK3.status, 409);

    for (let day = 11; day < 14; day++) {
      await player.spendRemainingAp("C");
      await player.command({ type: "advanceDay" });
    }

    // 第 14 天（含當天）：執行一次補信任事件即清除旗標並露出 makeupCore K3
    assert.equal(player.view.state.day, 14);
    assert.equal(player.view.availableCommands.some(c => c.type === "midEvent" && c.id === "trustFollowup"), true);
    await player.command({ type: "midEvent", id: "trustFollowup" });
    assert.equal(player.view.state.earlyEvents.needsTrustFollowup, false);
    assert.equal(player.view.availableCommands.some(c => c.type === "midEvent" && c.id === "makeupCore" && c.core === "K3"), true);
    await player.command({ type: "midEvent", id: "makeupCore", core: "K3" });
    assert.equal(player.view.state.cores.K3, true);
  });

  // 路線 B：超過第 14 天進到第 15 天後，補信任事件與補做核心皆不得執行
  await withApi({
    profile: "acceptanceMidCandidate",
    candidates: V2_ACCEPTANCE_MID_CANDIDATE,
    story
  }, async api => {
    const player = new Player(api, (await api.create()).body);
    for (let day = 1; day < 5; day++) {
      await player.spendRemainingAp("A");
      await player.command({ type: "advanceDay" });
    }
    await player.command({ type: "earlyEvent", id: "day5", choice: "askPhoto" });
    await player.spendRemainingAp("C");
    await player.command({ type: "advanceDay" });
    for (let day = 6; day < 15; day++) {
      await player.spendRemainingAp("C");
      await player.command({ type: "advanceDay" });
    }
    assert.equal(player.view.state.day, 15);
    assert.equal(player.view.availableCommands.some(c => c.type === "midEvent" && c.id === "trustFollowup"), false);
    assert.equal(player.view.availableCommands.some(c => c.type === "midEvent" && c.id === "makeupCore"), false);
    for (const bad of [{ type: "midEvent", id: "trustFollowup" }, { type: "midEvent", id: "makeupCore", core: "K3" }]) {
      const res = await api.send(player.view.id, {
        revision: player.view.revision,
        commandId: `day15-${bad.id}-${"core" in bad ? bad.core : "none"}`,
        command: bad
      });
      assert.equal(res.status, 409);
    }
  });
});

test("劇情驗證：trustFollowup 僅允許綁定第 10～14 天，且候選修正 fixture 可正常編譯", () => {
  const raw = JSON.parse(readFileSync(new URL("../../stories/v2-mid-candidate.fixture.json", import.meta.url), "utf8"));
  const compiled = compileV2Story(raw);
  assert.ok(compiled.outcomes.has("day10_trustFollowup"));

  for (const day of [10, 11, 12, 13, 14]) {
    const valid = structuredClone(raw);
    valid.events = [{
      id: `followupOnly${day}`,
      day,
      title: "補信任測試",
      summary: "驗證合法日期。",
      sourcePages: [11, 13],
      dialogueStatus: "pending",
      scenes: ["trustFollowupPrompt"],
      options: [{ id: "go", label: "補信任", command: { type: "midEvent", id: "trustFollowup" } }]
    }];
    assert.ok(compileV2Story(valid).eventsByDay.has(day));
  }

  for (const invalidDay of [9, 15]) {
    const invalid = structuredClone(raw);
    invalid.events = [{
      id: `followupInvalid${invalidDay}`,
      day: invalidDay,
      title: "補信任無效日期測試",
      summary: "驗證非法日期被拒。",
      sourcePages: [11, 13],
      dialogueStatus: "pending",
      scenes: ["trustFollowupPrompt"],
      options: [{ id: "go", label: "補信任", command: { type: "midEvent", id: "trustFollowup" } }]
    }];
    assert.throws(() => compileV2Story(invalid), /事件日期/);
  }
});

for (const profile of ["acceptance", "acceptanceMidCandidate"] as const) {
  test(`${profile}：七條驗收結局路線於模組與 HTTP API 皆達成預期結局並消耗 100 AP`, async () => {
    const routes = [
      dawnGateRoute,
      whiteGardenRoute,
      witheredAllRoute,
      entangledRoute,
      symbioticFlowerRoute,
      sterileGreenhouseRoute,
      ordinaryFallbackRoute
    ];

    for (const route of routes) {
      const moduleResult = playV2Route(route, V2_CANDIDATE_PROFILES[profile]);
      assert.equal(moduleResult.totalAP, 100, route.name);

      await withApi({
        profile,
        candidates: V2_CANDIDATE_PROFILES[profile],
        personality: PROVISIONAL_PERSONALITY
      }, async api => {
        const player = new Player(api, (await api.create()).body);
        for (let day = 1; day <= 21; day++) {
          if (day === 15) await player.command({ type: "beginCrisis" });
          for (const step of route.days[day] ?? []) {
            if (step.do === "act") await player.command({ type: "action", id: step.id, patientId: step.p });
            else if (step.do === "early") await player.command({ type: "earlyEvent", ...step.req });
            else if (step.do === "mid") await player.command({ type: "midEvent", ...step.req });
            else if (step.do === "post") await player.command({ type: "postCrisisEvent", ...step.req });
            else if (step.do === "final") await player.command({ type: "finalDayAction", ...step.action });
            else if (step.do === "dialogue") await player.command({ type: "freeDialogue", patientId: step.p });
            else if (step.do === "rescue") await player.command({ type: "rescue", ...step.req });
            else if (step.do === "skill") await player.command({ type: "personalitySkill", ...(step.target ? { target: step.target } : {}) });
            else if (step.do === "mother") {
              await player.command({ type: "finishRescues" });
              await player.command({ type: "resolveMotherPlant", plan: step.plan });
            }
          }
          if (day < 21) await player.command({ type: "advanceDay" });
        }
        await player.command({ type: "submitReport" });
        assert.equal(player.view.state.finalReport.ending, moduleResult.report.ending, route.name);
        assert.equal(player.view.state.finalReport.achievementId, moduleResult.report.achievementId, route.name);
        assert.deepEqual(player.view.state.finalReport.epilogues, moduleResult.report.epilogues, route.name);
        assert.deepEqual(player.view.state.finalReport.finalStats, moduleResult.report.finalStats, route.name);
        assert.deepEqual(player.view.state.finalReport.decisions, moduleResult.report.decisions, route.name);
        assert.equal(player.view.state.finalReport.confinedToGreenhouse, moduleResult.report.confinedToGreenhouse, route.name);
        assert.equal(player.view.state.finalReport.crisisUncontrolled, moduleResult.report.crisisUncontrolled, route.name);
        assert.deepEqual(player.view.availableCommands, [], route.name);
      });
    }
  });
}

test("acceptanceMidCandidate × 累積正式劇情 v2-story.json：低信任遮蔽、非阻擋跨病患補核心與第 10～14 天補信任整合", async () => {
  const story = loadV2Story(fileURLToPath(new URL("../../stories/v2-story.json", import.meta.url)));

  // 路線 A：搭配 v2-story.json 验证第 8/10 天低信任不提前露出關鍵台詞、第 9/10 天他人補做不被當日主事件阻擋、第 10 天補信任與 K2 無練習補做
  await withApi({
    profile: "acceptanceMidCandidate",
    candidates: V2_ACCEPTANCE_MID_CANDIDATE,
    story
  }, async api => {
    const player = new Player(api, (await api.create()).body);

    await player.command({ type: "earlyEvent", id: "prologue", choice: "keepTape" });
    await player.command({ type: "earlyEvent", id: "day1", choice: "acceptRules" });
    for (let i = 0; i < 5; i++) await player.command({ type: "action", id: "rationalAnalysis", patientId: "C" });
    await player.command({ type: "advanceDay" }); // Day 2

    await player.command({ type: "earlyEvent", id: "day2", choice: "inspect" }); // A.T=2
    for (let i = 0; i < 3; i++) await player.command({ type: "action", id: "listenMemory", patientId: "B" }); // B.T=63
    await player.command({ type: "action", id: "rationalAnalysis", patientId: "C" }); // C.T=0
    await player.command({ type: "advanceDay" }); // Day 3

    await player.command({ type: "earlyEvent", id: "day3", choice: "cutVine" }); // B.T=51 (1 AP)
    for (let i = 0; i < 3; i++) await player.command({ type: "action", id: "listenMemory", patientId: "A" }); // A.T=38
    await player.command({ type: "action", id: "rationalAnalysis", patientId: "C" }); // C.T=0
    await player.command({ type: "advanceDay" }); // Day 4

    await player.command({ type: "earlyEvent", id: "day4", choice: "negotiateRecords" });
    await player.command({ type: "action", id: "coPlan", patientId: "B" }); // B.T=58
    for (let i = 0; i < 3; i++) await player.command({ type: "action", id: "rationalAnalysis", patientId: "C" });
    await player.command({ type: "advanceDay" }); // Day 5: A.T=35, B.T>=50, C.T=0

    await player.command({ type: "earlyEvent", id: "day5", choice: "askPhoto" });
    assert.equal(player.view.state.earlyEvents.needsTrustFollowup, true);
    await player.spendRemainingAp("B");
    await player.command({ type: "advanceDay" }); // Day 6: A.T=32, C.T=10

    await player.command({ type: "earlyEvent", id: "day6", choice: "readTogether" }); // 未選獨立練習（1 AP，已探訪 B）
    assert.equal(player.view.state.earlyEvents.practicedIndependence, false);
    for (let i = 0; i < 3; i++) await player.command({ type: "action", id: "listenMemory", patientId: "C" }); // C.T=46
    await player.command({ type: "action", id: "listenMemory", patientId: "A" }); // A.T=44
    await player.command({ type: "advanceDay" }); // Day 7

    await player.command({ type: "earlyEvent", id: "day7", choice: "noteCode" });
    await player.spendRemainingAp("B");
    await player.command({ type: "advanceDay" }); // Day 8: A.T=41 (<50), C.T=43 (<50)

    // 第 8 天：A.T<50 時不揭露日記關鍵台詞
    assert.equal(player.view.state.day, 8);
    assert.deepEqual(player.storyEvents(), []);
    await player.command({ type: "action", id: "listenMemory", patientId: "A" }); // A.T=53
    assert.deepEqual(player.storyEvents().map(e => e.id), ["day8"]);
    assert.equal(player.storyEvents()[0].scenes[0].lines[0].text, "我不想再把自己交給任何人。");
    await player.command({ type: "midEvent", id: "day8", choice: "keepSecret" }); // K1=false
    await player.spendRemainingAp("B");
    await player.command({ type: "advanceDay" }); // Day 9: A.T>=50, B.T>=50, C.T=40

    // 第 9 天（尚未執行 day9）：沈霧 K1 補做不會被夏藤 day9 主事件阻擋
    assert.equal(player.view.state.day, 9);
    assert.deepEqual(player.storyEvents().map(e => e.id), ["day9", "makeupCoreDay9"]);
    assert.deepEqual(player.storyEvents()[1].options.map(o => o.id), ["makeupK1"]);
    await player.command({ type: "midEvent", id: "day9", choice: "alone" }); // 未練習不得直接拿 K2
    assert.equal(player.view.state.cores.K2, false);
    await player.command({ type: "midEvent", id: "makeupCore", core: "K1" });
    assert.equal(player.view.state.cores.K1, true);
    await player.spendRemainingAp("B");
    await player.command({ type: "advanceDay" }); // Day 10: B.T>=50, C.T=37

    // 第 10 天（needsTrustFollowup 為真、C.T<50）：僅露出 trustFollowupDay10 與夏藤 makeupCoreDay10（不被 day10 阻擋），不揭露妹妹關鍵台詞
    assert.equal(player.view.state.day, 10);
    assert.deepEqual(player.storyEvents().map(e => e.id), ["trustFollowupDay10", "makeupCoreDay10"]);
    assert.deepEqual(player.storyEvents()[1].options.map(o => o.id), ["makeupK2"]);
    assert.equal(
      player.storyEvents().some(e => e.scenes.some(s => s.lines.some(l => l.text.includes("我活著")))),
      false
    );

    const apBeforeFollowup = player.view.state.ap;
    const followupTurn = await player.command({ type: "midEvent", id: "trustFollowup" });
    assert.equal(player.view.state.ap, apBeforeFollowup);
    assert.equal(player.view.state.earlyEvents.needsTrustFollowup, false);
    assert.deepEqual(player.view.story!.presentation.outcomeEventIds, ["day10_trustFollowup"]);
    assert.deepEqual(
      player.view.story!.presentation.beats.map(b => ({ kind: b.kind, sourceId: b.sourceId, scenes: b.scenes.map(s => s.id) })),
      [{ kind: "outcome", sourceId: "day10_trustFollowup", scenes: ["day10TrustFollowupScene"] }]
    );

    const replayFollowup = await api.send(player.view.id, {
      revision: followupTurn.revisionBefore,
      commandId: followupTurn.commandId,
      command: { type: "midEvent", id: "trustFollowup" }
    });
    assert.equal(replayFollowup.status, 200);
    assert.equal(replayFollowup.body.replayed, true);

    // 清除後只要 C.T<50，仍不揭露妹妹台詞；提升 C.T>=50 後同時露出 day10 與 makeupCoreDay10
    assert.equal(player.storyEvents().some(e => e.id === "day10"), false);
    await player.command({ type: "action", id: "listenMemory", patientId: "C" });
    await player.command({ type: "action", id: "listenMemory", patientId: "C" }); // C.T=61
    assert.deepEqual(player.storyEvents().map(e => e.id), ["day10", "makeupCoreDay10"]);
    assert.equal(player.storyEvents()[0].scenes[0].lines[0].text, "我活著，她卻不在。");

    await player.command({ type: "midEvent", id: "day10", choice: "writeLetter" });
    assert.equal(player.view.state.cores.K3, true);
    await player.command({ type: "midEvent", id: "makeupCore", core: "K2" });
    assert.equal(player.view.state.cores.K2, true);
  });

  // 路線 B：錯過第 10 天後於 v2-story.json 第 11～13 天維持他人補做不被阻擋，並於第 14 天截止前完成補信任解鎖 K3 與 K1
  await withApi({
    profile: "acceptanceMidCandidate",
    candidates: V2_ACCEPTANCE_MID_CANDIDATE,
    story
  }, async api => {
    const player = new Player(api, (await api.create()).body);
    await player.command({ type: "earlyEvent", id: "prologue", choice: "photoOnly" });
    await player.command({ type: "earlyEvent", id: "day1", choice: "acceptRules" });
    for (let i = 0; i < 5; i++) await player.command({ type: "action", id: "listenMemory", patientId: "A" }); // A.T=70
    await player.command({ type: "advanceDay" }); // Day 2: B ignored -> B.T=27, C ignored -> C.T=2

    await player.command({ type: "earlyEvent", id: "day2", choice: "inspect" }); // A.T=65
    for (let i = 0; i < 4; i++) await player.command({ type: "action", id: "rationalAnalysis", patientId: "C" }); // C.T=0
    await player.command({ type: "advanceDay" }); // Day 3

    await player.command({ type: "earlyEvent", id: "day3", choice: "cutVine" });
    for (let i = 0; i < 4; i++) await player.command({ type: "action", id: "rationalAnalysis", patientId: "C" }); // C.T=0
    await player.command({ type: "advanceDay" }); // Day 4

    await player.command({ type: "earlyEvent", id: "day4", choice: "negotiateRecords" });
    await player.command({ type: "action", id: "coPlan", patientId: "A" });
    for (let i = 0; i < 3; i++) await player.command({ type: "action", id: "rationalAnalysis", patientId: "C" });
    await player.command({ type: "advanceDay" }); // Day 5: A.T=59, C.T=0

    await player.command({ type: "earlyEvent", id: "day5", choice: "askPhoto" });
    assert.equal(player.view.state.earlyEvents.needsTrustFollowup, true);
    for (let i = 0; i < 4; i++) await player.command({ type: "action", id: "listenMemory", patientId: "C" }); // C.T=58
    await player.command({ type: "advanceDay" }); // Day 6: A.T=56, C.T=58

    await player.command({ type: "earlyEvent", id: "day6", choice: "practice" });
    await player.spendRemainingAp("A");
    await player.command({ type: "advanceDay" }); // Day 7: A.T>=50, C.T>=50, B.T<50

    await player.command({ type: "earlyEvent", id: "day7", choice: "noteCode" });
    for (let i = 0; i < 3; i++) await player.command({ type: "action", id: "coPlan", patientId: "A" });
    await player.spendRemainingAp("C");
    await player.command({ type: "advanceDay" }); // Day 8

    await player.command({ type: "midEvent", id: "day8", choice: "keepSecret" }); // K1=false
    await player.spendRemainingAp("C");
    await player.command({ type: "advanceDay" }); // Day 9

    await player.command({ type: "midEvent", id: "day9", choice: "alone" }); // B.T<50 -> K2=false
    for (let i = 0; i < 2; i++) await player.command({ type: "action", id: "coPlan", patientId: "A" });
    await player.spendRemainingAp("C");
    await player.command({ type: "advanceDay" }); // Day 10

    // 故意不在第 10 天執行補信任事件，直接結束第 10 天
    for (let i = 0; i < 2; i++) await player.command({ type: "action", id: "coPlan", patientId: "A" });
    await player.spendRemainingAp("C");
    await player.command({ type: "advanceDay" }); // Day 11

    // 第 11～13 天：在執行當日主事件前，K1 補做即正常露出、不被當日事件阻擋；K3 仍因 needsTrustFollowup 一致受阻
    assert.equal(player.view.state.day, 11);
    assert.deepEqual(player.storyEvents().map(e => e.id), ["trustFollowupDay11", "day11", "makeupCoreDay11"]);
    assert.deepEqual(player.storyEvents()[2].options.map(o => o.id), ["makeupK1"]);
    const day11BlockedK3 = await api.send(player.view.id, {
      revision: player.view.revision,
      commandId: "v2story-day11-blocked-k3",
      command: { type: "midEvent", id: "makeupCore", core: "K3" }
    });
    assert.equal(day11BlockedK3.status, 409);
    await player.command({ type: "midEvent", id: "day11", choice: "tracePower" });
    for (let i = 0; i < 2; i++) await player.command({ type: "action", id: "coPlan", patientId: "A" });
    await player.spendRemainingAp("C");
    await player.command({ type: "advanceDay" }); // Day 12

    assert.equal(player.view.state.day, 12);
    assert.deepEqual(player.storyEvents().map(e => e.id), ["trustFollowupDay12", "day12", "makeupCoreDay12"]);
    assert.deepEqual(player.storyEvents()[2].options.map(o => o.id), ["makeupK1"]);
    await player.command({ type: "midEvent", id: "day12", choice: "guaranteeAnonymity" });
    for (let i = 0; i < 2; i++) await player.command({ type: "action", id: "coPlan", patientId: "A" });
    await player.spendRemainingAp("C");
    await player.command({ type: "advanceDay" }); // Day 13

    assert.equal(player.view.state.day, 13);
    assert.deepEqual(player.storyEvents().map(e => e.id), ["trustFollowupDay13", "day13", "makeupCoreDay13"]);
    assert.deepEqual(player.storyEvents()[2].options.map(o => o.id), ["makeupK1"]);
    await player.command({ type: "midEvent", id: "day13", choice: "askExplanation" });
    for (let i = 0; i < 2; i++) await player.command({ type: "action", id: "coPlan", patientId: "A" });
    await player.spendRemainingAp("C");
    await player.command({ type: "advanceDay" }); // Day 14

    // 第 14 天截止日前執行補信任事件，立即解鎖 day14 的 K3 補做與 K1 補做
    assert.equal(player.view.state.day, 14);
    assert.deepEqual(player.storyEvents().map(e => e.id), ["trustFollowupDay14", "day14"]);
    assert.deepEqual(player.storyEvents()[1].options.map(o => o.id), ["makeupK1", "prepareIsolation"]);
    await player.command({ type: "midEvent", id: "trustFollowup" });
    assert.equal(player.view.state.earlyEvents.needsTrustFollowup, false);
    assert.deepEqual(player.storyEvents().map(e => e.id), ["day14"]);
    assert.deepEqual(player.storyEvents()[0].options.map(o => o.id), ["makeupK1", "makeupK3", "prepareIsolation"]);
    await player.command({ type: "midEvent", id: "makeupCore", core: "K3" });
    await player.command({ type: "midEvent", id: "makeupCore", core: "K1" });
    assert.equal(player.view.state.cores.K3, true);
    assert.equal(player.view.state.cores.K1, true);

    await player.spendRemainingAp("C");
    await player.command({ type: "advanceDay" }); // Day 15
    assert.equal(player.view.state.day, 15);
    assert.equal(player.view.availableCommands.some(c => c.type === "midEvent" && (c.id === "trustFollowup" || c.id === "makeupCore")), false);
    const day15Rejected = await api.send(player.view.id, {
      revision: player.view.revision,
      commandId: "v2story-day15-followup",
      command: { type: "midEvent", id: "trustFollowup" }
    });
    assert.equal(day15Rejected.status, 409);
  });
});
test("acceptance：第 8 天告白等到 T≥50 才出現", async () => {
  const story = loadV2Story(fileURLToPath(new URL("../../stories/v2-story.json", import.meta.url)));
  await withApi({ profile: "acceptance", candidates: V2_CANDIDATE_PROFILES.acceptance, story }, async api => {
    const player = new Player(api, (await api.create()).body);
    for (let day = 1; day < 8; day++) {
      if (day === 7) await player.command({ type: "action", id: "listenMemory", patientId: "A" });
      await player.spendRemainingAp("B");
      await player.command({ type: "advanceDay" });
    }
    assert.ok(player.view.state.patients.A.T < 50);
    assert.equal(player.storyEvents().some(event => event.id === "day8"), false);
    assert.equal(player.view.availableCommands.some(command => command.type === "midEvent" && command.id === "day8"), false);
    for (let i = 0; i < 4; i++) await player.command({ type: "action", id: "listenMemory", patientId: "A" });
    assert.ok(player.storyEvents().some(event => event.id === "day8"));
  });
});

test("acceptance：第 10 天補信任不給數值，主事件和 K3 仍須達信任門檻", async () => {
  const story = loadV2Story(fileURLToPath(new URL("../../stories/v2-story.json", import.meta.url)));
  await withApi({ profile: "acceptance", candidates: V2_CANDIDATE_PROFILES.acceptance, story }, async api => {
    const player = new Player(api, (await api.create()).body);
    for (let day = 1; day < 10; day++) {
      if (day === 5) {
        await player.command({ type: "earlyEvent", id: "day5", choice: "askPhoto" });
        assert.equal(player.view.state.earlyEvents.needsTrustFollowup, true);
      }
      if (day === 9) await player.command({ type: "action", id: "listenMemory", patientId: "C" });
      await player.spendRemainingAp("B");
      await player.command({ type: "advanceDay" });
    }

    const hasMain = () => player.storyEvents().some(event => event.id === "day10");
    const hasK3 = () => player.view.availableCommands.some(command =>
      command.type === "midEvent" && command.id === "makeupCore" && command.core === "K3");
    assert.equal(hasMain(), false);
    assert.equal(hasK3(), false);
    assert.ok(player.storyEvents().some(event => event.id === "trustFollowupDay10"));
    const before = player.view.state;
    await player.command({ type: "midEvent", id: "trustFollowup" });
    assert.deepEqual(player.view.state, {
      ...before,
      earlyEvents: { ...before.earlyEvents, needsTrustFollowup: false },
      midEvents: { ...before.midEvents, trustFollowupCompleted: true }
    });
    assert.deepEqual(player.view.story!.presentation.outcomeEventIds, ["day10_trustFollowup"]);
    assert.equal(hasMain(), false);
    assert.equal(hasK3(), false);
    for (let i = 0; i < 4; i++) await player.command({ type: "action", id: "listenMemory", patientId: "C" });
    assert.equal(hasMain(), true);
    assert.equal(hasK3(), true);
    await player.spendRemainingAp("C");
    await player.command({ type: "advanceDay" });
    assert.equal(hasK3(), true);
    assert.equal(player.view.availableCommands.some(command => command.type === "midEvent" && command.id === "trustFollowup"), false);
  });
});

test("第 12 天無 E1／E2 時作證指令成功呈現拒絕，且只消耗本日選擇一次", async () => {
  const story = loadV2Story(fileURLToPath(new URL("../../stories/v2-story.json", import.meta.url)));
  await withApi({ profile: "acceptance", candidates: V2_CANDIDATE_PROFILES.acceptance, story }, async api => {
    const player = new Player(api, (await api.create()).body);
    for (let day = 1; day < 12; day++) {
      await player.spendRemainingAp();
      await player.command({ type: "advanceDay" });
    }

    const before = player.view.state;
    assert.equal(before.evidence.E1, false);
    assert.equal(before.evidence.E2, false);
    const command = { type: "midEvent", id: "day12", choice: "askTestimony" } as const;
    assert.ok(player.storyEvents().find(event => event.id === "day12")?.options.some(option => option.id === command.choice));
    const turn = await player.command(command);
    assert.deepEqual(player.view.state, {
      ...before,
      midEvents: { ...before.midEvents, choices: { ...before.midEvents.choices, day12: "askTestimony" } }
    });
    assert.deepEqual(player.view.story!.presentation.outcomeEventIds, ["day12_testimonyRefused"]);
    assert.deepEqual(player.view.story!.presentation.beats.map(beat => beat.scenes.map(scene => scene.id)), [["day12TestimonyRefused"]]);

    const replay = await api.send(player.view.id, {
      revision: turn.revisionBefore, commandId: turn.commandId, command
    });
    assert.equal(replay.status, 200);
    assert.equal(replay.body.replayed, true);
    assert.deepEqual(replay.body.story.presentations, player.view.story!.presentations);
    for (const choice of ["askTestimony", "guaranteeAnonymity", "deferToDirector"]) {
      const rejected = await api.send(player.view.id, {
        revision: player.view.revision, commandId: `retry-${choice}`, command: { ...command, choice }
      });
      assert.equal(rejected.status, 409);
    }
    assert.deepEqual((await api.get(player.view.id)).body.state, player.view.state);
  });
});
