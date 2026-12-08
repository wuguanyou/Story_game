// 僅供本機 2.1 候選試玩；絕不由正式 server.js 匯入。
import express from "express";
import { candidateRoutes } from "./V21CandidateRoutes.js";
import { compileBundle, loadBundle, syntheticBundle } from "./V21Bundle.js";

const args = process.argv.slice(2);
if (args.length && (args.length !== 2 || args[0] !== "--bundle" || !args[1])) throw new Error("用法：dev:v21 [--bundle <檔案>]");
const options = args.length ? loadBundle(args[1]) : { ...compileBundle(syntheticBundle()), profile: "synthetic-preview" };
const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "100kb" }));
app.use("/api/v21/games", candidateRoutes(options));
app.listen(3001, "127.0.0.1", () => console.log("2.1 local candidate preview: http://127.0.0.1:3001 (" + options.profile + ")"));
