// Read-only audit of V2's registered public assets. Pending artwork remains non-blocking.
const fs = require('node:fs');
const path = require('node:path');

function inspectPath(publicDir, assetPath) {
  if (typeof assetPath !== 'string' || !/^\/assets\/(?:[A-Za-z0-9_][A-Za-z0-9_.-]*\/)*[A-Za-z0-9_][A-Za-z0-9_.-]*$/.test(assetPath)) {
    return { problem: '不合法的素材路徑', invalid: true };
  }
  let current = publicDir;
  const parts = assetPath.slice(1).split('/');
  for (const [index, part] of parts.entries()) {
    const entries = fs.readdirSync(current, { withFileTypes: true });
    const entry = entries.find(item => item.name === part);
    if (!entry) {
      const similar = entries.find(item => item.name.toLowerCase() === part.toLowerCase());
      return similar
        ? { problem: `大小寫不符：${part} / ${similar.name}`, invalid: true }
        : { problem: '找不到檔案', invalid: false };
    }
    const last = index === parts.length - 1;
    if (last ? !entry.isFile() : !entry.isDirectory()) return { problem: '素材路徑不是一般檔案或目錄', invalid: true };
    current = path.join(current, part);
  }
  if (fs.statSync(current).size === 0) return { problem: '檔案大小為零', invalid: true };
  return null;
}

function checkAssets(story, publicDir) {
  if (!Array.isArray(story.assets) || !Array.isArray(story.scenes)) throw new Error('劇情缺少 assets 或 scenes 陣列');
  const usage = new Map();
  for (const scene of story.scenes) {
    const ids = [scene.background, ...(scene.audio ?? []), ...(scene.lines ?? []).flatMap(line => [line.portrait, line.audio])];
    for (const id of new Set(ids.filter(Boolean))) {
      const scenes = usage.get(id) ?? [];
      scenes.push(scene);
      usage.set(id, scenes);
    }
  }
  const errors = [], warnings = [];
  for (const asset of story.assets) {
    const issue = inspectPath(publicDir, asset.path);
    if (!issue) continue;
    const scenes = usage.get(asset.id) ?? [];
    const usedBy = scenes.map(scene => scene.id).join('、') || '未引用';
    const message = `${asset.id} (${asset.path})：${issue.problem}；場景：${usedBy}`;
    // Broken paths and ready scenes are failures. Missing unfinished/unused assets are warnings.
    (issue.invalid || scenes.some(scene => scene.assetStatus === 'ready') ? errors : warnings).push(message);
  }
  return { errors, warnings, total: story.assets.length };
}

if (require.main === module) {
  try {
    const root = path.resolve(__dirname, '..');
    const storyPath = process.argv[2] ?? path.join(root, 'backend', 'stories', 'v2-story.json');
    const story = JSON.parse(fs.readFileSync(storyPath, 'utf8').replace(/^\uFEFF/, ''));
    const result = checkAssets(story, path.join(root, 'frontend', 'public'));
    for (const warning of result.warnings) console.warn(`警告：${warning}`);
    for (const error of result.errors) console.error(`錯誤：${error}`);
    console.log(`素材路徑檢查：${result.total} 筆，${result.errors.length} 錯誤、${result.warnings.length} 警告。`);
    if (result.errors.length) process.exitCode = 1;
  } catch (error) {
    console.error(`素材檢查失敗：${error.message}`);
    process.exitCode = 1;
  }
}

module.exports = { checkAssets };
