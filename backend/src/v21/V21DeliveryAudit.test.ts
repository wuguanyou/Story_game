import assert from "node:assert/strict";
import test from "node:test";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { compileBundle, syntheticBundle } from "./V21Bundle.js";
import { auditDelivery } from "./V21DeliveryAudit.js";

test("2.1 delivery audit: pending text remains visible; ready missing files and wrong case fail", () => {
  const dir = mkdtempSync(join(tmpdir(), "v21-delivery-"));
  try {
    mkdirSync(join(dir, "assets"));
    const bundle = syntheticBundle();
    bundle.story.assets.push({ id: "portrait", kind: "portrait", path: "/assets/A-i.PNG" });
    bundle.story.scenes[0].lines[0].portrait = "portrait";
    let report = auditDelivery(compileBundle(bundle), dir);
    assert.equal(report.assets.errors.length, 0);
    assert.equal(report.assets.warnings.length, 1);
    assert.equal(report.pendingEvents.length, bundle.story.events.length);
    assert.deepEqual(report.pendingEndings, ["good", "normal", "bad"]);
    assert.deepEqual(report.pendingScenes, ["fixtureAfterMain"]);

    bundle.story.scenes[0].assetStatus = "ready";
    report = auditDelivery(compileBundle(bundle), dir);
    assert.equal(report.assets.errors.length, 1);
    assert.equal(report.assets.warnings.length, 0);
    writeFileSync(join(dir, "assets", "A-i.PNG"), "synthetic file");
    report = auditDelivery(compileBundle(bundle), dir);
    assert.equal(report.assets.errors.length, 0);
    assert.deepEqual(report.pendingScenes, []);
    bundle.story.assets[0].path = "/assets/A-i.png";
    report = auditDelivery(compileBundle(bundle), dir);
    assert.match(report.assets.errors[0], /大小寫不符/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
