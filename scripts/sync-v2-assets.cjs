// Scan image folders and update only the V2 story asset registry.
// Usage (from the project root): node scripts/sync-v2-assets.cjs [--dry-run]
const fs = require('node:fs');
const path = require('node:path');

const ROOT = process.cwd();
const STORY = path.join(ROOT, 'backend', 'stories', 'v2-story.json');
const PUBLIC = path.join(ROOT, 'frontend', 'public');
const FOLDERS = [
  { dir: 'assets/characters', kind: 'portrait' },
  { dir: 'assets/backgrounds', kind: 'background' },
];
const IMAGE_EXT = /\.(png|jpe?g|webp|avif|gif)$/i;
const VALID_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;

function main() {
  const dryRun = process.argv.includes('--dry-run');
  const raw = fs.readFileSync(STORY, 'utf8');
  const hasBom = raw.startsWith('\uFEFF');
  const story = JSON.parse(hasBom ? raw.slice(1) : raw);
  if (!Array.isArray(story.assets)) throw new Error('v2-story.json 缺少 assets 陣列。');
  const assets = story.assets.slice();
  const byId = new Map();
  for (const asset of assets) {
    if (!asset || typeof asset.id !== 'string') throw new Error('素材登記格式錯誤。');
    const key = asset.id.toLowerCase();
    if (byId.has(key)) throw new Error(`素材 ID 重複：${asset.id}`);
    byId.set(key, asset);
  }
  const scanned = new Map();
  const added = [];
  for (const { dir, kind } of FOLDERS) {
    const folder = path.join(PUBLIC, dir);
    const files = fs.readdirSync(folder, { withFileTypes: true })
      .filter(e => e.isFile() && IMAGE_EXT.test(e.name))
      .sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
    for (const file of files) {
      const id = file.name.slice(0, -path.extname(file.name).length);
      const asset = { id, kind, path: `/${dir}/${file.name}` };
      if (!VALID_ID.test(id)) throw new Error(`檔名不符合素材 ID 規則：${file.name}（請使用英數、底線或連字號，最長 64 字元）`);
      const key = id.toLowerCase();
      if (scanned.has(key)) throw new Error(`圖片名稱衝突：${scanned.get(key)} 與 ${asset.path}，請改用不同檔名。`);
      scanned.set(key, asset.path);
      const existing = byId.get(key);
      if (existing) {
        if (existing.id !== id || existing.kind !== kind || existing.path !== asset.path) {
          throw new Error(`素材 ID ${id} 與既有登記衝突：${existing.path} / ${asset.path}。請先確認名稱或舊登記。`);
        }
        continue;
      }
      assets.push(asset);
      byId.set(key, asset);
      added.push(asset);
    }
  }
  // Preserve explicit aliases, audio, and existing registrations. Report missing files.
  for (const asset of assets) {
    if ((asset.kind === 'portrait' || asset.kind === 'background') && typeof asset.path === 'string' && asset.path.startsWith('/assets/')) {
      const local = path.resolve(PUBLIC, '.' + asset.path);
      if (!local.startsWith(PUBLIC + path.sep) || !fs.existsSync(local)) {
        console.warn(`警告：已登記但找不到圖片 ${asset.id}：${asset.path}`);
      }
    }
  }
  if (!added.length) {
    console.log('素材已同步，沒有需要新增的登記。');
    return;
  }
  // Replace only the top-level assets array, not the rest of the story text.
  const match = /^(\s*)"assets"\s*:\s*\[/m.exec(raw);
  if (!match) throw new Error('找不到 assets 陣列文字位置，未修改任何檔案。');
  const start = match.index + match[0].lastIndexOf('[');
  let depth = 0, quoted = false, escaped = false, end = -1;
  for (let i = start; i < raw.length; i++) {
    const c = raw[i];
    if (quoted) {
      if (escaped) escaped = false;
      else if (c === '\\') escaped = true;
      else if (c === '"') quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === '[') depth++;
    else if (c === ']' && --depth === 0) { end = i + 1; break; }
  }
  if (end < 0 || JSON.stringify(JSON.parse(raw.slice(start, end))) !== JSON.stringify(story.assets)) {
    throw new Error('無法安全定位 assets 陣列，未修改任何檔案。');
  }
  const newline = raw.includes('\r\n') ? '\r\n' : '\n';
  const indent = match[1].split(/\r?\n/).at(-1);
  const replacement = '[' + newline + assets.map(a => indent + '  ' + JSON.stringify(a)).join(',' + newline) + newline + indent + ']';
  const updated = raw.slice(0, start) + replacement + raw.slice(end);
  const check = JSON.parse(hasBom ? updated.slice(1) : updated);
  if (JSON.stringify(check) !== JSON.stringify({ ...story, assets })) throw new Error('安全檢查失敗，未修改任何檔案。');
  for (const a of added) console.log(`${dryRun ? '預計新增' : '新增'} ${a.id} → ${a.path}`);
  if (!dryRun) fs.writeFileSync(STORY, updated, 'utf8');
  console.log(`${dryRun ? '預檢完成，未寫入' : '同步完成'}：${added.length} 筆素材。`);
}

try { main(); }
catch (error) { console.error(`素材同步失敗：${error.message}`); process.exitCode = 1; }
