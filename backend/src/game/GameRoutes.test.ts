import assert from "node:assert/strict";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
import { loadStory } from "./loadStory.js";
import { test } from "node:test";
import express from "express";
import { demoStory } from "./DemoStory.js";
import { gameRoutes } from "./GameRoutes.js";
import { compileStory, type CompiledStory } from "./StorySystem.js";

async function withServer(story: CompiledStory | undefined, run: (root: string) => Promise<void>) {
  const app = express();
  app.use(express.json());
  app.use("/api/games", gameRoutes(story));
  const server = app.listen(0, "127.0.0.1");
  try {
    await once(server, "listening");
    const address = server.address();
    assert(address && typeof address !== "string");
    await run(`http://127.0.0.1:${address.port}/api/games`);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close(error => error ? reject(error) : resolve());
    });
  }
}

test("建立進度、扣除 AP、拒絕重送並讀回進度", async () => {
  await withServer(compileStory(demoStory), async root => {
    const created = await fetch(root, { method: "POST" });
    assert.equal(created.status, 201);
    const initial = await created.json();
    const url = `${root}/${initial.id}`;
    const send = () => fetch(`${url}/actions`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "choose", choiceId: "interact", revision: 0 })
    });
    const accepted = await send();
    assert.equal(accepted.status, 200);
    assert.equal((await accepted.json()).game.ap, 4);
    const rejected = await send();
    assert.equal(rejected.status, 409);
    assert.equal((await rejected.json()).error, "stale_revision");
    const read = await fetch(url);
    assert.equal((await read.json()).game.ap, 4);
  });
});

test("從外部劇情 JSON 建立遊戲並透過 API 完成隔日深度劇情", async () => {
  const path = fileURLToPath(new URL("../../stories/depth.example.json", import.meta.url));
  await withServer(loadStory(path), async root => {
    const created = await fetch(root, { method: "POST" });
    assert.equal(created.status, 201);
    let state = await created.json();
    const url = `${root}/${state.id}`;
    const send = (type: string, choiceId?: string) => fetch(`${url}/actions`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type, choiceId, revision: state.revision })
    });
    async function act(type: string, choiceId?: string) {
      const response = await send(type, choiceId);
      assert.equal(response.status, 200);
      state = await response.json();
    }
    for (let day = 1; day <= 4; day++) {
      for (let ap = 0; ap < 5; ap++) {
        await act("choose", day === 4 && ap === 4 ? "cross_threshold" : "practice");
      }
      await act("advanceDay");
    }
    assert.equal(state.game.day, 5);
    assert.equal(state.node.id, "depth_a");
    assert.equal(state.activeDepth, "A");
    assert.equal((await send("finishDepth")).status, 409);
    await act("choose", "continue");
    assert.equal(state.canFinishDepth, true);
    await act("finishDepth");
    assert.equal(state.activeDepth, null);
    assert.equal(state.node.id, "daily");
    assert.equal(state.game.ap, 5);
    assert.deepEqual(state.pendingDepth, {});
    assert.equal((await send("finishDepth")).status, 409);
  });
});

test("未設定劇情時所有遊戲端點回傳 503 story_unconfigured，且優先於其他錯誤", async () => {
  await withServer(undefined, async root => {
    const createRes = await fetch(root, { method: "POST" });
    assert.equal(createRes.status, 503);
    assert.deepEqual(await createRes.json(), { error: "story_unconfigured" });

    const getRes = await fetch(`${root}/missing-id`);
    assert.equal(getRes.status, 503);
    assert.deepEqual(await getRes.json(), { error: "story_unconfigured" });

    const actionRes = await fetch(`${root}/missing-id/actions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({})
    });
    assert.equal(actionRes.status, 503);
    assert.deepEqual(await actionRes.json(), { error: "story_unconfigured" });
  });
});

test("HTTP API 錯誤請求格式、錯誤優先序與 Cache-Control: no-store", async () => {
  await withServer(compileStory(demoStory), async root => {
    // 讀取不存在進度
    const missingGet = await fetch(`${root}/missing-id`);
    assert.equal(missingGet.status, 404);
    assert.equal(missingGet.headers.get("cache-control"), "no-store");
    assert.deepEqual(await missingGet.json(), { error: "game_not_found" });

    // 錯誤優先序：404 game_not_found 優先於 400 invalid_action 與 409 stale_revision
    const missingInvalid = await fetch(`${root}/missing-id/actions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({})
    });
    assert.equal(missingInvalid.status, 404);
    assert.equal(missingInvalid.headers.get("cache-control"), "no-store");
    assert.deepEqual(await missingInvalid.json(), { error: "game_not_found" });

    const missingStale = await fetch(`${root}/missing-id/actions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "choose", choiceId: "interact", revision: 999 })
    });
    assert.equal(missingStale.status, 404);
    assert.deepEqual(await missingStale.json(), { error: "game_not_found" });

    // 建立進度並確認 Cache-Control
    const created = await fetch(root, { method: "POST" });
    assert.equal(created.status, 201);
    assert.equal(created.headers.get("cache-control"), "no-store");
    const initial = await created.json();
    const url = `${root}/${initial.id}`;

    const readOk = await fetch(url);
    assert.equal(readOk.status, 200);
    assert.equal(readOk.headers.get("cache-control"), "no-store");

    const postAction = (body: unknown, headers: Record<string, string> = { "Content-Type": "application/json" }) =>
      fetch(`${url}/actions`, {
        method: "POST",
        headers,
        body: body === undefined ? undefined : JSON.stringify(body)
      });

    // 缺少 Content-Type / 空 body / 陣列 / 非法 revision / 非法 choiceId 皆回 400 invalid_action
    const noBodyRes = await postAction(undefined, {});
    assert.equal(noBodyRes.status, 400);
    assert.equal(noBodyRes.headers.get("cache-control"), "no-store");
    assert.deepEqual(await noBodyRes.json(), { error: "invalid_action" });

    const invalidBodies: unknown[] = [
      [],
      {},
      { type: "choose", choiceId: "interact", revision: Number.MAX_SAFE_INTEGER + 1 },
      { type: "choose", choiceId: "interact", revision: true },
      { type: "choose", choiceId: "interact", revision: {} },
      { type: "choose", revision: 0 },
      { type: "choose", choiceId: "", revision: 0 },
      { type: "choose", choiceId: 123, revision: 0 },
      { type: "choose", choiceId: null, revision: 0 },
      // 錯誤優先序：400 invalid_action 優先於 409 stale_revision
      { type: "choose", choiceId: " ", revision: 999 },
      { type: "unknown", revision: 999 },
      { type: "advanceDay", revision: "999" }
    ];

    for (const body of invalidBodies) {
      const res = await postAction(body);
      assert.equal(res.status, 400, JSON.stringify(body));
      assert.equal(res.headers.get("cache-control"), "no-store");
      assert.deepEqual(await res.json(), { error: "invalid_action" });
    }

    // 錯誤優先序：409 stale_revision 優先於 choice_unavailable / day_unavailable / depth_unavailable
    for (const body of [
      { type: "choose", choiceId: "nonexistent", revision: 999 },
      { type: "advanceDay", revision: 999 },
      { type: "finishDepth", revision: 999 }
    ]) {
      const res = await postAction(body);
      assert.equal(res.status, 409, JSON.stringify(body));
      assert.equal(res.headers.get("cache-control"), "no-store");
      assert.deepEqual(await res.json(), { error: "stale_revision" });
    }

    // 領域錯誤與成功回應皆帶 Cache-Control: no-store
    const badChoice = await postAction({ type: "choose", choiceId: "nonexistent", revision: 0 });
    assert.equal(badChoice.status, 409);
    assert.equal(badChoice.headers.get("cache-control"), "no-store");
    assert.deepEqual(await badChoice.json(), { error: "choice_unavailable" });

    const badDay = await postAction({ type: "advanceDay", revision: 0 });
    assert.equal(badDay.status, 409);
    assert.equal(badDay.headers.get("cache-control"), "no-store");
    assert.deepEqual(await badDay.json(), { error: "day_unavailable" });

    const badDepth = await postAction({ type: "finishDepth", revision: 0 });
    assert.equal(badDepth.status, 409);
    assert.equal(badDepth.headers.get("cache-control"), "no-store");
    assert.deepEqual(await badDepth.json(), { error: "depth_unavailable" });

    // 上述所有錯誤皆未改變遊戲進度
    const afterErrors = await (await fetch(url)).json();
    assert.deepEqual(afterErrors, initial);

    const accepted = await postAction({ type: "choose", choiceId: "interact", revision: 0 });
    assert.equal(accepted.status, 200);
    assert.equal(accepted.headers.get("cache-control"), "no-store");
    assert.equal((await accepted.json()).revision, 1);
  });
});

test("多局遊戲彼此隔離，操作一局不影響其他局的進度與版本號", async () => {
  const story = compileStory({
    start: "daily",
    nodes: [{
      id: "daily",
      text: "隔離測試",
      choices: [
        {
          id: "boost",
          label: "互動",
          next: "daily",
          action: "interaction",
          effect: { patient: { id: "A", trust: 10 }, mbti: { F: 2 } }
        }
      ]
    }]
  });

  await withServer(story, async root => {
    const first = await (await fetch(root, { method: "POST" })).json();
    const second = await (await fetch(root, { method: "POST" })).json();
    assert.notEqual(first.id, second.id);

    // 操作第一局兩次
    for (let revision = 0; revision < 2; revision++) {
      const res = await fetch(`${root}/${first.id}/actions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "choose", choiceId: "boost", revision })
      });
      assert.equal(res.status, 200);
    }

    const firstView = await (await fetch(`${root}/${first.id}`)).json();
    const secondView = await (await fetch(`${root}/${second.id}`)).json();

    assert.equal(firstView.revision, 2);
    assert.equal(firstView.game.ap, 3);
    assert.equal(firstView.game.patients.A.trust, 20);
    assert.equal(firstView.game.mbti.F, 4);
    assert.equal(firstView.game.history.length, 2);

    assert.equal(secondView.revision, 0);
    assert.equal(secondView.game.ap, 5);
    assert.equal(secondView.game.patients.A.trust, 0);
    assert.equal(secondView.game.mbti.F, 0);
    assert.deepEqual(secondView.game.history, []);

    // 操作第二局一次，確認第一局維持原狀
    const secondAct = await fetch(`${root}/${second.id}/actions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "choose", choiceId: "boost", revision: 0 })
    });
    assert.equal(secondAct.status, 200);
    assert.deepEqual(await (await fetch(`${root}/${first.id}`)).json(), firstView);
  });
});

test("最多建立 100 局，第 101 局回傳 503 session_limit 且不影響既有局", async () => {
  await withServer(compileStory(demoStory), async root => {
    const ids = new Set<string>();
    for (let i = 0; i < 100; i++) {
      const res = await fetch(root, { method: "POST" });
      assert.equal(res.status, 201, `第 ${i + 1} 局應建立成功`);
      const body = await res.json();
      ids.add(body.id);
    }
    assert.equal(ids.size, 100);

    const overflow = await fetch(root, { method: "POST" });
    assert.equal(overflow.status, 503);
    assert.equal(overflow.headers.get("cache-control"), "no-store");
    assert.deepEqual(await overflow.json(), { error: "session_limit" });

    // 既有進度仍可正常讀取與操作
    const [firstId] = ids;
    const getRes = await fetch(`${root}/${firstId}`);
    assert.equal(getRes.status, 200);

    const actRes = await fetch(`${root}/${firstId}/actions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "choose", choiceId: "interact", revision: 0 })
    });
    assert.equal(actRes.status, 200);
    assert.equal((await actRes.json()).game.ap, 4);
  });
});
