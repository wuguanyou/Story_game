import assert from "node:assert/strict";
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { createV2Client, createV2Session } from "../../frontend/src/api/v2GameApi.js";

const backendDir = fileURLToPath(new URL("../", import.meta.url));
const serverScript = fileURLToPath(new URL("./server.js", import.meta.url));
const fixtureStory = fileURLToPath(new URL("../stories/day-1-21.fixture.json", import.meta.url));

const STARTUP_TIMEOUT_MS = 15_000;
const HEALTH_POLL_INTERVAL_MS = 50;
const HEALTH_REQUEST_TIMEOUT_MS = 1_000;
const HTTP_REQUEST_TIMEOUT_MS = 5_000;
const STOP_GRACE_TIMEOUT_MS = 3_000;
const STOP_KILL_TIMEOUT_MS = 2_000;
const MAX_STARTUP_ATTEMPTS = 3;

async function reservePort(): Promise<number> {
  const probe = createServer();
  probe.listen(0, "127.0.0.1");
  await once(probe, "listening");
  const address = probe.address();
  assert(address && typeof address !== "string");
  const { port } = address;
  await new Promise<void>((resolve, reject) => {
    probe.close(error => error ? reject(error) : resolve());
  });
  return port;
}

function buildEnv(overrides: Record<string, string>): NodeJS.ProcessEnv {
  return {
    ...process.env,
    GAME_STORY_FILE: "",
    ENABLE_GAME_DEMO: "",
    V2_CANDIDATE_PROFILE: "",
    V2_STORY_FILE: "",
    V21_BUNDLE_FILE: "",
    ...overrides
  };
}

async function fetchWithTimeout(url: string, init: RequestInit = {}, timeoutMs = HTTP_REQUEST_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  timer.unref?.();
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function waitForExit(child: ChildProcess, timeoutMs: number): Promise<boolean> {
  if (child.exitCode !== null || child.signalCode !== null) return true;
  return new Promise<boolean>(resolve => {
    const onExit = () => {
      clearTimeout(timer);
      resolve(true);
    };
    const timer = setTimeout(() => {
      child.off("exit", onExit);
      resolve(false);
    }, timeoutMs);
    timer.unref?.();
    child.once("exit", onExit);
  });
}

async function stopChild(child: ChildProcess): Promise<void> {
  if (!child.pid || child.exitCode !== null || child.signalCode !== null) return;
  try {
    child.kill();
  } catch {
    // 子行程可能於呼叫前剛好結束
  }
  if (await waitForExit(child, STOP_GRACE_TIMEOUT_MS)) return;

  try {
    child.kill("SIGKILL");
  } catch {
    // 忽略已結束的行程
  }
  const exited = await waitForExit(child, STOP_KILL_TIMEOUT_MS);
  if (!exited) {
    child.stdout?.destroy();
    child.stderr?.destroy();
    child.unref();
    throw new Error(`server.js 子行程清理逾時 (pid=${child.pid ?? "unknown"})`);
  }
}

interface EarlyExitResult {
  exited: true;
  reason: string;
  isAddrInUse: boolean;
}

async function waitForHealth(
  child: ChildProcess,
  baseUrl: string,
  getLogs: () => { stdout: string; stderr: string }
): Promise<EarlyExitResult | { exited: false }> {
  const deadline = Date.now() + STARTUP_TIMEOUT_MS;
  let earlyExit: EarlyExitResult | undefined;
  let activeController: AbortController | undefined;

  const markExited = (reason: string) => {
    if (earlyExit) return;
    const { stderr } = getLogs();
    earlyExit = { exited: true, reason, isAddrInUse: /EADDRINUSE/.test(stderr) };
    activeController?.abort();
  };

  const onError = (error: Error) => markExited(`server.js 子行程啟動失敗：${error.message}`);
  // 監聽 close 確保 stdout/stderr 緩衝區已完整刷新，便於判斷 EADDRINUSE 與輸出完整錯誤日誌
  const onClose = (code: number | null, signal: NodeJS.Signals | null) =>
    markExited(`server.js 提前結束 (code=${code}, signal=${signal})`);

  child.once("error", onError);
  child.once("close", onClose);

  if (child.exitCode !== null || child.signalCode !== null) {
    markExited(`server.js 提前結束 (code=${child.exitCode}, signal=${child.signalCode})`);
  }

  let lastProbeError = "";
  try {
    while (!earlyExit) {
      const remaining = deadline - Date.now();
      if (remaining <= 0) {
        const { stdout, stderr } = getLogs();
        throw new Error(
          `server.js 在 ${STARTUP_TIMEOUT_MS}ms 內未通過 /api/health 就緒檢查` +
          (lastProbeError ? `\nlastProbeError: ${lastProbeError}` : "") +
          `\nstdout: ${stdout}\nstderr: ${stderr}`
        );
      }

      const controller = new AbortController();
      activeController = controller;
      const reqTimeout = setTimeout(() => controller.abort(), Math.min(HEALTH_REQUEST_TIMEOUT_MS, remaining));
      reqTimeout.unref?.();
      try {
        const res = await fetch(`${baseUrl}/api/health`, { signal: controller.signal });
        if (res.status === 200) {
          const payload = await res.json() as { status?: unknown; service?: unknown };
          if (payload.status === "ok" && payload.service === "interactive-story-api") {
            if (!earlyExit && child.exitCode === null && child.signalCode === null) {
              return { exited: false };
            }
            lastProbeError = "server.js 子行程已結束";
          } else {
            lastProbeError = `非預期 /api/health 回應：${JSON.stringify(payload)}`;
          }
        } else {
          lastProbeError = `/api/health HTTP ${res.status}`;
        }
      } catch (error) {
        if (!earlyExit) {
          lastProbeError = error instanceof Error ? error.message : String(error);
        }
      } finally {
        clearTimeout(reqTimeout);
        activeController = undefined;
      }

      if (earlyExit) break;
      const sleepMs = Math.min(HEALTH_POLL_INTERVAL_MS, Math.max(0, deadline - Date.now()));
      if (sleepMs > 0) {
        await new Promise<void>(resolve => {
          const wake = () => {
            clearTimeout(timer);
            resolve();
          };
          const timer = setTimeout(() => {
            child.off("close", wake);
            child.off("error", wake);
            resolve();
          }, sleepMs);
          timer.unref?.();
          child.once("close", wake);
          child.once("error", wake);
        });
      }
    }

    return earlyExit;
  } finally {
    child.off("error", onError);
    child.off("close", onClose);
  }
}

async function withRunningServer(
  envOverrides: Record<string, string>,
  run: (baseUrl: string) => Promise<void>
) {
  for (let attempt = 1; attempt <= MAX_STARTUP_ATTEMPTS; attempt++) {
    const port = await reservePort();
    const baseUrl = `http://127.0.0.1:${port}`;
    const child = spawn(process.execPath, ["--import", "tsx", serverScript], {
      cwd: backendDir,
      env: buildEnv({ PORT: String(port), ...envOverrides }),
      stdio: ["ignore", "pipe", "pipe"]
    });

    let stdout = "";
    let stderr = "";
    child.stdout?.on("data", chunk => {
      stdout += chunk.toString("utf8");
    });
    child.stderr?.on("data", chunk => {
      stderr += chunk.toString("utf8");
    });

    try {
      const readiness = await waitForHealth(child, baseUrl, () => ({ stdout, stderr }));
      if (readiness.exited) {
        if (readiness.isAddrInUse && attempt < MAX_STARTUP_ATTEMPTS) {
          continue;
        }
        throw new Error(`${readiness.reason}\nstdout: ${stdout}\nstderr: ${stderr}`);
      }
      await run(baseUrl);
      return;
    } finally {
      await stopChild(child);
    }
  }
}

test("server.js：預設未設定劇情，提供 health、version、404、invalid_json 與 body_too_large", async () => {
  await withRunningServer({}, async baseUrl => {
    const health = await fetchWithTimeout(`${baseUrl}/api/health`);
    assert.equal(health.status, 200);
    assert.equal(health.headers.get("x-powered-by"), null);
    assert.deepEqual(await health.json(), { status: "ok", service: "interactive-story-api" });

    const version = await fetchWithTimeout(`${baseUrl}/api/version`);
    assert.equal(version.status, 200);
    assert.deepEqual(await version.json(), { name: "植心溫室", version: "2.0", days: 21 });

    // 未設定劇情時 /api/games 回傳 503
    const unconfigured = await fetchWithTimeout(`${baseUrl}/api/games`, { method: "POST" });
    assert.equal(unconfigured.status, 503);
    assert.deepEqual(await unconfigured.json(), { error: "story_unconfigured" });

    // 未知 /api 路徑與不支援的方法皆回傳 404
    const notFoundGet = await fetchWithTimeout(`${baseUrl}/api/does-not-exist`);
    assert.equal(notFoundGet.status, 404);
    assert.deepEqual(await notFoundGet.json(), { error: "API route not found" });

    const notFoundMethod = await fetchWithTimeout(`${baseUrl}/api/health`, { method: "POST" });
    assert.equal(notFoundMethod.status, 404);
    assert.deepEqual(await notFoundMethod.json(), { error: "API route not found" });

    // 無效 JSON（語法錯誤與頂層純量字串）回傳 400 invalid_json
    for (const badBody of ["{invalid", "\"primitive\""]) {
      const invalidJson = await fetchWithTimeout(`${baseUrl}/api/games/any/actions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: badBody
      });
      assert.equal(invalidJson.status, 400, badBody);
      assert.deepEqual(await invalidJson.json(), { error: "invalid_json" });
    }

    // 超過 100kb 上限回傳 413 body_too_large
    const oversized = await fetchWithTimeout(`${baseUrl}/api/games`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ padding: "x".repeat(105 * 1024) })
    });
    assert.equal(oversized.status, 413);
    assert.deepEqual(await oversized.json(), { error: "body_too_large" });

    // 100kb 以內的合法 JSON 不會觸發 body_too_large
    const withinLimit = await fetchWithTimeout(`${baseUrl}/api/games`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ padding: "x".repeat(50 * 1024) })
    });
    assert.equal(withinLimit.status, 503);
    assert.deepEqual(await withinLimit.json(), { error: "story_unconfigured" });
  });
});

test("server.js：ENABLE_GAME_DEMO=1 載入示範劇情，非 1 時維持未設定", async () => {
  await withRunningServer({ ENABLE_GAME_DEMO: "1" }, async baseUrl => {
    const created = await fetchWithTimeout(`${baseUrl}/api/games`, { method: "POST" });
    assert.equal(created.status, 201);
    const view = await created.json();
    assert.equal(view.node.id, "demo");
    assert.deepEqual(view.node.choices.map((choice: { id: string }) => choice.id), ["interact"]);
  });

  await withRunningServer({ ENABLE_GAME_DEMO: "0" }, async baseUrl => {
    const res = await fetchWithTimeout(`${baseUrl}/api/games`, { method: "POST" });
    assert.equal(res.status, 503);
    assert.deepEqual(await res.json(), { error: "story_unconfigured" });
  });
});

test("server.js：GAME_STORY_FILE 載入外部劇情且優先於 ENABLE_GAME_DEMO=1", async () => {
  await withRunningServer({ GAME_STORY_FILE: fixtureStory, ENABLE_GAME_DEMO: "1" }, async baseUrl => {
    const created = await fetchWithTimeout(`${baseUrl}/api/games`, { method: "POST" });
    assert.equal(created.status, 201);
    const view = await created.json();
    assert.equal(view.node.id, "daily");
    assert.equal(view.game.day, 1);
  });
});

test("server.js：GAME_STORY_FILE 指向缺檔或無效 JSON 時於啟動階段失敗退出", () => {
  const folder = mkdtempSync(join(tmpdir(), "server-startup-test-"));
  try {
    const badJson = join(folder, "broken.json");
    writeFileSync(badJson, "{ not valid json", "utf8");

    for (const storyFile of [join(folder, "missing.json"), badJson]) {
      const result = spawnSync(process.execPath, ["--import", "tsx", serverScript], {
        cwd: backendDir,
        env: buildEnv({ GAME_STORY_FILE: storyFile, PORT: "0" }),
        encoding: "utf8",
        timeout: 15_000
      });
      assert.ifError(result.error);
      assert.notEqual(result.status, 0, storyFile);
      assert.match(result.stderr, /無法載入劇情檔/);
    }
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

test("測試執行器 scripts/test.mjs 涵蓋 src 與子目錄下所有測試檔並忽略非測試檔", async () => {
  const runnerUrl = new URL("../scripts/test.mjs", import.meta.url).href;
  const { collectTestFiles } = await import(runnerUrl) as {
    collectTestFiles: (directory?: string) => string[];
  };

  // 驗證實際專案目錄不會漏掉新增於 src/ 與 src/game/ 的測試檔
  const srcDir = fileURLToPath(new URL(".", import.meta.url)).replace(/[\\/]+$/, "");
  const discovered = collectTestFiles(srcDir).map(file => file.slice(srcDir.length + 1));
  assert(discovered.includes("server.test.ts"));
  assert(discovered.includes("game/StoryValidation.test.ts"));
  assert(discovered.includes("game/GameRoutes.test.ts"));
  assert(discovered.includes("game/EventConditions.test.ts"));
  assert(discovered.every(file => /\.test\.(?:[cm]?js|ts)$/.test(file)));

  // 驗證遞迴搜尋與支援的副檔名、排序與忽略一般程式檔
  const folder = mkdtempSync(join(tmpdir(), "test-runner-discovery-"));
  try {
    mkdirSync(join(folder, "nested", "deep"), { recursive: true });
    writeFileSync(join(folder, "root.test.ts"), "");
    writeFileSync(join(folder, "helper.ts"), "");
    writeFileSync(join(folder, "nested", "api.test.js"), "");
    writeFileSync(join(folder, "nested", "deep", "cli.test.mjs"), "");
    writeFileSync(join(folder, "nested", "deep", "notes.txt"), "");

    const files = collectTestFiles(folder);
    assert.deepEqual(files, [
      `${folder}/nested/api.test.js`,
      `${folder}/nested/deep/cli.test.mjs`,
      `${folder}/root.test.ts`
    ]);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

test("server.js：V2 API 預設停用；選用 V2_CANDIDATE_PROFILE 後啟用，V1 API 不受影響", async () => {
  await withRunningServer({}, async baseUrl => {
    const v2 = await fetchWithTimeout(`${baseUrl}/api/v2/games`, { method: "POST" });
    assert.equal(v2.status, 503);
    assert.deepEqual(await v2.json(), { error: "v2_unconfigured" });
    const v1 = await fetchWithTimeout(`${baseUrl}/api/games`, { method: "POST" });
    assert.deepEqual(await v1.json(), { error: "story_unconfigured" });
  });

  await withRunningServer({ V2_CANDIDATE_PROFILE: "acceptance", ENABLE_GAME_DEMO: "1" }, async baseUrl => {
    const v2 = await fetchWithTimeout(`${baseUrl}/api/v2/games`, { method: "POST" });
    assert.equal(v2.status, 201);
    const game = await v2.json();
    assert.equal(game.profile, "acceptance");
    assert.equal(game.state.day, 1);

    const command = await fetchWithTimeout(`${baseUrl}/api/v2/games/${game.id}/commands`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ revision: 0, commandId: "first", command: { type: "action", id: "coPlan", patientId: "A" } })
    });
    assert.equal(command.status, 200);
    assert.equal((await command.json()).state.ap, 4);

    const invalidJson = await fetchWithTimeout(`${baseUrl}/api/v2/games/${game.id}/commands`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: "null"
    });
    assert.deepEqual([invalidJson.status, await invalidJson.json()], [400, { error: "invalid_json" }]);

    const v1 = await fetchWithTimeout(`${baseUrl}/api/games`, { method: "POST" });
    assert.equal(v1.status, 201);
  });
});

test("server.js：2.1 部署入口讀取七天資料且與舊版會話隔離", async () => {
  const bundle = fileURLToPath(new URL("../stories/v21-demo.json", import.meta.url));
  await withRunningServer({ V21_BUNDLE_FILE: bundle, ENABLE_GAME_DEMO: "1" }, async base => {
    assert.deepEqual(await (await fetchWithTimeout(base + "/api/version")).json(), { name:"植心溫室",version:"2.1",days:7 });
    const created = await fetchWithTimeout(base + "/api/v21/games", { method:"POST" });
    assert.equal(created.status,201);
    const game = await created.json();
    assert.equal(game.schemaVersion,"2.1-candidate");
    assert.equal(game.state.day,1);
    assert.equal(game.state.ap,5);
    assert.equal(game.story.source,"classmate-seven-day-main-20261217-expanded");
    const command = game.story.events[0].options[0].command;
    const next = await fetchWithTimeout(base + `/api/v21/games/${game.id}/commands`, {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({revision:0,commandId:"deploy-main",command})});
    assert.equal(next.status,200);
    assert.equal((await next.json()).state.phase,"main");
    assert.equal((await fetchWithTimeout(base + `/api/games/${game.id}`)).status,404);
    assert.equal((await fetchWithTimeout(base + `/api/v2/games/${game.id}`)).status,503);
  });
  await withRunningServer({}, async base => {
    assert.equal((await fetchWithTimeout(base + "/api/v21/games",{method:"POST"})).status,503);
  });
});

test("server.js：錯誤的 2.1 資料檔使啟動失敗，不回退至舊遊戲", () => {
  const result=spawnSync(process.execPath,["--import","tsx",serverScript],{cwd:backendDir,env:buildEnv({V21_BUNDLE_FILE:"not-a-bundle.json",PORT:"0"}),encoding:"utf8",timeout:15_000});
  assert.ifError(result.error);
  assert.notEqual(result.status,0);
  assert.match(result.stderr,/ENOENT/);
});

test("server.js：未知的 V2_CANDIDATE_PROFILE 於啟動階段失敗退出", () => {
  const result = spawnSync(process.execPath, ["--import", "tsx", serverScript], {
    cwd: backendDir,
    env: buildEnv({ V2_CANDIDATE_PROFILE: "final", PORT: "0" }),
    encoding: "utf8",
    timeout: 15_000
  });
  assert.ifError(result.error);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /未知的 V2_CANDIDATE_PROFILE/);
});

test("server.js：前端 client 透過 V2_STORY_FILE 取得首批劇情，選完後依後端清單更新", async () => {
  const storyFile = fileURLToPath(new URL("../stories/v2-prologue-day02.json", import.meta.url));
  await withRunningServer({
    V2_CANDIDATE_PROFILE: "acceptance", V2_STORY_FILE: storyFile, GAME_STORY_FILE: fixtureStory
  }, async baseUrl => {
    const client = createV2Client({ baseUrl: `${baseUrl}/api/v2/games` });
    const game = createV2Session({ client });
    const first = await game.start();
    // 同日順序：第 1 天先呈現序章，避免無意間跳過；availableCommands 仍依引擎規則保留 day1。
    assert.deepEqual(first.story?.events.map(event => event.id), ["prologue"]);
    const prologue = first.story!.events[0];
    assert.deepEqual(prologue.sourcePages, [4]);
    assert.equal(prologue.dialogueStatus, "pending");
    assert.equal(prologue.scenes[0].assetStatus, "pending");
    assert.deepEqual(prologue.options.map(option => option.label), ["保存錄影帶", "寄副本給外部聯絡人", "只帶照片"]);
    assert.deepEqual(await client.getGame(first.id), first);
    const chosePrologue = await game.send(prologue.options[0].command);
    assert.deepEqual(chosePrologue.story?.events.map(event => event.id), ["day1"]);
    assert.deepEqual(chosePrologue.story?.presentation.beats[0]?.scenes.map(scene => scene.id), ["busTransition"]);

    const choseDay1 = await game.send(chosePrologue.story!.events[0].options[0].command);
    assert.deepEqual(choseDay1.story?.presentation.beats[0]?.scenes.map(scene => scene.id), ["day1AfterAcceptRules"]);
    for (let i = 0; i < 5; i++) await game.send({ type: "action", id: "coPlan", patientId: "A" });
    const day2 = await game.send({ type: "advanceDay" });
    assert.ok(day2.story?.presentation.outcomeEventIds.includes("night_day1"));
    assert.ok(day2.story?.presentation.beats.some(beat => beat.sourceId === "night_day1"));
    assert.deepEqual(day2.story?.events.map(event => event.id), ["day2"]);
    const encounter = day2.story!.events[0];
    assert.equal(encounter.scenes[0].lines[0].text, "上一個醫生說不會碰我，結果呢？");
    assert.ok(encounter.options.every(option => day2.availableCommands?.some(command =>
      command.type === option.command.type && "choice" in command && "choice" in option.command
        && command.choice === option.command.choice)));
    const result = await game.send(encounter.options[2].command);
    assert.equal(result.state.ap, 4);
    assert.deepEqual(result.story?.events, []);
    assert.deepEqual(result.story?.presentation.beats[0]?.scenes.map(scene => scene.id), ["day2AfterCoPlan"]);
    for (let i = 0; i < 4; i++) await game.send({ type: "action", id: "coPlan", patientId: "A" });
    const day3 = await game.send({ type: "advanceDay" });
    assert.ok(day3.story?.presentation.outcomeEventIds.includes("night_day2_askedForHelp"));
    assert.ok(day3.story?.presentation.beats.some(beat => beat.sourceId === "night_day2_askedForHelp"));

    const v1 = await fetchWithTimeout(`${baseUrl}/api/games`, { method: "POST" });
    assert.equal(v1.status, 201);
    assert.ok(!Object.hasOwn(await v1.json() as object, "story"));
  });

  // 累積式正式劇情檔 v2-story.json 經 V2_STORY_FILE 載入並推進至第 3 天
  const officialStoryFile = fileURLToPath(new URL("../stories/v2-story.json", import.meta.url));
  await withRunningServer({
    V2_CANDIDATE_PROFILE: "acceptance", V2_STORY_FILE: officialStoryFile
  }, async baseUrl => {
    const client = createV2Client({ baseUrl: `${baseUrl}/api/v2/games` });
    const game = createV2Session({ client });
    const first = await game.start();
    assert.deepEqual(first.story?.events.map(event => event.id), ["prologue"]);
    await game.send(first.story!.events[0].options[0].command);
    await game.send(game.game!.story!.events[0].options[0].command);
    for (let i = 0; i < 5; i++) await game.send({ type: "action", id: "coPlan", patientId: "A" });
    await game.send({ type: "advanceDay" });
    await game.send(game.game!.story!.events[0].options[2].command);
    for (let i = 0; i < 4; i++) await game.send({ type: "action", id: "coPlan", patientId: "A" });
    const day3 = await game.send({ type: "advanceDay" });
    assert.deepEqual(day3.story?.events.map(event => event.id), ["day3"]);
    assert.equal(day3.story?.events[0].scenes[0].lines[0].text, "你走了以後，還會回來嗎？");
  });
});

test("server.js：啟用 V2 時，無效劇情檔讓伺服器在啟動階段失敗", () => {
  const result = spawnSync(process.execPath, ["--import", "tsx", serverScript], {
    cwd: backendDir,
    env: buildEnv({ V2_CANDIDATE_PROFILE: "acceptance", V2_STORY_FILE: fixtureStory, PORT: "0" }),
    encoding: "utf8",
    timeout: STARTUP_TIMEOUT_MS
  });
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /V2 劇情檔.*story\.schemaVersion: 缺少欄位/);
});
