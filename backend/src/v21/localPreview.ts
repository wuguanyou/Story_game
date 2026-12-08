// 僅供本機 2.1 候選試玩；絕不由正式 server.js 匯入。
import express from "express";
import { fixture, syntheticEndings } from "./V21SyntheticFixture.js";
import { candidateRoutes } from "./V21CandidateRoutes.js";
import { createStoryTemplate } from "./V21Story.js";

const rules = fixture();
const story = createStoryTemplate(rules);
story.source = "synthetic-local-preview";
const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "100kb" }));
app.use("/api/v21/games", candidateRoutes({
  rules, story, endings: syntheticEndings, profile: "synthetic-preview",
  personality: { mapping: {}, unmapped: "unscored", tie: "fallback", fallback: ["I","S","F","J"] }
}));
app.listen(3001, "127.0.0.1", () => console.log("2.1 synthetic local preview: http://127.0.0.1:3001"));
