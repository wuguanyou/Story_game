import assert from "node:assert/strict";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import test from "node:test";
import express from "express";
import { V2_ACCEPTANCE_CANDIDATES, V2_ACCEPTANCE_LEGACY_CANDIDATES } from "./V2CandidateProfiles.js";
import { playV2Route, toV2ClientCommands as clientCommands, type V2Route } from "./V2Playthrough.js";
import {
  dawnGateRoute, entangledRoute, ordinaryFallbackRoute, sterileGreenhouseRoute,
  symbioticFlowerRoute, whiteGardenRoute, witheredAllRoute
} from "./V2PlaythroughRoutes.js";
import { fileURLToPath } from "node:url";
import { v2GameRoutes, type V2ClientCommand, type V2RouteOptions } from "./V2Routes.js";
import { loadV2Story } from "./V2Story.js";

// 測試用的暫定人格映射（非正式「選項 → 軸向」表），與驗收路線的 ISFJ 映射相同。
const PROVISIONAL_PERSONALITY: V2RouteOptions["personality"] = command => {
  if (command.type !== "earlyEvent") return undefined;
  const key = `${command.id}/${command.choice}`;
  if (key === "day1/acceptRules") return { choiceId: "accept-rules", weight: "ordinary", scores: { I: 1, S: 1, F: 1, J: 1 } };
  if (key === "day2/coPlan") return { choiceId: "day2-co-plan", weight: "major", scores: { F: 2, J: 2 } };
  if (key === "day3/promise") return { choiceId: "day3-promise", weight: "ordinary", scores: { I: 1, S: 1 } };
  return undefined;
};

const acceptance: V2RouteOptions = {
  profile: "acceptanceLegacy", candidates: V2_ACCEPTANCE_LEGACY_CANDIDATES, personality: PROVISIONAL_PERSONALITY
};

type View = {
  id: string; revision: number; profile: string; careMode: string; replayed?: boolean; changed?: boolean;
  state: Record<string, any>;
  availableCommands: V2ClientCommand[];
  story?: Record<string, any>;
};

async function withApi(options: V2RouteOptions | undefined, run: (api: Api) => Promise<void>) {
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

class Api {
  constructor(readonly base: string) {}
  async create(body?: unknown) {
    const response = await fetch(this.base, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body)
    });
    return { status: response.status, body: await response.json() };
  }
  async get(id: string) {
    const response = await fetch(`${this.base}/${id}`);
    return { status: response.status, body: await response.json() };
  }
  async send(id: string, body: unknown) {
    const response = await fetch(`${this.base}/${id}/commands`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body)
    });
    return { status: response.status, body: await response.json() };
  }
}

class Player {
  private count = 0;
  totalAP = 0;
  constructor(private readonly api: Api, public view: View) {}
  async command(command: V2ClientCommand) {
    assertListed(this.view, command);
    const { status, body } = await this.api.send(this.view.id, {
      revision: this.view.revision, commandId: `cmd-${++this.count}`, command
    });
    if (status !== 200) throw new Error(`第 ${this.view.state.day} 天 ${JSON.stringify(command)}：${status} ${JSON.stringify(body)}`);
    if (body.state.day === this.view.state.day) this.totalAP += this.view.state.ap - body.state.ap;
    assert.equal(body.revision, this.view.revision + 1);
    this.view = body;
  }
}

function assertListed(view: View, command: V2ClientCommand) {
  assert.ok(
    view.availableCommands.some(option => Object.keys(option).length === Object.keys(command).length
      && Object.entries(command).every(([key, value]) => option[key as keyof V2ClientCommand] === value)),
    `Day ${view.state.day}, revision ${view.revision} 缺少可用指令 ${JSON.stringify(command)}`
  );
}

/** 只用 HTTP 指令重播路線。前端不送 actor、人格分數或違規判定，路線中的這些欄位由後端自行決定。 */
async function reachFinalDay(api: Api, route: V2Route) {
  const created = await api.create();
  assert.equal(created.status, 201);
  const player = new Player(api, created.body);
  for (let day = 1; day < 21; day++) {
    assert.equal(player.view.state.day, day, route.name);
    if (day === 15) await player.command({ type: "beginCrisis" });
    for (const step of route.days[day] ?? []) {
      for (const command of clientCommands(step)) await player.command(command);
    }
    await player.command({ type: "advanceDay" });
  }
  return player;
}

async function playOverHttp(api: Api, route: V2Route) {
  const player = await reachFinalDay(api, route);
  assert.equal(player.view.state.day, 21, route.name);
  for (const step of route.days[21] ?? []) {
    for (const command of clientCommands(step)) await player.command(command);
  }
  await player.command({ type: "submitReport" });
  return player;
}

const routes = [
  [dawnGateRoute, "06_dawn_gate"], [whiteGardenRoute, "05_white_garden"], [witheredAllRoute, "04_withered_all"],
  [entangledRoute, "03_entangled"], [symbioticFlowerRoute, "01_symbiotic_flower"],
  [sterileGreenhouseRoute, "02_sterile_greenhouse"], [ordinaryFallbackRoute, "fallback_ordinary"]
] as const;

test("V2 API：七種結局都能只透過 HTTP 指令走完第 1～21 天，結果與模組驗收一致", async () => {
  await withApi(acceptance, async api => {
    for (const [route, ending] of routes) {
      const player = await playOverHttp(api, route);
      const { state } = player.view;
      const expected = playV2Route(route).state;
      assert.equal(state.finalReport.ending, ending, route.name);
      assert.deepEqual(player.view.availableCommands, []);
      assert.equal(player.totalAP, 100, route.name);
      assert.deepEqual(state.patients, expected.patients, route.name);
      assert.deepEqual([state.M, state.W, state.ap], [expected.M, expected.W, expected.ap], route.name);
      assert.deepEqual(state.finalReport.finalStats, expected.finalReport!.finalStats, route.name);
      assert.equal("candidates" in state, false);
      assert.equal("commandIds" in state, false);

      const fetched = await api.get(player.view.id);
      assert.equal(fetched.status, 200);
      assert.deepEqual(fetched.body, player.view);
    }
  });
});

test("V2 API：人格由後端映射計分，容器路線由後端指派葉眠代理", async () => {
  await withApi(acceptance, async api => {
    const flower = await playOverHttp(api, symbioticFlowerRoute);
    assert.equal(flower.view.state.finalReport.personality.type, "ISFJ");
    assert.deepEqual(flower.view.state.finalReport.skill, { id: "ISFJ", name: "安全庇護", used: true });

    const garden = await playOverHttp(api, whiteGardenRoute);
    assert.equal(garden.view.careMode, "nurseProxy");
    assert.deepEqual(garden.view.state.postCrisis.proxyCare, { day: 21, patients: ["A", "B", "C"] });
  });

  await withApi({ ...acceptance, personality: undefined }, async api => {
    const unmapped = await playOverHttp(api, dawnGateRoute);
    assert.deepEqual(unmapped.view.state.personality.scores, { E: 0, I: 0, S: 0, N: 0, T: 0, F: 0, J: 0, P: 0 });
    assert.equal(unmapped.view.state.finalReport.ending, "06_dawn_gate");
  });
});

test("V2 API：建立遊戲不接受前端參數，回應不含候選設定與指令紀錄", async () => {
  await withApi(acceptance, async api => {
    for (const body of [{ candidates: V2_ACCEPTANCE_LEGACY_CANDIDATES }, { profile: "acceptance" }, []]) {
      const rejected = await api.create(body);
      assert.equal(rejected.status, 400);
      assert.equal(rejected.body.error, "invalid_request");
    }
    for (const body of [undefined, {}]) {
      const created = await api.create(body);
      assert.equal(created.status, 201);
      assert.equal(created.body.revision, 0);
      assert.equal(created.body.profile, acceptance.profile);
      assert.equal(created.body.careMode, "direct");
      assert.deepEqual([created.body.state.day, created.body.state.ap], [1, 5]);
      assert.equal("candidates" in created.body.state, false);
      assert.equal("commandIds" in created.body.state, false);
    }
    assert.deepEqual((await api.get("missing")), { status: 404, body: { error: "game_not_found" } });
    assert.deepEqual((await api.send("missing", { revision: 0, commandId: "a", command: { type: "advanceDay" } })).body, { error: "game_not_found" });
  });
});

test("V2 API：可用清單只提供合法指令，GET 不寫入 AP、人格、revision 或指令紀錄", async () => {
  await withApi(acceptance, async api => {
    const { body: view } = await api.create();
    const initial = view.availableCommands as V2ClientCommand[];
    assert.ok(initial.length > 0);
    assert.equal(new Set(initial.map(option => JSON.stringify(option))).size, initial.length);
    assertListed(view, { type: "earlyEvent", id: "day1", choice: "acceptRules" });
    assertListed(view, { type: "freeDialogue", patientId: "A" });
    assert.ok(initial.every(command => !["advanceDay", "beginCrisis", "personalitySkill", "submitReport"].includes(command.type)));
    assert.ok(initial.filter(command => command.type === "earlyEvent").every(command => ["prologue", "day1"].includes(command.id!)));
    assert.ok(initial.every(command => !["transferTherapy", "professionalTreatment", "forcedPruning"].includes(command.id!)));

    for (const command of initial) {
      const { body: fresh } = await api.create();
      const before = await api.get(fresh.id);
      assert.deepEqual(before.body, fresh);
      assert.deepEqual((await api.get(fresh.id)).body, fresh);
      const applied = await api.send(fresh.id, { revision: 0, commandId: "first", command });
      assert.equal(applied.status, 200, JSON.stringify(command));
      assert.equal(applied.body.revision, 1);
      const after = await api.get(fresh.id);
      assert.deepEqual(after.body, applied.body);
      if (command.type === "earlyEvent" && command.id === "day1") {
        assert.ok(after.body.availableCommands.every((option: V2ClientCommand) => option.id !== "day1"));
      }
      assert.ok(after.body.state.personality.history.every((entry: { commandId: string }) => entry.commandId === "first"));
      assert.equal((await api.send(fresh.id, { revision: 0, commandId: "first", command })).body.replayed, true);
    }
  });
});

test("V2 API：清單跟隨 AP 與信任門檻，補取證據和核心後移除重複選項", async () => {
  await withApi(acceptance, async api => {
    const player = new Player(api, (await api.create()).body);
    for (let day = 1; day <= 6; day++) {
      for (let ap = 0; ap < 5; ap++) await player.command({ type: "action", id: "coPlan", patientId: "C" });
      await player.command({ type: "advanceDay" });
    }
    assert.equal(player.view.state.day, 7);
    const backup = { type: "earlyEvent", id: "backupE1", choice: "backup" };
    const showTape = { type: "earlyEvent", id: "day7", choice: "showTape" };
    assert.ok(!player.view.availableCommands.some(option => option.choice === showTape.choice));
    for (let ap = 0; ap < 4; ap++) await player.command({ type: "action", id: "gentleCompanion", patientId: "A" });
    await player.command(backup);
    assert.equal(player.view.state.evidence.E1, true);
    assert.ok(!player.view.availableCommands.some(option => option.id === backup.id || option.type === "action"));
    await player.command({ type: "advanceDay" });

    const disclosure = { type: "midEvent", id: "day8", choice: "chooseDisclosure" };
    const makeup = { type: "midEvent", id: "makeupCore", core: "K1" };
    assert.equal(player.view.state.patients.A.T, 40);
    for (const command of [disclosure, makeup]) {
      assert.ok(!player.view.availableCommands.some(option => option.choice === "chooseDisclosure" || option.core === "K1"));
      const result = await api.send(player.view.id, { revision: player.view.revision, commandId: "try-locked", command });
      assert.equal(result.status, 409);
    }
    await player.command({ type: "action", id: "gentleCompanion", patientId: "A" });
    assertListed(player.view, disclosure);
    await player.command(makeup);
    assert.equal(player.view.state.cores.K1, true);
    assert.ok(!player.view.availableCommands.some(option => option.choice === "chooseDisclosure" || option.core === "K1"));
  });
});

test("V2 API：revision 防護、指令重送與 ID 衝突", async () => {
  await withApi(acceptance, async api => {
    const { body: game } = await api.create();
    const coPlan = { type: "action", id: "coPlan", patientId: "A" };
    const first = await api.send(game.id, { revision: 0, commandId: "c1", command: coPlan });
    assert.equal(first.status, 200);
    assert.equal(first.body.revision, 1);
    assert.equal(first.body.state.ap, 4);

    // 同一 ID、同一內容重送：不論 revision，都回傳目前狀態且不再扣 AP。
    for (const revision of [0, 1]) {
      const replay = await api.send(game.id, { revision, commandId: "c1", command: { patientId: "A", id: "coPlan", type: "action" } });
      assert.equal(replay.status, 200);
      assert.equal(replay.body.replayed, true);
      assert.equal(replay.body.revision, 1);
      assert.equal(replay.body.state.ap, 4);
      assert.deepEqual(replay.body.availableCommands, first.body.availableCommands);
    }
    // 同一 ID、不同內容：衝突，狀態不變。
    const conflict = await api.send(game.id, { revision: 1, commandId: "c1", command: { ...coPlan, patientId: "B" } });
    assert.deepEqual(conflict, { status: 409, body: { error: "command_id_conflict" } });

    // 過期 revision：拒絕並告知目前 revision。
    const stale = await api.send(game.id, { revision: 0, commandId: "c2", command: coPlan });
    assert.deepEqual(stale, { status: 409, body: { error: "stale_revision", revision: 1 } });

    // 不同 ID 的相同通用行動是合法的重複操作。
    const again = await api.send(game.id, { revision: 1, commandId: "c2", command: coPlan });
    assert.equal(again.status, 200);
    assert.equal(again.body.state.ap, 3);
    assert.equal((await api.get(game.id)).body.revision, 2);
  });
});

test("V2 API：並行建立及操作三局，各局 revision、AP 與指令 ID 隔離", async () => {
  await withApi(acceptance, async api => {
    const created = await Promise.all([api.create(), api.create(), api.create()]);
    for (const game of created) assert.equal(game.status, 201);
    const [a, b, c] = created.map(game => game.body);
    assert.equal(new Set([a.id, b.id, c.id]).size, 3);
    const command = { type: "action", id: "coPlan", patientId: "A" };
    const send = (id: string, commandId: string) => api.send(id, { revision: 0, commandId, command });

    // 不同遊戲可使用相同 commandId，不得互相攔截。
    const [first, second] = await Promise.all([send(a.id, "shared"), send(b.id, "shared")]);
    for (const result of [first, second]) {
      assert.equal(result.status, 200);
      assert.equal(result.body.revision, 1);
      assert.equal(result.body.state.ap, 4);
    }
    assert.deepEqual((await api.get(c.id)).body, c);

    // 同一局兩個不同指令競爭同一 revision，只允許一個成功。
    const race = await Promise.all(["race-1", "race-2"].map(commandId =>
      api.send(a.id, { revision: 1, commandId, command })
    ));
    assert.deepEqual(race.map(result => result.status).sort(), [200, 409]);
    assert.deepEqual(race.find(result => result.status === 409)?.body, { error: "stale_revision", revision: 2 });
    const latest = await api.get(a.id);
    assert.equal(latest.body.revision, 2);
    assert.equal(latest.body.state.ap, 3);
    assert.deepEqual((await api.get(b.id)).body, second.body);
    assert.deepEqual((await api.get(c.id)).body, c);
  });
});

test("V2 API：並行重送同一指令只扣一次 AP", async () => {
  await withApi(acceptance, async api => {
    const { body: game } = await api.create();
    const payload = { revision: 0, commandId: "duplicate", command: { type: "action", id: "coPlan", patientId: "A" } };
    const replies = await Promise.all([api.send(game.id, payload), api.send(game.id, payload)]);
    for (const result of replies) {
      assert.equal(result.status, 200);
      assert.equal(result.body.revision, 1);
      assert.equal(result.body.state.ap, 4);
    }
    assert.equal(replies.filter(result => result.body.replayed === true).length, 1);
    const latest = await api.get(game.id);
    assert.equal(latest.body.revision, 1);
    assert.equal(latest.body.state.ap, 4);
  });
});

test("V2 API：無效輸入回傳 400，被規則拒絕的指令回傳 409，兩者都不改變遊戲狀態", async () => {
  await withApi(acceptance, async api => {
    const { body: game } = await api.create();
    const before = (await api.get(game.id)).body;
    // 非物件的 JSON（如 null）由伺服器的 JSON 解析器回傳 invalid_json，見 server.test.ts。
    const invalid: unknown[] = [
      [], {},
      { revision: 0, command: { type: "advanceDay" } },
      { revision: 0, commandId: "", command: { type: "advanceDay" } },
      { revision: 0, commandId: "x".repeat(129), command: { type: "advanceDay" } },
      { revision: 0, commandId: "has space", command: { type: "advanceDay" } },
      { revision: -1, commandId: "a", command: { type: "advanceDay" } },
      { revision: 0.5, commandId: "a", command: { type: "advanceDay" } },
      { revision: "0", commandId: "a", command: { type: "advanceDay" } },
      { revision: 0, commandId: "a", command: { type: "teleport" } },
      { revision: 0, commandId: "a", command: { type: "action", id: "coPlan" } },
      { revision: 0, commandId: "a", command: { type: "action", id: "coPlan", patientId: "Z" } },
      { revision: 0, commandId: "a", command: { type: "action", id: 1, patientId: "A" } },
      { revision: 0, commandId: "a", command: { type: "action", id: "co plan", patientId: "A" } },
      { revision: 0, commandId: "a", command: { type: "advanceDay" }, extra: true },
      // 後端管理的欄位不得由前端指定。
      { revision: 0, commandId: "a", command: { type: "action", id: "coPlan", patientId: "A", actor: "nurse" } },
      { revision: 0, commandId: "a", command: { type: "action", id: "forcedPruning", patientId: "A", isViolation: false } },
      { revision: 0, commandId: "a", command: { type: "earlyEvent", id: "day1", choice: "acceptRules", personality: { choiceId: "x" } } },
      { revision: 0, commandId: "a", command: { type: "earlyEvent", id: "day7", choice: "noteCode", escortedByNurse: true } },
      { revision: 0, commandId: "a", command: { type: "advanceDay", candidates: {} } }
    ];
    for (const body of invalid) {
      const response = await api.send(game.id, body);
      assert.deepEqual(response, { status: 400, body: { error: "invalid_command" } }, JSON.stringify(body));
    }

    const rejected: Array<[V2ClientCommand, RegExp]> = [
      [{ type: "action", id: "professionalTreatment", patientId: "A" }, /病歷/],
      [{ type: "advanceDay" }, /尚有 AP/],
      [{ type: "beginCrisis" }, /第 15 天/],
      [{ type: "midEvent", id: "day8", choice: "chooseDisclosure" }, /第 8～14 天/],
      [{ type: "action", id: "teleport", patientId: "A" }, /未知的 V2 行動/],
      [{ type: "submitReport" }, /第 21 天/]
    ];
    for (const [command, message] of rejected) {
      const response = await api.send(game.id, { revision: 0, commandId: "r1", command });
      assert.equal(response.status, 409, JSON.stringify(command));
      assert.equal(response.body.error, "command_rejected");
      assert.match(response.body.message, message);
    }
    assert.deepEqual((await api.get(game.id)).body, before);

    // 失敗的指令 ID 沒有被保存，可改送合法指令。
    const ok = await api.send(game.id, { revision: 0, commandId: "r1", command: { type: "freeDialogue", patientId: "A" } });
    assert.equal(ok.status, 200);
    assert.equal(ok.body.state.ap, 5);
  });
});

test("V2 API：強制修剪的違規認定由後端提供，未核定時拒絕", async () => {
  const pruning = { type: "action", id: "forcedPruning", patientId: "A" };
  await withApi(acceptance, async api => {
    const { body: game } = await api.create();
    const response = await api.send(game.id, { revision: 0, commandId: "p", command: pruning });
    assert.equal(response.status, 409);
    assert.equal(response.body.error, "rule_undecided");
    assert.equal((await api.get(game.id)).body.revision, 0);
  });
  for (const violation of [true, false]) {
    // 測試用判定：明確標記，不代表違規認定規則。
    await withApi({ ...acceptance, forcedPruningViolation: () => violation }, async api => {
      const { body: game } = await api.create();
      const response = await api.send(game.id, { revision: 0, commandId: "p", command: pruning });
      assert.equal(response.status, 200);
      assert.equal(response.body.state.W, violation ? 1 : 0);
      assert.deepEqual(response.body.state.patients.A, { H: 38, T: 0, R: 33, D: 0 });
    });
  }
});

test("V2 API：人格分數只由後端映射，重送同一指令不重複計分", async () => {
  await withApi(acceptance, async api => {
    const { body: game } = await api.create();
    const command = { type: "earlyEvent", id: "day1", choice: "acceptRules" };
    assertListed(game, command);
    assert.equal(game.revision, 0);
    assert.deepEqual(Object.values(game.state.personality.scores), Array(8).fill(0));
    assert.deepEqual(game.state.personality.history, []);
    assert.deepEqual((await api.get(game.id)).body, game);
    assert.deepEqual((await api.get(game.id)).body, game);
    const first = await api.send(game.id, { revision: 0, commandId: "e1", command });
    const again = await api.send(game.id, { revision: 1, commandId: "e1", command });
    assert.equal(again.body.replayed, true);
    assert.deepEqual(again.body.state.personality.scores, first.body.state.personality.scores);
    assert.deepEqual(first.body.state.personality.scores, { E: 0, I: 1, S: 1, N: 0, T: 0, F: 1, J: 1, P: 0 });
    assert.deepEqual(first.body.state.personality.history.map((entry: { commandId: string }) => entry.commandId), ["e1"]);
  });
});

test("V2 API：嚴格報告規則下第 21 天必須用完 AP 才能結夜", async () => {
  await withApi(acceptance, async api => {
    const player = await reachFinalDay(api, dawnGateRoute);
    const before = player.view;
    const settleNight = { type: "settleNight" };
    assert.equal(before.state.day, 21);
    assert.equal(before.state.ap, 5);
    assert.deepEqual((await api.get(before.id)).body, before);

    const early = await api.send(before.id, { revision: before.revision, commandId: "final-night", command: settleNight });
    assert.equal(early.status, 409, JSON.stringify({
      advertised: before.availableCommands.some(option => option.type === "settleNight"),
      ap: early.body.state?.ap, nightSettled: early.body.state?.nightSettled
    }));
    assert.equal(early.body.error, "command_rejected");
    assert.match(early.body.message, /尚有 AP/);
    assert.ok(!before.availableCommands.some(option => option.type === "settleNight" || option.type === "submitReport"));
    assert.deepEqual((await api.get(before.id)).body, before);

    for (const step of dawnGateRoute.days[21] ?? []) {
      for (const command of clientCommands(step)) await player.command(command);
    }
    assert.equal(player.view.state.ap, 0);
    assertListed(player.view, settleNight);

    // The rejected ID was not recorded. Reuse it for the same command at the new revision.
    const settled = await api.send(before.id, { revision: player.view.revision, commandId: "final-night", command: settleNight });
    assert.equal(settled.status, 200);
    assert.equal(settled.body.revision, player.view.revision + 1);
    assert.equal(settled.body.state.nightSettled, true);
    assert.equal(settled.body.replayed, undefined);
    player.view = settled.body;
    await player.command({ type: "submitReport" });
    assert.equal(player.view.state.finalReport.ending, "06_dawn_gate");
    assert.deepEqual(player.view.availableCommands, []);
  });
});

test("V2 API：允許保留 AP 提交或略過第 21 天夜間的候選行為維持不變", async () => {
  await withApi({
    ...acceptance,
    candidates: { ...acceptance.candidates, report: { ...acceptance.candidates.report, requireEmptyAP: false } }
  }, async api => {
    const player = await reachFinalDay(api, dawnGateRoute);
    assert.equal(player.view.state.ap, 5);
    await player.command({ type: "settleNight" });
    assert.equal(player.view.state.nightSettled, true);
    assert.equal(player.view.state.ap, 5);
    await player.command({ type: "submitReport" });
    assert.ok(player.view.state.finalReport.ending);
  });

  await withApi({
    ...acceptance,
    candidates: { ...acceptance.candidates, schedule: { ...acceptance.candidates.schedule, day21Night: "skip" } }
  }, async api => {
    const player = await reachFinalDay(api, dawnGateRoute);
    for (const step of dawnGateRoute.days[21] ?? []) {
      for (const command of clientCommands(step)) await player.command(command);
    }
    const { id, revision, availableCommands, state } = player.view;
    assert.equal(state.ap, 0);
    assert.ok(!availableCommands.some(command => command.type === "settleNight"));
    const rejected = await api.send(id, { revision, commandId: "skip-night", command: { type: "settleNight" } });
    assert.equal(rejected.status, 409);
    assert.match(rejected.body.message, /略過第 21 天/);
    assert.deepEqual((await api.get(id)).body, player.view);
    await player.command({ type: "submitReport" });
    assert.equal(player.view.state.nightSettled, false);
    assert.ok(player.view.state.finalReport.ending);
  });
});

test("V2 API：報告提交後鎖定，後續指令被拒，重送提交不改變狀態", async () => {
  await withApi(acceptance, async api => {
    const player = await playOverHttp(api, dawnGateRoute);
    const { id, revision } = player.view;
    const late = await api.send(id, { revision, commandId: "late", command: { type: "action", id: "coPlan", patientId: "A" } });
    assert.equal(late.status, 409);
    assert.match(late.body.message, /報告已提交/);
    const resubmit = await api.send(id, { revision, commandId: "report-again", command: { type: "submitReport" } });
    assert.equal(resubmit.status, 200);
    assert.equal(resubmit.body.changed, false);
    assert.equal(resubmit.body.revision, revision);
    assert.deepEqual((await api.get(id)).body, player.view);
  });
});

test("V2 API：未設定候選設定檔時回傳 503，並有遊戲數量上限", async () => {
  await withApi(undefined, async api => {
    assert.deepEqual(await api.create(), { status: 503, body: { error: "v2_unconfigured" } });
    assert.deepEqual(await api.get("x"), { status: 503, body: { error: "v2_unconfigured" } });
  });
  await withApi({ ...acceptance, maxGames: 2 }, async api => {
    assert.equal((await api.create()).status, 201);
    assert.equal((await api.create()).status, 201);
    assert.deepEqual(await api.create(), { status: 503, body: { error: "session_limit" } });
  });
});

test("V2 API 劇情契約：序章至第 2 天同日順序、巴士轉場、選後演出、兩種夜間結果與重送一致", async () => {
  const story = loadV2Story(fileURLToPath(new URL("../../stories/v2-prologue-day02.json", import.meta.url)));
  await withApi({ ...acceptance, story }, async api => {
    const created = await api.create();
    assert.equal(created.status, 201);
    // 同日順序：畫面只先露出序章，但 acceptance 引擎規則未改動（availableCommands 仍含 day1）。
    assert.deepEqual(created.body.story.events.map((e: { id: string }) => e.id), ["prologue"]);
    assert.equal(created.body.story.presentation.id, "rev-0:initial");
    assertListed(created.body, { type: "earlyEvent", id: "day1", choice: "acceptRules" });

    // 選序章 -> 巴士轉場 -> 露出 day1；重送同一 commandId 回傳完全一致的 presentation.id 且不重複計分。
    const p1 = await api.send(created.body.id, {
      revision: 0, commandId: "pro-1", command: { type: "earlyEvent", id: "prologue", choice: "keepTape" }
    });
    assert.equal(p1.status, 200);
    assert.equal(p1.body.story.presentation.id, "rev-1:pro-1");
    assert.deepEqual(p1.body.story.presentation.beats[0].scenes.map((s: { id: string }) => s.id), ["busTransition"]);
    assert.deepEqual(p1.body.story.events.map((e: { id: string }) => e.id), ["day1"]);

    const replay = await api.send(created.body.id, {
      revision: 0, commandId: "pro-1", command: { type: "earlyEvent", id: "prologue", choice: "keepTape" }
    });
    assert.equal(replay.body.replayed, true);
    assert.deepEqual(replay.body.story, p1.body.story);
    assert.deepEqual((await api.get(created.body.id)).body.story, p1.body.story);

    // 第 2 天兩種夜間結果：coPlan -> askedForHelp；inspect -> nurseIntervened（settleNight 後再 advanceDay 不重複觸發）。
    const playerA = new Player(api, p1.body);
    await playerA.command({ type: "earlyEvent", id: "day1", choice: "acceptRules" });
    for (let i = 0; i < 5; i++) await playerA.command({ type: "action", id: "coPlan", patientId: "A" });
    await playerA.command({ type: "advanceDay" });
    assert.ok(playerA.view.state.day === 2);
    await playerA.command({ type: "earlyEvent", id: "day2", choice: "coPlan" });
    for (let i = 0; i < 4; i++) await playerA.command({ type: "action", id: "coPlan", patientId: "A" });
    await playerA.command({ type: "advanceDay" });
    const storyA = (playerA.view as unknown as { story: { presentation: { outcomeEventIds: string[]; beats: { sourceId: string }[] } } }).story;
    assert.ok(storyA.presentation.outcomeEventIds.includes("night_day2_askedForHelp"));
    assert.ok(storyA.presentation.beats.some(beat => beat.sourceId === "night_day2_askedForHelp"));

    const playerB = new Player(api, (await api.create()).body);
    await playerB.command({ type: "earlyEvent", id: "prologue", choice: "photoOnly" });
    await playerB.command({ type: "earlyEvent", id: "day1", choice: "acceptRules" });
    for (let i = 0; i < 5; i++) await playerB.command({ type: "action", id: "coPlan", patientId: "A" });
    await playerB.command({ type: "advanceDay" });
    await playerB.command({ type: "earlyEvent", id: "day2", choice: "inspect" });
    for (let i = 0; i < 4; i++) await playerB.command({ type: "action", id: "coPlan", patientId: "A" });
    await playerB.command({ type: "settleNight" });
    const settledStory = (playerB.view as unknown as {
      story: { presentation: { outcomeEventIds: string[]; beats: { sourceId: string }[] }; presentations: { id: string; outcomeEventIds: string[] }[] };
    }).story;
    assert.ok(settledStory.presentation.outcomeEventIds.includes("night_day2_nurseIntervened"));
    assert.ok(settledStory.presentation.beats.some(beat => beat.sourceId === "night_day2_nurseIntervened"));
    assert.ok(settledStory.presentations.some(item => item.outcomeEventIds.includes("night_day2_nurseIntervened")));
    await playerB.command({ type: "advanceDay" });
    const afterAdvance = (playerB.view as unknown as {
      story: { presentation: { outcomeEventIds: string[] }; presentations: { id: string; outcomeEventIds: string[] }[] };
    }).story;
    assert.deepEqual(afterAdvance.presentation.outcomeEventIds, []);
    assert.ok(afterAdvance.presentations.some(item => item.outcomeEventIds.includes("night_day2_nurseIntervened")));
  });
});

test("V2 API 劇情契約 P1 回歸：後續無演出或連續指令不覆蓋未播演出，冪等重送不重複新增", async () => {
  const story = loadV2Story(fileURLToPath(new URL("../../stories/v2-prologue-day02.json", import.meta.url)));
  await withApi({ ...acceptance, story }, async api => {
    const created = await api.create();
    const id = created.body.id as string;

    // 1. 選序章產生巴士轉場 (rev 1)，再用冪等重送確認不重複新增
    const r1 = await api.send(id, {
      revision: 0, commandId: "p1-pro", command: { type: "earlyEvent", id: "prologue", choice: "keepTape" }
    });
    assert.equal(r1.status, 200);
    assert.deepEqual(r1.body.story.presentations.map((p: { id: string }) => p.id), ["rev-1:p1-pro"]);

    const replay = await api.send(id, {
      revision: 0, commandId: "p1-pro", command: { type: "earlyEvent", id: "prologue", choice: "keepTape" }
    });
    assert.equal(replay.body.replayed, true);
    assert.deepEqual(replay.body.story.presentations.map((p: { id: string }) => p.id), ["rev-1:p1-pro"]);

    // 2. 接著送出無演出指令（coPlan 與 freeDialogue），先前未播的巴士轉場不得遺失
    const r2 = await api.send(id, {
      revision: 1, commandId: "p1-act", command: { type: "action", id: "coPlan", patientId: "A" }
    });
    assert.equal(r2.status, 200);
    assert.deepEqual(r2.body.story.presentation.beats, []);
    assert.deepEqual(r2.body.story.presentations.map((p: { id: string }) => p.id), ["rev-1:p1-pro"]);

    const r3 = await api.send(id, {
      revision: 2, commandId: "p1-free", command: { type: "freeDialogue", patientId: "A" }
    });
    assert.equal(r3.status, 200);
    assert.deepEqual(r3.body.story.presentation.beats, []);
    assert.deepEqual(r3.body.story.presentations.map((p: { id: string }) => p.id), ["rev-1:p1-pro"]);

    // 3. 連續送出第 1 天事件 (rev 4)，再送無演出行動 (rev 5)，確認 GET 依正確順序保留全部未播演出
    const r4 = await api.send(id, {
      revision: 3, commandId: "p1-day1", command: { type: "earlyEvent", id: "day1", choice: "acceptRules" }
    });
    assert.equal(r4.status, 200);
    const r5 = await api.send(id, {
      revision: 4, commandId: "p1-act2", command: { type: "action", id: "coPlan", patientId: "A" }
    });
    assert.equal(r5.status, 200);

    const fetched = await api.get(id);
    assert.equal(fetched.status, 200);
    assert.deepEqual(fetched.body, r5.body);
    assert.deepEqual(
      fetched.body.story.presentations.map((p: { id: string; revision: number; beats: { scenes: { id: string }[] }[] }) => ({
        id: p.id,
        revision: p.revision,
        scenes: p.beats.flatMap(b => b.scenes.map(s => s.id))
      })),
      [
        { id: "rev-1:p1-pro", revision: 1, scenes: ["busTransition"] },
        { id: "rev-4:p1-day1", revision: 4, scenes: ["day1AfterAcceptRules"] }
      ]
    );
  });
});

test("V2 API 劇情契約：七條路線全程驗證第 15 天危機演出與第 21 天六結局＋普通後備＋個人後日談不漏播且不重複", async () => {
  const story = loadV2Story(fileURLToPath(new URL("../../stories/v2-crisis-ending.fixture.json", import.meta.url)));
  await withApi({ ...acceptance, story }, async api => {
    for (const [route, ending] of routes) {
      const player = await playOverHttp(api, route);
      const view = player.view as View & {
        story: {
          events: unknown[];
          presentation: { id: string; outcomeEventIds: string[] };
          presentations: { id: string; revision: number; outcomeEventIds: string[]; beats: { sourceId: string; scenes: { id: string }[] }[] }[];
          ending?: {
            id: string;
            achievementId: string | null;
            presentation: { id: string; scenes: { id: string }[] } | null;
            epilogues: Record<"A" | "B" | "C", { id: string; presentation: { scenes: { id: string }[] } | null }[]>;
          };
        };
      };
      assert.deepEqual(view.availableCommands, [], route.name);
      assert.deepEqual(view.story.events, [], route.name);
      assert.equal(view.story.ending?.id, ending, route.name);
      assert.ok(view.story.ending?.presentation, route.name);
      assert.ok(view.story.presentation.outcomeEventIds.includes(`ending_${ending}`), route.name);
      for (const pid of ["A", "B", "C"] as const) {
        assert.ok(view.story.ending!.epilogues[pid].length > 0, `${route.name}:${pid}`);
        assert.ok(view.story.ending!.epilogues[pid].every(entry => entry.presentation !== null), `${route.name}:${pid}`);
      }

      // 唯一自動播放來源驗證：每個一次性的危機、結局與後日談事件在 story.presentations 恰好出現 1 次
      const beatSourceIds = view.story.presentations.flatMap(item => item.beats.map(beat => beat.sourceId));
      const countOf = (sourceId: string) => beatSourceIds.filter(id => id === sourceId).length;
      assert.equal(countOf("crisis_alarm"), 1, route.name);
      assert.equal(countOf("crisis_begin"), 1, route.name);
      assert.equal(countOf("crisis_motherPlant_ready"), 1, route.name);
      assert.equal(countOf("crisis_complete"), 1, route.name);
      assert.equal(countOf(`ending_${ending}`), 1, route.name);
      assert.equal(beatSourceIds.filter(id => id.startsWith("crisis_rescue_")).length, 3, route.name);
      assert.equal(beatSourceIds.filter(id => /^crisis_motherPlant_(?!ready$)/.test(id)).length, 1, route.name);
      for (const pid of ["A", "B", "C"] as const) {
        for (const entry of view.story.ending!.epilogues[pid]) {
          assert.equal(countOf(`epilogue_${pid}_${entry.id}`), 1, `${route.name}:${pid}:${entry.id}`);
        }
      }

      if (route === symbioticFlowerRoute) {
        assert.equal(countOf("crisis_skill_ISFJ"), 1);
      }
      for (const pid of ["A", "B", "C"] as const) {
        if (view.state.irreversibleInjuries[pid]) {
          assert.equal(countOf(`crisis_injury_${pid}`), 1, `${route.name}:${pid}`);
        }
      }

      // 冪等重送與重新整理不重複新增演出，亦不更動 AP / 人格 / revision
      const resubmit = await api.send(view.id, {
        revision: view.revision, commandId: "resubmit-final", command: { type: "submitReport" }
      });
      assert.equal(resubmit.status, 200);
      assert.equal(resubmit.body.changed, false);
      assert.deepEqual(resubmit.body.story, view.story, route.name);
      assert.deepEqual((await api.get(view.id)).body, view, route.name);
    }
  });
});

test("V2 API 劇情契約：第 15 天危機各階段、冪等重送與重新讀取維持單一不重複演出佇列", async () => {
  const story = loadV2Story(fileURLToPath(new URL("../../stories/v2-crisis-ending.fixture.json", import.meta.url)));
  await withApi({ ...acceptance, story }, async api => {
    const created = await api.create();
    const player = new Player(api, created.body);
    for (let day = 1; day < 15; day++) {
      for (const step of symbioticFlowerRoute.days[day] ?? []) {
        for (const command of clientCommands(step)) await player.command(command);
      }
      await player.command({ type: "advanceDay" });
    }
    assert.equal(player.view.state.day, 15);
    await player.command({ type: "beginCrisis" });
    await player.command({ type: "rescue", patientId: "A", choice: "openWithConsent" });
    // 冪等重送 rescue，確認不重複新增演出
    const replayRescue = await api.send(player.view.id, {
      revision: player.view.revision - 1,
      commandId: `cmd-${(player as unknown as { count: number }).count}`,
      command: { type: "rescue", patientId: "A", choice: "openWithConsent" }
    });
    assert.equal(replayRescue.body.replayed, true);
    assert.deepEqual(replayRescue.body.story, (player.view as unknown as { story: unknown }).story);

    await player.command({ type: "rescue", patientId: "B", choice: "releaseIndependently" });
    await player.command({ type: "rescue", patientId: "C", choice: "returnPhoto" });
    await player.command({ type: "personalitySkill", target: "C" });
    await player.command({ type: "finishRescues" });
    await player.command({ type: "resolveMotherPlant", plan: "shutdown" });

    const fetched = await api.get(player.view.id);
    assert.equal(fetched.status, 200);
    assert.deepEqual(fetched.body, player.view);
    const orderedSources = fetched.body.story!.presentations.flatMap((item: { beats: { sourceId: string }[] }) =>
      item.beats.map(beat => beat.sourceId));
    assert.deepEqual(orderedSources, [
      "crisis_alarm",
      "crisis_begin",
      "crisis_rescue_A_openWithConsent",
      "crisis_rescue_B_releaseIndependently",
      "crisis_rescue_C_returnPhoto",
      "crisis_skill_ISFJ",
      "crisis_motherPlant_ready",
      "crisis_motherPlant_shutdown",
      "crisis_complete"
    ]);
    assert.equal(fetched.body.story!.crisis.stage, "complete");
  });

  // 高 M（轉移療法）＋高 R（wait + shutdown）觸發危機結算永久傷害 crisis_injury_A，確認納入 story.presentations
  await withApi({ ...acceptance, story }, async api => {
    const player = new Player(api, (await api.create()).body);
    for (let day = 1; day < 15; day++) {
      if (day === 4) await player.command({ type: "earlyEvent", id: "day4", choice: "acceptDevice" });
      for (let ap = 0; ap < 5; ap++) {
        await player.command(day >= 4 ? { type: "action", id: "transferTherapy", patientId: "B" } : { type: "action", id: "coPlan", patientId: "B" });
      }
      await player.command({ type: "advanceDay" });
    }
    await player.command({ type: "beginCrisis" });
    await player.command({ type: "rescue", patientId: "A", choice: "wait" });
    await player.command({ type: "rescue", patientId: "B", choice: "acceptClinging" });
    await player.command({ type: "rescue", patientId: "C", choice: "accompany" });
    await player.command({ type: "finishRescues" });
    await player.command({ type: "resolveMotherPlant", plan: "shutdown" });
    assert.equal(player.view.state.irreversibleInjuries.A, true);
    const ids = player.view.story!.presentations.flatMap((p: { beats: { sourceId: string }[] }) => p.beats.map(b => b.sourceId));
    assert.equal(ids.filter((id: string) => id === "crisis_injury_A").length, 1);
  });
});

test("V2 API 正式累積劇情 v2-story.json：序章至第 7 天主分支、延遲後果、證據、共振／警報與檔案室限制", async () => {
  const story = loadV2Story(fileURLToPath(new URL("../../stories/v2-story.json", import.meta.url)));

  // 路線 A：保留錄影帶 E1 -> 守約 -> 協商病歷 -> 赤野 T>=25 透露妹妹 -> 第 6 天獨立練習 -> 第 7 天記下編號 E2
  await withApi({ ...acceptance, story }, async api => {
    const player = new Player(api, (await api.create()).body);
    assert.deepEqual(player.view.story!.events.map((e: { id: string }) => e.id), ["prologue"]);
    await player.command({ type: "earlyEvent", id: "prologue", choice: "keepTape" });
    assert.deepEqual(player.view.story!.events.map((e: { id: string }) => e.id), ["day1"]);
    await player.command({ type: "earlyEvent", id: "day1", choice: "acceptRules" });
    for (let i = 0; i < 5; i++) await player.command({ type: "action", id: "coPlan", patientId: "A" });
    await player.command({ type: "advanceDay" });

    // Day 2: 累積 C.T 並完成 day2/coPlan
    await player.command({ type: "earlyEvent", id: "day2", choice: "coPlan" });
    for (let i = 0; i < 4; i++) await player.command({ type: "action", id: "gentleCompanion", patientId: "C" });
    await player.command({ type: "advanceDay" });

    // Day 3: 約定下次見面
    assert.deepEqual(player.view.story!.events.map((e: { id: string }) => e.id), ["day3"]);
    await player.command({ type: "earlyEvent", id: "day3", choice: "promise" });
    assert.deepEqual(player.view.story!.presentation.beats[0].scenes.map((s: { id: string }) => s.id), ["day3AfterPromise"]);
    for (let i = 0; i < 4; i++) await player.command({ type: "action", id: "gentleCompanion", patientId: "C" });
    await player.command({ type: "advanceDay" });

    // Day 4: 協商病歷（消耗 1 AP 並解鎖專業治療）+ 探訪 B 守約
    assert.deepEqual(player.view.story!.events.map((e: { id: string }) => e.id), ["day4"]);
    await player.command({ type: "earlyEvent", id: "day4", choice: "negotiateRecords" });
    assert.equal(player.view.state.earlyEvents.hasRecords, true);
    assert.equal(player.view.state.ap, 4);
    await player.command({ type: "action", id: "coPlan", patientId: "B" });
    for (let i = 0; i < 3; i++) await player.command({ type: "action", id: "gentleCompanion", patientId: "C" });
    await player.command({ type: "advanceDay" });
    assert.ok(player.view.story!.presentation.outcomeEventIds.includes("night_day4_promise_kept"));

    // Day 5: 赤野 T>=25，詢問照片觸發 day5_sisterDisclosed（不觸發 day5_needsTrustFollowup）
    assert.ok(player.view.state.patients.C.T >= 25);
    assert.deepEqual(player.view.story!.events.map((e: { id: string }) => e.id), ["day5"]);
    await player.command({ type: "earlyEvent", id: "day5", choice: "askPhoto" });
    assert.deepEqual(player.view.story!.presentation.outcomeEventIds, ["day5_sisterDisclosed"]);
    assert.deepEqual(
      player.view.story!.presentation.beats.map((b: { sourceId: string }) => b.sourceId),
      ["day5/askPhoto", "day5_sisterDisclosed"]
    );
    for (let i = 0; i < 4; i++) await player.command({ type: "action", id: "coPlan", patientId: "A" });
    await player.command({ type: "advanceDay" });

    // Day 6: 安排獨立練習
    assert.deepEqual(player.view.story!.events.map((e: { id: string }) => e.id), ["day6"]);
    await player.command({ type: "earlyEvent", id: "day6", choice: "practice" });
    assert.equal(player.view.state.earlyEvents.practicedIndependence, true);
    for (let i = 0; i < 4; i++) await player.command({ type: "action", id: "coPlan", patientId: "B" });
    await player.command({ type: "advanceDay" });

    // Day 7: 已有 E1，僅露出 day7（不含 backupE1），記下編號得 E2；冪等重送不重複新增演出
    assert.deepEqual(player.view.story!.events.map((e: { id: string }) => e.id), ["day7"]);
    assert.deepEqual(
      player.view.story!.events[0].options.map((o: { id: string }) => o.id),
      ["returnRecord", "noteCode", "showTape"]
    );
    const cmdIdBefore = `cmd-${(player as unknown as { count: number }).count + 1}`;
    const revBefore = player.view.revision;
    await player.command({ type: "earlyEvent", id: "day7", choice: "noteCode" });
    assert.equal(player.view.state.evidence.E2, true);
    assert.equal(player.view.state.W, 1);

    const replay = await api.send(player.view.id, {
      revision: revBefore, commandId: cmdIdBefore, command: { type: "earlyEvent", id: "day7", choice: "noteCode" }
    });
    assert.equal(replay.body.replayed, true);
    assert.deepEqual(replay.body.story, player.view.story);
    assert.deepEqual((await api.get(player.view.id)).body.story, player.view.story);

    const allBeatIds = player.view.story!.presentations.map((p: { id: string }) => p.id);
    assert.equal(new Set(allBeatIds).size, allBeatIds.length);
  });

  // 路線 B：只帶照片（無 E1）-> 失約 + 接受設備轉移觸發夜間共振 -> 赤野 T<25 追問失敗 + R>=80 警報 -> 第 7 天補 E1 後解鎖出示錄影帶
  await withApi({ ...acceptance, story }, async api => {
    const player = new Player(api, (await api.create()).body);
    await player.command({ type: "earlyEvent", id: "prologue", choice: "photoOnly" });
    await player.command({ type: "earlyEvent", id: "day1", choice: "askNurse" });
    for (let i = 0; i < 5; i++) await player.command({ type: "action", id: "coPlan", patientId: "A" });
    await player.command({ type: "advanceDay" });

    await player.command({ type: "earlyEvent", id: "day2", choice: "inspect" });
    for (let i = 0; i < 4; i++) await player.command({ type: "action", id: "coPlan", patientId: "A" });
    await player.command({ type: "advanceDay" });

    await player.command({ type: "earlyEvent", id: "day3", choice: "promise" });
    for (let i = 0; i < 4; i++) await player.command({ type: "action", id: "coPlan", patientId: "A" });
    await player.command({ type: "advanceDay" });

    // Day 4: acceptDevice + 3 次轉移療法使 M = 65 (>=60) 觸發 night_resonance，且不探訪 B 觸發失約
    await player.command({ type: "earlyEvent", id: "day4", choice: "acceptDevice" });
    for (let i = 0; i < 3; i++) await player.command({ type: "action", id: "transferTherapy", patientId: "A" });
    for (let i = 0; i < 2; i++) await player.command({ type: "action", id: "coPlan", patientId: "A" });
    await player.command({ type: "advanceDay" });
    assert.ok(player.view.story!.presentation.outcomeEventIds.includes("night_day4_promise_missed"));
    assert.ok(player.view.story!.presentation.outcomeEventIds.includes("night_resonance"));

    // Day 5: 赤野 T<25 詢問照片觸發 day5_needsTrustFollowup（不透露妹妹）
    assert.ok(player.view.state.patients.C.T < 25);
    await player.command({ type: "earlyEvent", id: "day5", choice: "askPhoto" });
    assert.deepEqual(player.view.story!.presentation.outcomeEventIds, ["day5_needsTrustFollowup"]);
    for (let i = 0; i < 4; i++) await player.command({ type: "action", id: "coPlan", patientId: "A" });
    await player.command({ type: "advanceDay" });
    assert.equal(player.view.state.patients.C.R, 77);

    // Day 6: 未探訪 C，結夜後 R 達 90 (>=80) 觸發 night_alarm_C
    await player.command({ type: "earlyEvent", id: "day6", choice: "readTogether" });
    for (let i = 0; i < 4; i++) await player.command({ type: "action", id: "coPlan", patientId: "A" });
    await player.command({ type: "advanceDay" });
    assert.ok(player.view.story!.presentation.outcomeEventIds.includes("night_alarm_C"));

    // Day 7: 缺 E1 時同時露出 day7（不含 showTape）與 backupE1；補 E1 後解鎖 showTape
    assert.deepEqual(player.view.story!.events.map((e: { id: string }) => e.id), ["day7", "backupE1"]);
    const day7Before = player.view.story!.events.find((e: { id: string }) => e.id === "day7");
    assert.deepEqual(day7Before.options.map((o: { id: string }) => o.id), ["returnRecord", "noteCode"]);

    await player.command({ type: "earlyEvent", id: "backupE1", choice: "backup" });
    assert.equal(player.view.state.evidence.E1, true);
    assert.deepEqual(player.view.story!.events.map((e: { id: string }) => e.id), ["day7"]);
    assert.deepEqual(
      player.view.story!.events[0].options.map((o: { id: string }) => o.id),
      ["returnRecord", "noteCode", "showTape"]
    );
    await player.command({ type: "earlyEvent", id: "day7", choice: "showTape" });
    assert.equal(player.view.state.earlyEvents.tapeExplanationHeard, true);
    assert.equal(player.view.state.W, 2);
  });

  // 路線 C：第 7 天 W>=3 時無陪同不提前暴露檔案室事件，有葉眠陪同才露出
  for (const escorted of [false, true]) {
    await withApi({
      ...acceptance,
      story,
      forcedPruningViolation: () => true,
      archiveEscort: () => escorted
    }, async api => {
      const player = new Player(api, (await api.create()).body);
      await player.command({ type: "earlyEvent", id: "prologue", choice: "photoOnly" });
      await player.command({ type: "earlyEvent", id: "day1", choice: "askWestWing" }); // W=1
      for (let i = 0; i < 4; i++) await player.command({ type: "action", id: "coPlan", patientId: "A" });
      await player.command({ type: "advanceDay" });
      for (let day = 2; day <= 6; day++) {
        if (day === 4) await player.command({ type: "earlyEvent", id: "day4", choice: "refuseDevice" }); // W=2
        if (day === 5) await player.command({ type: "action", id: "forcedPruning", patientId: "A" }); // W=3
        while (player.view.state.ap > 0) await player.command({ type: "action", id: "coPlan", patientId: "A" });
        await player.command({ type: "advanceDay" });
      }
      assert.equal(player.view.state.day, 7);
      assert.equal(player.view.state.W, 3);
      assert.deepEqual(
        player.view.story!.events.map((e: { id: string }) => e.id),
        escorted ? ["day7", "backupE1"] : ["archiveEscort"]
      );
    });
  }
});

test("V2 正式設定：序章限制、西翼入口、葉眠陪同及第 12 天協助差分", async () => {
  const story = loadV2Story(fileURLToPath(new URL("../../stories/v2-story.json", import.meta.url)));
  await withApi({ profile: "acceptance", candidates: V2_ACCEPTANCE_CANDIDATES, story }, async api => {
    const kept = new Player(api, (await api.create()).body);
    await kept.command({ type: "earlyEvent", id: "prologue", choice: "keepTape" });
    assert.equal(kept.view.state.evidence.E1, true);
    assert.equal(kept.view.state.W, 0);
    assert.equal(kept.view.state.earlyEvents.tapeExposed, false);
    const exposure = await api.send(kept.view.id, {
      revision: kept.view.revision, commandId: "fake-exposure", command: { type: "exposePrologueTape" }
    });
    assert.equal(exposure.status, 400);

    const player = new Player(api, (await api.create()).body);
    await player.command({ type: "earlyEvent", id: "prologue", choice: "sendCopy" });
    assert.equal(player.view.state.evidence.E1, false);
    assert.equal(player.view.state.earlyEvents.externalBackupBooked, true);
    assert.equal(player.view.state.earlyEvents.earlyArchiveRestriction, true);
    assert.equal(player.view.story!.presentation.beats[0].scenes.at(-1).id, "prologueArchiveRestriction");
    await player.command({ type: "earlyEvent", id: "day1", choice: "askWestWing" });
    assert.equal(player.view.state.earlyEvents.westWingInquiry, true);
    assert.equal(player.view.state.W, 1);
    assert.equal(player.view.story!.presentation.beats[0].scenes[0].id, "day1AfterAskWestWing");
    const escort = { type: "earlyEvent", id: "archiveEscort", choice: "request" };
    const backup = { type: "earlyEvent", id: "backupE1", choice: "backup" };
    const eventIds = () => player.view.story!.events.map((event: { id: string }) => event.id);
    for (let day = 1; day <= 12; day++) {
      if (day === 4) await player.command({ type: "earlyEvent", id: "day4", choice: "refuseDevice" });
      if (day === 7) {
        assert.equal(player.view.state.W, 2);
        assert.deepEqual(eventIds(), ["day7", "backupE1"]);
        await player.command({ type: "earlyEvent", id: "day7", choice: "noteCode" });
        assert.equal(player.view.state.W, 3);
        assert.deepEqual(eventIds(), ["archiveEscort"]);
        const denied = await api.send(player.view.id, { revision: player.view.revision, commandId: "alone", command: backup });
        assert.equal(denied.status, 409);
        assert.match(denied.body.message, /需要葉眠陪同/);
        const ap = player.view.state.ap;
        await player.command(escort);
        assert.equal(player.view.state.ap, ap);
        assert.equal(player.view.story!.presentation.beats[0].scenes[0].id, "day7EscortGranted");
        assert.deepEqual(eventIds(), ["backupE1"]);
        await player.command(backup);
        assert.equal(player.view.state.ap, ap - 1);
        assert.equal(player.view.state.evidence.E1, true);
        assert.equal(player.view.state.evidence.E2, true);
      }
      if (day === 12) {
        const before = player.view.state;
        await player.command({ type: "midEvent", id: "day12", choice: "deferToDirector" });
        assert.equal(player.view.state.W, before.W - 2);
        assert.equal(player.view.state.ap, before.ap);
        assert.equal(player.view.state.midEvents.nurseAssistance, false);
        assert.equal(player.view.state.midEvents.basementKey, false);
        assert.equal(player.view.story!.presentation.beats[0].scenes[0].id, "day12AfterDeferToDirector");
        assertListed(player.view, { type: "freeDialogue", patientId: "A" });
        assertListed(player.view, { type: "action", id: "coPlan", patientId: "A" });
        break;
      }
      while (player.view.state.ap > 0) await player.command({ type: "action", id: "coPlan", patientId: "A" });
      await player.command({ type: "advanceDay" });
    }
  });
});

test("V2 API 正式累積劇情 v2-story.json：第 8～14 天核心取得、信任不足、證據、L、地下室限制與危機準備", async () => {
  const story = loadV2Story(fileURLToPath(new URL("../../stories/v2-story.json", import.meta.url)));
  const storyEvents = (player: Player) => player.view.story!.events as Array<{ id: string; options: { id: string }[] }>;
  const spendRemainingAp = async (player: Player, patientId: "A" | "B" | "C" = "A") => {
    while (player.view.state.ap > 0) {
      await player.command({ type: "action", id: "coPlan", patientId });
    }
  };

  // 路線 1：第 8～10 天取得核心 K1–K3 -> 第 11 天追查電源 E3 -> 第 12 天公開作證 L -> 第 13 天備份 E4 -> 第 14 天隔離設備與預約外援
  await withApi({ ...acceptance, story }, async api => {
    const player = new Player(api, (await api.create()).body);
    await player.command({ type: "earlyEvent", id: "prologue", choice: "keepTape" }); // E1=true
    await player.command({ type: "earlyEvent", id: "day1", choice: "acceptRules" });
    for (let i = 0; i < 3; i++) await player.command({ type: "action", id: "listenMemory", patientId: "A" });
    for (let i = 0; i < 2; i++) await player.command({ type: "action", id: "listenMemory", patientId: "C" });
    await player.command({ type: "advanceDay" }); // Day 2: A.T=46, B.T=27, C.T=29

    await player.command({ type: "earlyEvent", id: "day2", choice: "coPlan" });
    for (let i = 0; i < 2; i++) await player.command({ type: "action", id: "listenMemory", patientId: "B" });
    for (let i = 0; i < 2; i++) await player.command({ type: "action", id: "listenMemory", patientId: "C" });
    await player.command({ type: "advanceDay" }); // Day 3: A.T=53, B.T=51, C.T=53

    await player.command({ type: "earlyEvent", id: "day3", choice: "promise" });
    await player.command({ type: "action", id: "coPlan", patientId: "A" });
    await player.command({ type: "action", id: "coPlan", patientId: "C" });
    await spendRemainingAp(player, "A");
    await player.command({ type: "advanceDay" }); // Day 4

    await player.command({ type: "earlyEvent", id: "day4", choice: "negotiateRecords" });
    await player.command({ type: "action", id: "coPlan", patientId: "B" });
    await player.command({ type: "action", id: "coPlan", patientId: "A" });
    await spendRemainingAp(player, "C");
    await player.command({ type: "advanceDay" }); // Day 5

    await player.command({ type: "earlyEvent", id: "day5", choice: "askPhoto" });
    assert.equal(player.view.state.earlyEvents.sisterDisclosed, true);
    await player.command({ type: "action", id: "coPlan", patientId: "A" });
    await player.command({ type: "action", id: "coPlan", patientId: "B" });
    await spendRemainingAp(player, "C");
    await player.command({ type: "advanceDay" }); // Day 6

    await player.command({ type: "earlyEvent", id: "day6", choice: "practice" });
    assert.equal(player.view.state.earlyEvents.practicedIndependence, true);
    await player.command({ type: "action", id: "coPlan", patientId: "A" });
    await spendRemainingAp(player, "C");
    await player.command({ type: "advanceDay" }); // Day 7

    await player.command({ type: "earlyEvent", id: "day7", choice: "noteCode" }); // E2=true, W=1
    await player.command({ type: "action", id: "coPlan", patientId: "B" });
    await player.command({ type: "action", id: "coPlan", patientId: "C" });
    await spendRemainingAp(player, "A");
    await player.command({ type: "advanceDay" }); // Day 8

    // Day 8: K1 自主公開
    assert.equal(player.view.state.day, 8);
    assert.deepEqual(storyEvents(player).map(e => e.id), ["day8"]);
    assert.deepEqual(
      storyEvents(player)[0].options.map(o => o.id),
      ["chooseDisclosure", "keepSecret", "forget"]
    );
    await player.command({ type: "midEvent", id: "day8", choice: "chooseDisclosure" });
    assert.equal(player.view.state.cores.K1, true);
    assert.deepEqual(player.view.story!.presentation.beats[0].scenes.map((s: { id: string }) => s.id), ["day8AfterChooseDisclosure"]);
    assert.deepEqual(storyEvents(player), []);
    await player.command({ type: "action", id: "coPlan", patientId: "B" });
    await player.command({ type: "action", id: "coPlan", patientId: "C" });
    await spendRemainingAp(player, "A");
    await player.command({ type: "advanceDay" }); // Day 9

    // Day 9: 獨處任務取得 K2
    assert.equal(player.view.state.day, 9);
    assert.deepEqual(storyEvents(player).map(e => e.id), ["day9"]);
    await player.command({ type: "midEvent", id: "day9", choice: "alone" });
    assert.equal(player.view.state.cores.K2, true);
    assert.deepEqual(player.view.story!.presentation.beats[0].scenes.map((s: { id: string }) => s.id), ["day9AfterAlone"]);
    assert.deepEqual(storyEvents(player), []);
    await player.command({ type: "action", id: "coPlan", patientId: "A" });
    await player.command({ type: "action", id: "coPlan", patientId: "C" });
    await spendRemainingAp(player, "B");
    await player.command({ type: "advanceDay" }); // Day 10

    // Day 10: 聆聽並寫道別信取得 K3
    assert.equal(player.view.state.day, 10);
    assert.deepEqual(storyEvents(player).map(e => e.id), ["day10"]);
    await player.command({ type: "midEvent", id: "day10", choice: "writeLetter" });
    assert.equal(player.view.state.cores.K3, true);
    assert.deepEqual(player.view.story!.presentation.beats[0].scenes.map((s: { id: string }) => s.id), ["day10AfterWriteLetter"]);
    assert.deepEqual(storyEvents(player), []);
    await player.command({ type: "action", id: "coPlan", patientId: "A" });
    await player.command({ type: "action", id: "coPlan", patientId: "B" });
    await spendRemainingAp(player, "C");
    await player.command({ type: "advanceDay" }); // Day 11

    // Day 11: 追查電源取得 E3 設備圖
    assert.equal(player.view.state.day, 11);
    assert.deepEqual(storyEvents(player).map(e => e.id), ["day11"]);
    assert.deepEqual(
      storyEvents(player)[0].options.map(o => o.id),
      ["settlePatientA", "settlePatientB", "settlePatientC", "tracePower", "touchFlower"]
    );
    await player.command({ type: "midEvent", id: "day11", choice: "tracePower" });
    assert.equal(player.view.state.evidence.E3, true);
    assert.deepEqual(player.view.story!.presentation.beats[0].scenes.map((s: { id: string }) => s.id), ["day11AfterTracePower"]);
    await player.command({ type: "action", id: "coPlan", patientId: "A" });
    await player.command({ type: "action", id: "coPlan", patientId: "B" });
    await spendRemainingAp(player, "C");
    await player.command({ type: "advanceDay" }); // Day 12

    // Day 12: 要求公開作證取得 L（0 AP）
    assert.equal(player.view.state.day, 12);
    assert.deepEqual(storyEvents(player).map(e => e.id), ["day12"]);
    await player.command({ type: "midEvent", id: "day12", choice: "askTestimony" });
    assert.equal(player.view.state.midEvents.nurseAssistance, true);
    assert.equal(player.view.state.ap, 5);
    assert.deepEqual(player.view.story!.presentation.beats[0].scenes.map((s: { id: string }) => s.id), ["day12AfterAskTestimony"]);
    await player.command({ type: "action", id: "coPlan", patientId: "B" });
    await player.command({ type: "action", id: "coPlan", patientId: "C" });
    await spendRemainingAp(player, "A");
    await player.command({ type: "advanceDay" }); // Day 13

    // Day 13: W<3 且已有 E3，僅露出 day13（不含 backupE3），備份母株紀錄取得 E4
    assert.equal(player.view.state.day, 13);
    assert.deepEqual(storyEvents(player).map(e => e.id), ["day13"]);
    await player.command({ type: "midEvent", id: "day13", choice: "backupE4" });
    assert.equal(player.view.state.evidence.E4, true);
    assert.equal(player.view.state.W, 2);
    assert.deepEqual(player.view.story!.presentation.beats[0].scenes.map((s: { id: string }) => s.id), ["day13AfterBackupE4"]);
    await player.command({ type: "action", id: "coPlan", patientId: "B" });
    await player.command({ type: "action", id: "coPlan", patientId: "C" });
    await spendRemainingAp(player, "A");
    await player.command({ type: "advanceDay" }); // Day 14

    // Day 14: 已有 K1–K3、E1–E4 + L，露出準備隔離設備與預約外援；驗證冪等重送與演出歷史不重複
    assert.equal(player.view.state.day, 14);
    assert.deepEqual(storyEvents(player).map(e => e.id), ["day14"]);
    assert.deepEqual(
      storyEvents(player)[0].options.map(o => o.id),
      ["prepareIsolation", "bookBackup"]
    );
    await player.command({ type: "midEvent", id: "prepareIsolation" });
    assert.equal(player.view.state.midEvents.isolationReady, true);
    assert.deepEqual(player.view.story!.presentation.beats[0].scenes.map((s: { id: string }) => s.id), ["day14AfterPrepareIsolation"]);

    const cmdIdBefore = `cmd-${(player as unknown as { count: number }).count + 1}`;
    const revBefore = player.view.revision;
    await player.command({ type: "midEvent", id: "bookBackup" });
    assert.equal(player.view.state.midEvents.externalBackupBooked, true);
    assert.deepEqual(player.view.story!.presentation.beats[0].scenes.map((s: { id: string }) => s.id), ["day14AfterBookBackup"]);
    assert.deepEqual(player.view.story!.events, []);

    const replay = await api.send(player.view.id, {
      revision: revBefore, commandId: cmdIdBefore, command: { type: "midEvent", id: "bookBackup" }
    });
    assert.equal(replay.body.replayed, true);
    assert.deepEqual(replay.body.story, player.view.story);
    assert.deepEqual((await api.get(player.view.id)).body.story, player.view.story);
    const allBeatIds = player.view.story!.presentations.map((p: { id: string }) => p.id);
    assert.equal(new Set(allBeatIds).size, allBeatIds.length);

    await spendRemainingAp(player, "A");
    await player.command({ type: "advanceDay" }); // Day 15
    assert.equal(player.view.state.day, 15);
    assert.equal(player.view.state.midEvents.isolationReady, true);
    assert.equal(player.view.state.midEvents.externalBackupBooked, true);
  });

  // 路線 2：信任不足隱藏核心選項、needsTrustFollowup 封鎖 day10 與第 9/10/14 天補核心、第 11 天童年閃回、第 12 天無證據隱藏作證、第 13 天補 E3 與身世資訊
  await withApi({ ...acceptance, story }, async api => {
    const player = new Player(api, (await api.create()).body);
    await player.command({ type: "earlyEvent", id: "prologue", choice: "photoOnly" });
    await player.command({ type: "earlyEvent", id: "day1", choice: "acceptRules" });
    for (let i = 0; i < 5; i++) await player.command({ type: "action", id: "rationalAnalysis", patientId: "A" });
    await player.command({ type: "advanceDay" }); // Day 2

    await player.command({ type: "earlyEvent", id: "day2", choice: "inspect" });
    for (let i = 0; i < 4; i++) await player.command({ type: "action", id: "rationalAnalysis", patientId: "A" });
    await player.command({ type: "advanceDay" }); // Day 3

    await player.command({ type: "earlyEvent", id: "day3", choice: "cutVine" });
    for (let i = 0; i < 4; i++) await player.command({ type: "action", id: "rationalAnalysis", patientId: "A" });
    await player.command({ type: "advanceDay" }); // Day 4

    await player.command({ type: "earlyEvent", id: "day4", choice: "negotiateRecords" });
    for (let i = 0; i < 4; i++) await player.command({ type: "action", id: "rationalAnalysis", patientId: "A" });
    await player.command({ type: "advanceDay" }); // Day 5

    await player.command({ type: "earlyEvent", id: "day5", choice: "askPhoto" });
    assert.equal(player.view.state.earlyEvents.needsTrustFollowup, true);
    for (let i = 0; i < 4; i++) await player.command({ type: "action", id: "rationalAnalysis", patientId: "A" });
    await player.command({ type: "advanceDay" }); // Day 6

    await player.command({ type: "earlyEvent", id: "day6", choice: "practice" });
    for (let i = 0; i < 4; i++) await player.command({ type: "action", id: "rationalAnalysis", patientId: "A" });
    await player.command({ type: "advanceDay" }); // Day 7

    await player.command({ type: "earlyEvent", id: "day7", choice: "returnRecord" });
    for (let i = 0; i < 2; i++) await player.command({ type: "action", id: "listenMemory", patientId: "A" });
    for (let i = 0; i < 2; i++) await player.command({ type: "action", id: "rationalAnalysis", patientId: "B" });
    await player.command({ type: "advanceDay" }); // Day 8: A.T=24 (<50), B.T<50, C.T<50

    // Day 8: A.T < 50 隱藏 chooseDisclosure
    assert.equal(player.view.state.day, 8);
    assert.deepEqual(
      player.view.story!.events[0].options.map((o: { id: string }) => o.id),
      ["keepSecret", "forget"]
    );
    await player.command({ type: "midEvent", id: "day8", choice: "keepSecret" }); // A.T=39 (<50)
    assert.equal(player.view.state.cores.K1, false);
    for (let i = 0; i < 2; i++) await player.command({ type: "action", id: "listenMemory", patientId: "C" });
    for (let i = 0; i < 2; i++) await player.command({ type: "action", id: "rationalAnalysis", patientId: "B" });
    await player.command({ type: "advanceDay" }); // Day 9: A.T=36, C.T=24

    // Day 9: B.T < 50 選 alone 不得 K2；將 A.T 提升至 >=50 後露出並執行 makeupCoreDay9/makeupK1
    assert.equal(player.view.state.day, 9);
    await player.command({ type: "midEvent", id: "day9", choice: "alone" });
    assert.equal(player.view.state.cores.K2, false);
    assert.deepEqual(storyEvents(player), []);
    for (let i = 0; i < 2; i++) await player.command({ type: "action", id: "listenMemory", patientId: "A" });
    assert.ok(player.view.state.patients.A.T >= 50);
    assert.deepEqual(storyEvents(player).map(e => e.id), ["makeupCoreDay9"]);
    assert.deepEqual(storyEvents(player)[0].options.map(o => o.id), ["makeupK1"]);
    await player.command({ type: "midEvent", id: "makeupCore", core: "K1" });
    assert.equal(player.view.state.cores.K1, true);
    assert.deepEqual(player.view.story!.presentation.beats[0].scenes.map((s: { id: string }) => s.id), ["makeupCoreK1After"]);
    await player.command({ type: "action", id: "listenMemory", patientId: "C" });
    await player.command({ type: "advanceDay" }); // Day 10: C.T=36

    // Day 10: needsTrustFollowup 封鎖 day10；C.T>=50 後露出 makeupCoreK3Day10（僅 makeupK3），不在此日補做留給第 14 天
    assert.equal(player.view.state.day, 10);
    assert.deepEqual(storyEvents(player), []);
    for (let i = 0; i < 2; i++) await player.command({ type: "action", id: "listenMemory", patientId: "C" });
    assert.ok(player.view.state.patients.C.T >= 50);
    assert.deepEqual(storyEvents(player).map(e => e.id), ["makeupCoreK3Day10"]);
    assert.deepEqual(storyEvents(player)[0].options.map(o => o.id), ["makeupK3"]);
    for (let i = 0; i < 3; i++) await player.command({ type: "action", id: "listenMemory", patientId: "B" });
    await player.command({ type: "advanceDay" }); // Day 11: B.T=45

    // Day 11: touchFlower 僅由 outcomes.day11_childhoodFlashback 播出單一段落（不重複播放），M+10
    assert.equal(player.view.state.day, 11);
    const mBeforeTouch = player.view.state.M;
    await player.command({ type: "midEvent", id: "day11", choice: "touchFlower" });
    assert.equal(player.view.state.midEvents.childhoodFlashback, true);
    assert.equal(player.view.state.M, mBeforeTouch + 10);
    assert.deepEqual(player.view.story!.presentation.outcomeEventIds, ["day11_childhoodFlashback"]);
    assert.deepEqual(
      player.view.story!.presentation.beats.map((b: { kind: string; sourceId: string; scenes: { id: string }[] }) => ({
        kind: b.kind, sourceId: b.sourceId, scenes: b.scenes.map(s => s.id)
      })),
      [{ kind: "outcome", sourceId: "day11_childhoodFlashback", scenes: ["day11ChildhoodFlashbackScene"] }]
    );
    await player.command({ type: "action", id: "listenMemory", patientId: "B" });
    for (let i = 0; i < 3; i++) await player.command({ type: "action", id: "gentleCompanion", patientId: "B" });
    await player.command({ type: "advanceDay" }); // Day 12: B.T>=50, C.T>=50

    // Day 12: 無 E1/E2 仍可要求作證；此路線保證匿名取得鑰匙
    assert.equal(player.view.state.day, 12);
    assert.deepEqual(
      storyEvents(player)[0].options.map(o => o.id),
      ["guaranteeAnonymity", "askTestimony", "deferToDirector"]
    );
    await player.command({ type: "midEvent", id: "day12", choice: "guaranteeAnonymity" });
    assert.equal(player.view.state.midEvents.basementKey, true);
    await player.command({ type: "action", id: "coPlan", patientId: "B" });
    await spendRemainingAp(player, "C");
    await player.command({ type: "advanceDay" }); // Day 13

    // Day 13: 補查 E3 + askExplanation 僅由 outcomes.day13_originExplained 播出單一段落
    assert.equal(player.view.state.day, 13);
    assert.deepEqual(
      storyEvents(player).map(e => e.id).filter(id => id === "day13" || id === "backupE3"),
      ["day13", "backupE3"]
    );
    await player.command({ type: "midEvent", id: "backupE3", choice: "backup" });
    assert.equal(player.view.state.evidence.E3, true);
    assert.deepEqual(player.view.story!.presentation.beats[0].scenes.map((s: { id: string }) => s.id), ["day13AfterBackupE3"]);
    await player.command({ type: "midEvent", id: "day13", choice: "askExplanation" });
    assert.equal(player.view.state.midEvents.originExplained, true);
    assert.deepEqual(player.view.story!.presentation.outcomeEventIds, ["day13_originExplained"]);
    assert.deepEqual(
      player.view.story!.presentation.beats.map((b: { kind: string; sourceId: string; scenes: { id: string }[] }) => ({
        kind: b.kind, sourceId: b.sourceId, scenes: b.scenes.map(s => s.id)
      })),
      [{ kind: "outcome", sourceId: "day13_originExplained", scenes: ["day13OriginExplainedScene"] }]
    );
    await player.command({ type: "action", id: "coPlan", patientId: "B" });
    await spendRemainingAp(player, "C");
    await player.command({ type: "advanceDay" }); // Day 14

    // Day 14: 補做 K2、K3 與準備隔離設備（缺 E1/E2/L 隱藏 bookBackup）
    assert.equal(player.view.state.day, 14);
    assert.deepEqual(storyEvents(player).map(e => e.id), ["day14"]);
    assert.deepEqual(
      storyEvents(player)[0].options.map(o => o.id),
      ["makeupK2", "makeupK3", "prepareIsolation"]
    );
    await player.command({ type: "midEvent", id: "makeupCore", core: "K2" });
    await player.command({ type: "midEvent", id: "makeupCore", core: "K3" });
    await player.command({ type: "midEvent", id: "prepareIsolation" });
    assert.equal(player.view.state.cores.K2, true);
    assert.equal(player.view.state.cores.K3, true);
    assert.equal(player.view.state.midEvents.isolationReady, true);
  });

  // 路線 3：地下室限制（3a: W>=3 無鑰匙封鎖；3b: W>=3 持鑰匙進入與 cutRoots 封鎖 E3 補查；3c: day9/stayAllDay 3 AP、day11/settlePatient、deferToDirector 降 W 後 backupE4 再觸發 recheck 封鎖 E3）
  const prepareDaysTo = async (
    player: Player,
    targetDay: number,
    onDay: Record<number, () => Promise<void>>
  ) => {
    while (player.view.state.day < targetDay) {
      await onDay[player.view.state.day]?.();
      await spendRemainingAp(player, "A");
      await player.command({ type: "advanceDay" });
    }
  };

  // 3a: W=3 且無鑰匙時，第 13 天不露出 day13 與 backupE3
  await withApi({ ...acceptance, story, forcedPruningViolation: () => true }, async api => {
    const player = new Player(api, (await api.create()).body);
    await prepareDaysTo(player, 13, {
      1: async () => {
        await player.command({ type: "earlyEvent", id: "prologue", choice: "keepTape" });
        await player.command({ type: "earlyEvent", id: "day1", choice: "askWestWing" }); // W=1
      },
      4: async () => {
        await player.command({ type: "earlyEvent", id: "day4", choice: "refuseDevice" }); // W=2
        await player.command({ type: "action", id: "forcedPruning", patientId: "A" }); // W=3
      },
      12: async () => {
        await player.command({ type: "midEvent", id: "day12", choice: "askTestimony" }); // L=true, basementKey=false
      }
    });
    assert.equal(player.view.state.day, 13);
    assert.equal(player.view.state.W, 3);
    assert.equal(player.view.state.midEvents.basementKey, false);
    assert.deepEqual(
      player.view.story!.events.map((e: { id: string }) => e.id).filter((id: string) => id === "day13" || id === "backupE3"),
      []
    );
  });

  // 3b: W=3 但有鑰匙可進地下室；cutRoots 後依 cutRootsBlocksE3Backup 立即隱藏 backupE3
  await withApi({ ...acceptance, story, forcedPruningViolation: () => true }, async api => {
    const player = new Player(api, (await api.create()).body);
    await prepareDaysTo(player, 13, {
      1: async () => {
        await player.command({ type: "earlyEvent", id: "prologue", choice: "photoOnly" });
        await player.command({ type: "earlyEvent", id: "day1", choice: "askWestWing" }); // W=1
      },
      4: async () => {
        await player.command({ type: "earlyEvent", id: "day4", choice: "refuseDevice" }); // W=2
        await player.command({ type: "action", id: "forcedPruning", patientId: "A" }); // W=3
      },
      12: async () => {
        await player.command({ type: "midEvent", id: "day12", choice: "guaranteeAnonymity" }); // basementKey=true
      }
    });
    assert.equal(player.view.state.day, 13);
    assert.equal(player.view.state.W, 3);
    assert.equal(player.view.state.midEvents.basementKey, true);
    assert.deepEqual(
      player.view.story!.events.map((e: { id: string }) => e.id).filter((id: string) => id === "day13" || id === "backupE3"),
      ["day13", "backupE3"]
    );
    const mBefore = player.view.state.M;
    await player.command({ type: "midEvent", id: "day13", choice: "cutRoots" });
    assert.equal(player.view.state.M, mBefore - 15);
    assert.equal(player.view.story!.events.some((e: { id: string }) => e.id === "backupE3"), false);
  });

  // 3c: stayAllDay 扣 3 AP、settlePatient 指定 B 降 R、deferToDirector 將 W 從 4 降至 2 後於第 13 天先 backupE4 使 W=3 再觸發 recheck 封鎖 backupE3
  await withApi({ ...acceptance, story, forcedPruningViolation: () => true }, async api => {
    const player = new Player(api, (await api.create()).body);
    await prepareDaysTo(player, 12, {
      1: async () => {
        await player.command({ type: "earlyEvent", id: "prologue", choice: "photoOnly" });
        await player.command({ type: "earlyEvent", id: "day1", choice: "askWestWing" }); // W=1
      },
      4: async () => {
        await player.command({ type: "earlyEvent", id: "day4", choice: "refuseDevice" }); // W=2
        await player.command({ type: "action", id: "forcedPruning", patientId: "A" }); // W=3
        await player.command({ type: "action", id: "forcedPruning", patientId: "A" }); // W=4
      },
      9: async () => {
        const dBefore = player.view.state.patients.B.D;
        await player.command({ type: "midEvent", id: "day9", choice: "stayAllDay" });
        assert.equal(player.view.state.ap, 2); // day9AllDayCost=3
        assert.equal(player.view.state.patients.B.D, dBefore + 25);
        assert.deepEqual(player.view.story!.presentation.beats[0].scenes.map((s: { id: string }) => s.id), ["day9AfterStayAllDay"]);
      },
      11: async () => {
        const rBefore = player.view.state.patients.B.R;
        await player.command({ type: "midEvent", id: "day11", choice: "settlePatient", patientId: "B" });
        assert.equal(player.view.state.patients.B.R, rBefore - 15);
        assert.equal(player.view.state.evidence.E3, false);
        assert.deepEqual(player.view.story!.presentation.beats[0].scenes.map((s: { id: string }) => s.id), ["day11AfterSettlePatientB"]);
      }
    });

    assert.equal(player.view.state.day, 12);
    assert.equal(player.view.state.W, 4);
    await player.command({ type: "midEvent", id: "day12", choice: "deferToDirector" });
    assert.equal(player.view.state.W, 2);
    assert.equal(player.view.state.midEvents.basementKey, false);
    assert.deepEqual(player.view.story!.presentation.beats[0].scenes.map((s: { id: string }) => s.id), ["day12AfterDeferToDirector"]);
    await spendRemainingAp(player, "A");
    await player.command({ type: "advanceDay" }); // Day 13

    assert.equal(player.view.state.day, 13);
    assert.deepEqual(
      player.view.story!.events.map((e: { id: string }) => e.id).filter((id: string) => id === "day13" || id === "backupE3"),
      ["day13", "backupE3"]
    );
    await player.command({ type: "midEvent", id: "day13", choice: "backupE4" });
    assert.equal(player.view.state.W, 3);
    assert.equal(player.view.state.evidence.E4, true);
    assert.equal(player.view.story!.events.some((e: { id: string }) => e.id === "backupE3"), false);
  });
});

test("V2 API 正式累積劇情 v2-story.json：序章至第 21 天七條結局路線與第 15～21 天分支驗證", async () => {
  const story = loadV2Story(fileURLToPath(new URL("../../stories/v2-story.json", import.meta.url)));
  const spendRemainingAp = async (player: Player, patientId: "A" | "B" | "C" = "A") => {
    while (player.view.state.ap > 0) {
      await player.command({ type: "action", id: "coPlan", patientId });
    }
  };
  await withApi({ ...acceptance, story }, async api => {
    for (const [route, ending] of routes) {
      const player = await playOverHttp(api, route);
      const view = player.view as View & {
        story: {
          events: unknown[];
          presentation: { id: string; outcomeEventIds: string[] };
          presentations: { id: string; revision: number; outcomeEventIds: string[]; beats: { sourceId: string; scenes: { id: string }[] }[] }[];
          ending?: {
            id: string;
            achievementId: string | null;
            confinedToGreenhouse: boolean;
            presentation: { id: string; scenes: { id: string }[] } | null;
            epilogues: Record<"A" | "B" | "C", { id: string; presentation: { scenes: { id: string }[] } | null }[]>;
          };
        };
      };

      assert.equal(view.state.day, 21, route.name);
      assert.deepEqual(view.availableCommands, [], route.name);
      assert.deepEqual(view.story.events, [], route.name);
      assert.equal(view.story.ending?.id, ending, route.name);
      assert.ok(view.story.ending?.presentation, route.name);
      assert.ok(view.story.presentation.outcomeEventIds.includes(`ending_${ending}`), route.name);
      for (const pid of ["A", "B", "C"] as const) {
        assert.ok(view.story.ending!.epilogues[pid].length > 0, `${route.name}:${pid}`);
        assert.ok(view.story.ending!.epilogues[pid].every(entry => entry.presentation !== null), `${route.name}:${pid}`);
      }

      const beatSourceIds = view.story.presentations.flatMap(item => item.beats.map(beat => beat.sourceId));
      const countOf = (sourceId: string) => beatSourceIds.filter(id => id === sourceId).length;
      assert.equal(countOf("crisis_alarm"), 1, route.name);
      assert.equal(countOf("crisis_begin"), 1, route.name);
      assert.equal(countOf("crisis_motherPlant_ready"), 1, route.name);
      assert.equal(countOf("crisis_complete"), 1, route.name);
      assert.equal(countOf(`ending_${ending}`), 1, route.name);
      assert.equal(beatSourceIds.filter(id => id.startsWith("crisis_rescue_")).length, 3, route.name);
      assert.equal(beatSourceIds.filter(id => /^crisis_motherPlant_(?!ready$)/.test(id)).length, 1, route.name);
      if (route === symbioticFlowerRoute) {
        assert.equal(countOf("crisis_skill_ISFJ"), 1, "正式劇情中人格技能僅播放單一段落");
      }

      // 冪等重送 submitReport 與 GET 均一致、不重複新增演出
      const replay = await api.send(view.id, {
        revision: view.revision, commandId: "resubmit-v2-story", command: { type: "submitReport" }
      });
      assert.equal(replay.status, 200);
      assert.equal(replay.body.changed, false);
      assert.deepEqual(replay.body.story, view.story, route.name);
      assert.deepEqual((await api.get(view.id)).body, view, route.name);
    }
  });

  // 額外驗證第 15 天階段曝光順序與第 16～21 天事件選項（含第 18 天 makeupL 與第 21 天最終評估引文）
  const careAllThree = async (player: Player) => {
    const queue = ["A", "B", "C", "A", "B"] as const;
    let index = 0;
    while (player.view.state.ap > 0) {
      await player.command({ type: "action", id: "coPlan", patientId: queue[index % queue.length] });
      index += 1;
    }
  };
  await withApi({ ...acceptance, story }, async api => {
    const player = new Player(api, (await api.create()).body);
    await player.command({ type: "earlyEvent", id: "prologue", choice: "keepTape" }); // E1
    await careAllThree(player);
    await player.command({ type: "advanceDay" }); // Day 2
    for (let day = 2; day <= 6; day++) {
      await careAllThree(player);
      await player.command({ type: "advanceDay" });
    }
    await player.command({ type: "earlyEvent", id: "day7", choice: "noteCode" }); // E2
    await careAllThree(player);
    await player.command({ type: "advanceDay" }); // Day 8
    for (let day = 8; day <= 10; day++) {
      await careAllThree(player);
      await player.command({ type: "advanceDay" });
    }
    await player.command({ type: "midEvent", id: "day11", choice: "tracePower" }); // E3
    await careAllThree(player);
    await player.command({ type: "advanceDay" }); // Day 12: 不在此日取 L，改留給第 18 天補取
    await player.command({ type: "midEvent", id: "day12", choice: "guaranteeAnonymity" });
    await careAllThree(player);
    await player.command({ type: "advanceDay" }); // Day 13
    await player.command({ type: "midEvent", id: "day13", choice: "backupE4" }); // E4
    await careAllThree(player);
    await player.command({ type: "advanceDay" }); // Day 14
    await careAllThree(player);
    await player.command({ type: "advanceDay" }); // Day 15

    assert.equal(player.view.state.day, 15);
    assert.deepEqual(player.view.story!.presentation.outcomeEventIds, ["night_day14", "crisis_alarm"]);
    assert.deepEqual(player.view.story!.presentation.beats.map((b: { sourceId: string }) => b.sourceId), ["crisis_alarm"]);
    assert.deepEqual(player.view.story!.events.map((e: { id: string }) => e.id), ["crisisBegin"]);
    await player.command({ type: "beginCrisis" });
    assert.deepEqual(
      player.view.story!.events.map((e: { id: string }) => e.id),
      ["crisisRescueA", "crisisRescueB", "crisisRescueC"]
    );
    await player.command({ type: "rescue", patientId: "A", choice: "wait" });
    await player.command({ type: "rescue", patientId: "B", choice: "cutVine" });
    await player.command({ type: "rescue", patientId: "C", choice: "accompany" });
    assert.deepEqual(player.view.story!.events.map((e: { id: string }) => e.id), ["crisisProceedMotherPlant"]);
    await player.command({ type: "finishRescues" });
    assert.deepEqual(player.view.story!.events.map((e: { id: string }) => e.id), ["crisisMotherPlant"]);
    await player.command({ type: "resolveMotherPlant", plan: "shutdown" });
    await player.command({ type: "advanceDay" }); // Day 16

    await player.command({ type: "postCrisisEvent", id: "day16", choice: "repairEquipment" });
    assert.deepEqual(player.view.story!.presentation.beats[0].scenes.map((s: { id: string }) => s.id), ["day16AfterRepairEquipment"]);
    await spendRemainingAp(player, "A");
    await player.command({ type: "advanceDay" }); // Day 17

    await player.command({ type: "postCrisisEvent", id: "day17", choice: "groupActivity" });
    assert.deepEqual(player.view.story!.presentation.beats[0].scenes.map((s: { id: string }) => s.id), ["day17AfterGroupActivity"]);
    await spendRemainingAp(player, "A");
    await player.command({ type: "advanceDay" }); // Day 18

    assert.deepEqual(player.view.story!.events.map((e: { id: string }) => e.id), ["day18", "makeupL"]);
    await player.command({ type: "postCrisisEvent", id: "makeupL" });
    assert.equal(player.view.state.midEvents.nurseAssistance, true);
    assert.deepEqual(player.view.story!.presentation.beats[0].scenes.map((s: { id: string }) => s.id), ["day18AfterMakeupL"]);
    await player.command({ type: "postCrisisEvent", id: "day18", choice: "releaseRecording" });
    assert.equal(player.view.state.evidence.E5, true);
    await spendRemainingAp(player, "A");
    await player.command({ type: "advanceDay" }); // Day 19

    await player.command({ type: "postCrisisEvent", id: "day19", choice: "planFuture", patientId: "A" });
    await spendRemainingAp(player, "A");
    await player.command({ type: "advanceDay" }); // Day 20

    assert.deepEqual(
      player.view.story!.events[0].scenes[0].lines.map((l: { text: string }) => l.text),
      ["謝謝你讓我決定。", "離別不代表我不值得被愛。", "活下去不是背叛過去。"]
    );
    await player.command({ type: "postCrisisEvent", id: "day20", choice: "handOverEvidence" });
    await spendRemainingAp(player, "A");
    await player.command({ type: "advanceDay" }); // Day 21

    assert.equal(player.view.story!.events.find((e: { id: string }) => e.id === "day21")?.scenes[0].lines[0].text, "你找到自己想成為的植心師了嗎？");
    await player.command({ type: "finalDayAction", id: "organizeEvidence" });
    await player.command({ type: "finalDayAction", id: "farewell", patientId: "A" });
    await spendRemainingAp(player, "A");
    await player.command({ type: "submitReport" });
    assert.ok(player.view.state.finalReport);
    assert.deepEqual(player.view.availableCommands, []);
  });
});
