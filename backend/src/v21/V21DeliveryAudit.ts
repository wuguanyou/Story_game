// Reuse the existing V2 filesystem audit instead of maintaining two path validators.
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import type { CandidateRouteOptions } from "./V21CandidateRoutes.js";
import type { StoryInput } from "./V21Story.js";

type AssetAudit = { errors: string[]; warnings: string[]; total: number };
const require = createRequire(import.meta.url);
const { checkAssets } = require("../../../scripts/check-v2-assets.cjs") as {
  checkAssets(story: StoryInput, publicDir: string): AssetAudit
};
const defaultPublicDir = fileURLToPath(new URL("../../../frontend/public/", import.meta.url));

/** Only accepts options from the validated bundle loader. Pending content is not an import error. */
export function auditDelivery(options: CandidateRouteOptions, publicDir = defaultPublicDir) {
  const story = options.story as StoryInput;
  const assets = checkAssets(story, publicDir);
  const pendingEvents = story.events.filter(event => event.dialogueStatus !== "ready").map(event => event.id);
  const pendingEndings = Object.entries(story.endings).filter(([, ending]) => ending.dialogueStatus !== "ready").map(([id]) => id);
  const pendingScenes = story.scenes.filter(scene => scene.assetStatus !== "ready").map(scene => scene.id);
  return { assets, pendingEvents, pendingEndings, pendingScenes };
}
