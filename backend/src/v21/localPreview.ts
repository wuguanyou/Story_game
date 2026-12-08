// 僅供本機 2.1 候選試玩；絕不由正式 server.js 匯入。
import express from "express";
import { fixture, syntheticEndings } from "./V21SyntheticFixture.js";
import { candidateRoutes } from "./V21CandidateRoutes.js";
import { createStoryTemplate } from "./V21Story.js";

const rules = fixture();
const story = createStoryTemplate(rules);
story.source = "synthetic-local-preview";
 // 明確標示的測試演出，驗證播放順序與瀏覽器重整；不是正式文本。
story.speakers.push({ id: "fixture", name: "測試旁白" });
story.scenes.push({
  id: "fixtureAfterMain", name: "合成演出驗收", assetStatus: "pending", background: null, audio: [],
  lines: [{ speaker: "fixture", text: "此段僅用於驗證續玩與演出紀錄。", portrait: null, audio: null }]
});
story.events.find(event => event.id === "main-1-daily")!.choices.next.afterScenes = ["fixtureAfterMain"];

const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "100kb" }));
app.use("/api/v21/games", candidateRoutes({
  rules, story, endings: syntheticEndings, profile: "synthetic-preview",
  personality: { mapping: {}, unmapped: "unscored", tie: "fallback", fallback: ["I","S","F","J"] }
}));
app.listen(3001, "127.0.0.1", () => console.log("2.1 synthetic local preview: http://127.0.0.1:3001"));
