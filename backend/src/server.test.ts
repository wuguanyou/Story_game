import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const backendDir = fileURLToPath(new URL("../", import.meta.url));
const serverScript = fileURLToPath(new URL("./server.js", import.meta.url));
const fixtureStory = fileURLToPath(new URL("../stories/day-1-21.fixture.json", import.meta.url));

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
    ...overrides
  };
}

async function withRunningServer(
  envOverrides: Record<string, string>,
  run: (baseUrl: string) => Promise<void>
) {
  const port = await reservePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, ["--import", "tsx", serverScript], {
    cwd: backendDir,
    env: buildEnv({ PORT: String(port), ...envOverrides }),
    stdio: ["ignore", "pipe", "pipe"]
  });

  let stdout = "";
  let stderr = "";
  const ready = new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`server.js 啟動逾時\nstdout: ${stdout}\nstderr: ${stderr}`));
    }, 15_000);

    child.stdout.on("data", chunk => {
      stdout += chunk.toString("utf8");
      if (stdout.includes(`API ${baseUrl}`)) {
        clearTimeout(timer);
        resolve();
      }
    });
    child.stderr.on("data", chunk => {
      stderr += chunk.toString("utf8");
    });
    child.once("error", error => {
      clearTimeout(timer);
      reject(error);
    });
    child.once("exit", (code, signal) => {
      clearTimeout(timer);
      reject(new Error(`server.js 提前結束 (code=${code}, signal=${signal})\nstdout: ${stdout}\nstderr: ${stderr}`));
    });
  });

  try {
    await ready;
    await run(baseUrl);
  } finally {
    if (child.exitCode === null && child.signalCode === null) {
      const exited = once(child, "exit");
      child.kill();
      await exited;
    }
  }
}

test("server.js：預設未設定劇情，提供 health、version、404、invalid_json 與 body_too_large", async () => {
  await withRunningServer({}, async baseUrl => {
    const health = await fetch(`${baseUrl}/api/health`);
    assert.equal(health.status, 200);
    assert.equal(health.headers.get("x-powered-by"), null);
    assert.deepEqual(await health.json(), { status: "ok", service: "interactive-story-api" });

    const version = await fetch(`${baseUrl}/api/version`);
    assert.equal(version.status, 200);
    assert.deepEqual(await version.json(), { name: "Interactive Story Starter", version: "0.1.0" });

    // 未設定劇情時 /api/games 回傳 503
    const unconfigured = await fetch(`${baseUrl}/api/games`, { method: "POST" });
    assert.equal(unconfigured.status, 503);
    assert.deepEqual(await unconfigured.json(), { error: "story_unconfigured" });

    // 未知 /api 路徑與不支援的方法皆回傳 404
    const notFoundGet = await fetch(`${baseUrl}/api/does-not-exist`);
    assert.equal(notFoundGet.status, 404);
    assert.deepEqual(await notFoundGet.json(), { error: "API route not found" });

    const notFoundMethod = await fetch(`${baseUrl}/api/health`, { method: "POST" });
    assert.equal(notFoundMethod.status, 404);
    assert.deepEqual(await notFoundMethod.json(), { error: "API route not found" });

    // 無效 JSON（語法錯誤與頂層純量字串）回傳 400 invalid_json
    for (const badBody of ["{invalid", "\"primitive\""]) {
      const invalidJson = await fetch(`${baseUrl}/api/games/any/actions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: badBody
      });
      assert.equal(invalidJson.status, 400, badBody);
      assert.deepEqual(await invalidJson.json(), { error: "invalid_json" });
    }

    // 超過 100kb 上限回傳 413 body_too_large
    const oversized = await fetch(`${baseUrl}/api/games`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ padding: "x".repeat(105 * 1024) })
    });
    assert.equal(oversized.status, 413);
    assert.deepEqual(await oversized.json(), { error: "body_too_large" });

    // 100kb 以內的合法 JSON 不會觸發 body_too_large
    const withinLimit = await fetch(`${baseUrl}/api/games`, {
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
    const created = await fetch(`${baseUrl}/api/games`, { method: "POST" });
    assert.equal(created.status, 201);
    const view = await created.json();
    assert.equal(view.node.id, "demo");
    assert.deepEqual(view.node.choices.map((choice: { id: string }) => choice.id), ["interact"]);
  });

  await withRunningServer({ ENABLE_GAME_DEMO: "0" }, async baseUrl => {
    const res = await fetch(`${baseUrl}/api/games`, { method: "POST" });
    assert.equal(res.status, 503);
    assert.deepEqual(await res.json(), { error: "story_unconfigured" });
  });
});

test("server.js：GAME_STORY_FILE 載入外部劇情且優先於 ENABLE_GAME_DEMO=1", async () => {
  await withRunningServer({ GAME_STORY_FILE: fixtureStory, ENABLE_GAME_DEMO: "1" }, async baseUrl => {
    const created = await fetch(`${baseUrl}/api/games`, { method: "POST" });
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
