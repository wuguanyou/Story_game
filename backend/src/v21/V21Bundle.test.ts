import assert from "node:assert/strict";
import test from "node:test";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { compileBundle, compileEndingConfig, expectedMappingKeys, loadBundle, syntheticBundle } from "./V21Bundle.js";
import { createCandidateEngine, resolveEnding } from "./V21CandidateEngine.js";
import { syntheticEndings } from "./V21SyntheticFixture.js";

test("2.1 bundle: JSON round trip and complete scoring catalog", () => {
  const example = syntheticBundle();
  const options = compileBundle(JSON.parse(JSON.stringify(example)));
  assert.equal(options.profile, "candidate-import");
  assert.deepEqual(Object.keys(options.personality.mapping), expectedMappingKeys(options.rules));
  const state = createCandidateEngine(options.rules).create();
  assert.equal(resolveEnding(state, options.endings), resolveEnding(state, syntheticEndings));
  const good = { ...state, cores: { K1: true, K2: true, K3: true } };
  assert.equal(resolveEnding(good, options.endings), "good");
  const bad = { ...good, patients: { ...good.patients, A: { H: 100, T: 0, R: 100 } } };
  assert.equal(resolveEnding(bad, options.endings), "bad");
});

test("2.1 bundle: rejects missing or unknown mapping, invalid story and missing ending conditions", () => {
  const b = syntheticBundle();
  const { [expectedMappingKeys(b.rules)[0]]: _missing, ...mapping } = b.personality.mapping;
  assert.throws(() => compileBundle({ ...b, personality: { ...b.personality, mapping } }), /缺少 1 個選項/);
  assert.throws(() => compileBundle({ ...b, personality: { ...b.personality, mapping: { ...b.personality.mapping, typo: null } } }), /不存在的選項/);
  assert.throws(() => compileBundle({ ...b, story: { ...b.story, events: [] } }), /缺少事件/);
  assert.throws(() => compileBundle({ ...b, endings: undefined }), /endings/);
  assert.throws(() => compileBundle({ ...b, endings: { ...b.endings, bad: { kind: "stat", patient: "A", stat: "R", op: "gt", value: 101 } } }), /不合法/);
  assert.throws(() => compileBundle({ ...b, endings: { ...b.endings, good: { kind: "all", conditions: [] } } }), /子條件/);
});

test("2.1 bundle: exact thresholds and explicit overlap precedence", () => {
  const state = createCandidateEngine(syntheticBundle().rules).create();
  const rules = compileEndingConfig({
    good: { kind: "stat", patient: "A", stat: "H", op: "gte", value: 40 },
    bad: { kind: "stat", patient: "B", stat: "R", op: "lt", value: 40 }, overlap: "bad"
  });
  assert.equal(resolveEnding(state, rules), "good");
  assert.equal(resolveEnding({ ...state, patients: { ...state.patients, B: { H: 40, T: 40, R: 39 } } }, rules), "bad");
});

test("2.1 bundle: local JSON file can load UTF-8 BOM, malformed file never falls back", () => {
  const dir = mkdtempSync(join(tmpdir(), "v21-bundle-")), path = join(dir, "candidate.json");
  try {
    writeFileSync(path, "\uFEFF" + JSON.stringify(syntheticBundle()), "utf8");
    assert.equal(loadBundle(path).profile, "candidate-import");
    writeFileSync(path, "not JSON");
    assert.throws(() => loadBundle(path), SyntaxError);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
