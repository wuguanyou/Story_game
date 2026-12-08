const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { checkAssets } = require('./check-v2-assets.cjs');

function fixture(t, fileName, registeredPath, status = 'pending') {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'v2-assets-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const folder = path.join(root, 'assets', 'characters');
  fs.mkdirSync(folder, { recursive: true });
  if (fileName) fs.writeFileSync(path.join(folder, fileName), 'fixture');
  const story = {
    assets: [{ id: 'A-i', kind: 'portrait', path: registeredPath }],
    scenes: [{ id: 'scene1', assetStatus: status, background: null, audio: [], lines: [{ portrait: 'A-i', audio: null }] }],
  };
  return { root, story };
}

test('accepts an existing path with exact case', t => {
  const { root, story } = fixture(t, 'A-i.PNG', '/assets/characters/A-i.PNG', 'ready');
  assert.deepEqual(checkAssets(story, root), { errors: [], warnings: [], total: 1 });
});

test('missing pending artwork warns without blocking development', t => {
  const { root, story } = fixture(t, null, '/assets/characters/A-i.PNG');
  const result = checkAssets(story, root);
  assert.equal(result.errors.length, 0);
  assert.match(result.warnings[0], /scene1/);
});

test('missing ready artwork fails', t => {
  const { root, story } = fixture(t, null, '/assets/characters/A-i.PNG', 'ready');
  const result = checkAssets(story, root);
  assert.equal(result.errors.length, 1);
  assert.match(result.errors[0], /找不到檔案/);
});

test('case mismatch fails on Windows as well as Linux', t => {
  const { root, story } = fixture(t, 'A-i.PNG', '/assets/characters/A-i.png');
  const result = checkAssets(story, root);
  assert.equal(result.errors.length, 1);
  assert.match(result.errors[0], /大小寫不符/);
});

test('invalid paths and empty files fail', t => {
  const { root, story } = fixture(t, 'A-i.PNG', '/assets/characters/../A-i.PNG');
  assert.match(checkAssets(story, root).errors[0], /不合法/);
  story.assets[0].path = '/assets/characters/A-i.PNG';
  fs.writeFileSync(path.join(root, 'assets', 'characters', 'A-i.PNG'), '');
  assert.match(checkAssets(story, root).errors[0], /大小為零/);
});
