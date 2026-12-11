import 'dotenv/config';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadStory } from './game/loadStory.js';
import express from 'express';
import { gameRoutes } from './game/GameRoutes.js';
import { compileStory } from './game/StorySystem.js';
import { demoStory } from './game/DemoStory.js';
import { V2_CANDIDATE_PROFILES } from './v2/V2CandidateProfiles.js';
import { v2GameRoutes } from './v2/V2Routes.js';
import { loadV2Story } from './v2/V2Story.js';
import { candidateRoutes } from './v21/V21CandidateRoutes.js';
import { loadBundle } from './v21/V21Bundle.js';

const app = express();
const port = Number(process.env.PORT || 3001);
const currentDir = path.dirname(fileURLToPath(import.meta.url));
const frontendDist = path.resolve(currentDir, '../../frontend/dist');
app.disable('x-powered-by');
app.use(express.json({ limit: '100kb' }));

app.get('/api/health', (_req, res) => res.json({ status: 'ok', service: 'interactive-story-api' }));
app.get('/api/version', (_req, res) => res.json({ name: '植心溫室', version: process.env.V21_BUNDLE_FILE ? '2.1' : '2.0', days: process.env.V21_BUNDLE_FILE ? 7 : 21 }));

const storyFile = process.env.GAME_STORY_FILE;
const story = storyFile ? loadStory(storyFile)
  : process.env.ENABLE_GAME_DEMO === '1' ? compileStory(demoStory) : undefined;
app.use('/api/games', gameRoutes(story));

// V2 只在明確選用候選設定檔時啟用。候選設定檔不是已核定的正式規則。
const v2Profile = process.env.V2_CANDIDATE_PROFILE;
if (v2Profile && !Object.hasOwn(V2_CANDIDATE_PROFILES, v2Profile)) {
  throw new Error(`未知的 V2_CANDIDATE_PROFILE：${v2Profile}`);
}
const v2StoryFile = process.env.V2_STORY_FILE;
app.use('/api/v2/games', v2GameRoutes(v2Profile
  ? {
    profile: v2Profile, candidates: V2_CANDIDATE_PROFILES[v2Profile],
    story: v2StoryFile ? loadV2Story(v2StoryFile) : undefined
  }
  : undefined));
const v21BundleFile = process.env.V21_BUNDLE_FILE;
if (v21BundleFile) app.use('/api/v21/games', candidateRoutes(loadBundle(v21BundleFile)));
else app.use('/api/v21/games', (_req, res) => res.status(503).json({ error: 'v21_unconfigured' }));
app.use('/api', (_req, res) => res.status(404).json({ error: 'API route not found' }));

if (existsSync(frontendDist)) {
  app.use(express.static(frontendDist));
  app.get(/.*/, (_req, res) => res.sendFile(path.join(frontendDist, 'index.html')));
}

app.use((error, _req, res, _next) => {
  if (error.type === 'entity.parse.failed') return res.status(400).json({ error: 'invalid_json' });
  if (error.type === 'entity.too.large') return res.status(413).json({ error: 'body_too_large' });
  console.error(error);
  return res.status(500).json({ error: 'internal_error' });
});
app.listen(port, '0.0.0.0', () => console.log('Server listening on port ' + port));
