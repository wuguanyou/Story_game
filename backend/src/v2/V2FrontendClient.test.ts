// 前後端串接驗收：以前端的 V2 API client（frontend/src/api/v2GameApi.js）透過真實 HTTP 操作後端 V2 API。
import assert from "node:assert/strict";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import test from "node:test";
import express from "express";
import { createV2Client, createV2Session, type V2ClientCommand, type V2Session } from "../../../frontend/src/api/v2GameApi.js";
import { V2_ACCEPTANCE_CANDIDATES } from "./V2CandidateProfiles.js";
import { toV2ClientCommands, type V2Route } from "./V2Playthrough.js";
import { dawnGateRoute, symbioticFlowerRoute, whiteGardenRoute } from "./V2PlaythroughRoutes.js";
import { v2GameRoutes, type V2RouteOptions } from "./V2Routes.js";

// 測試用暫定人格映射（非正式「選項 → 軸向」表）。
const provisionalPersonality: V2RouteOptions["personality"] = command => {
  const key = command.type === "earlyEvent" ? `${command.id}/${command.choice}` : "";
  if (key === "day1/acceptRules") return { choiceId: "accept-rules", weight: "ordinary", scores: { I: 1, S: 1, F: 1, J: 1 } };
  if (key === "day2/coPlan") return { choiceId: "day2-co-plan", weight: "major", scores: { F: 2, J: 2 } };
  if (key === "day3/promise") return { choiceId: "day3-promise", weight: "ordinary", scores: { I: 1, S: 1 } };
  return undefined;
};

async function withServer(run: (baseUrl: string) => Promise<void>) {
  const app = express();
  app.use(express.json());
  app.use("/api/v2/games", v2GameRoutes({ profile: "acceptance", candidates: V2_ACCEPTANCE_CANDIDATES, personality: provisionalPersonality }));
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    await run(`http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v2/games`);
  } finally {
    server.close();
  }
}

async function play(session: V2Session, route: V2Route) {
  await session.start();
  let spent = 0;
  for (let day = 1; day <= 21; day++) {
    if (day === 15) await session.send({ type: "beginCrisis" });
    for (const step of route.days[day] ?? []) {
      for (const command of toV2ClientCommands(step)) {
        const before = session.game!.state.ap;
        await session.send(command as V2ClientCommand);
        spent += before - session.game!.state.ap;
      }
    }
    if (day < 21) await session.send({ type: "advanceDay" });
  }
  await session.send({ type: "submitReport" });
  return spent;
}

test("前後端串接：前端 V2 client 透過 HTTP 走完 06、05、01 三條路線", async () => {
  await withServer(async baseUrl => {
    for (const [route, ending] of [[dawnGateRoute, "06_dawn_gate"], [whiteGardenRoute, "05_white_garden"], [symbioticFlowerRoute, "01_symbiotic_flower"]] as const) {
      const session = createV2Session({ client: createV2Client({ baseUrl }) });
      assert.equal(await play(session, route), 100, route.name);
      assert.equal(session.game!.state.finalReport?.ending, ending, route.name);
      const fresh = createV2Session({ client: createV2Client({ baseUrl }) });
      assert.deepEqual(await fresh.load(session.game!.id), session.game);
    }
  });
});

test("前後端串接：回應遺失時以同一指令 ID 重試，後端只執行一次", async () => {
  await withServer(async baseUrl => {
    let dropNext = false;
    const lossy: typeof fetch = async (input, init) => {
      const response = await fetch(input, init);
      if (dropNext) {
        dropNext = false;
        throw new TypeError("connection reset after the server responded");
      }
      return response;
    };
    const session = createV2Session({ client: createV2Client({ baseUrl, fetch: lossy }), sleep: async () => {} });
    await session.start();
    dropNext = true;
    const result = await session.send({ type: "action", id: "coPlan", patientId: "A" });
    assert.equal(result.replayed, true);
    assert.equal(result.revision, 1);
    assert.equal(result.state.ap, 4);
    assert.deepEqual(result.state.patients.A, { H: 27, T: 17, R: 17, D: 0 });
  });
});

test("前後端串接：兩個分頁操作同一局時，過期的一方取得最新狀態且不自動重送", async () => {
  await withServer(async baseUrl => {
    const first = createV2Session({ client: createV2Client({ baseUrl }) });
    const { id } = await first.start();
    const second = createV2Session({ client: createV2Client({ baseUrl }) });
    await second.load(id);

    await first.send({ type: "action", id: "coPlan", patientId: "A" });
    await assert.rejects(second.send({ type: "action", id: "coPlan", patientId: "B" }), { code: "stale_revision" });
    assert.equal(second.game!.revision, 1);
    assert.equal(second.game!.state.ap, 4);
    assert.deepEqual(second.game!.state.visitedToday, ["A"]);

    await assert.rejects(second.send({ type: "advanceDay" }), { code: "command_rejected" });
    assert.equal(second.game!.revision, 1);
    const busy = second.send({ type: "action", id: "coPlan", patientId: "B" });
    await assert.rejects(second.send({ type: "action", id: "coPlan", patientId: "B" }), { code: "busy" });
    assert.equal((await busy).state.ap, 3);
  });
});
