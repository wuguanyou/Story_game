import { writeFileSync } from "node:fs";
import { loadBundle, syntheticBundle } from "./V21Bundle.js";
import { auditDelivery } from "./V21DeliveryAudit.js";

const [command, path, ...rest] = process.argv.slice(2);
try {
  if (!path || rest.length || !["template", "check"].includes(command)) throw new Error("用法：v21:bundle -- template <檔案> 或 check <檔案>");
  if (command === "template") {
    // 不覆蓋組員已填寫的檔案。
    writeFileSync(path, JSON.stringify(syntheticBundle(), null, 2) + "\n", { encoding: "utf8", flag: "wx" });
    console.log("已輸出合成範例：" + path);
  } else {
    const report = auditDelivery(loadBundle(path));
    for (const warning of report.assets.warnings) console.warn("素材警告：" + warning);
    for (const error of report.assets.errors) console.error("素材錯誤：" + error);
    console.log("待交付事件：" + report.pendingEvents.length + "（" + report.pendingEvents.join("、") + "）");
    console.log("待交付結局：" + report.pendingEndings.length + "（" + report.pendingEndings.join("、") + "）");
    console.log("待確認素材場景：" + report.pendingScenes.length + "（" + report.pendingScenes.join("、") + "）");
    console.log("素材路徑：" + report.assets.total + " 筆；" + report.assets.errors.length + " 錯誤、" + report.assets.warnings.length + " 警告。");
    if (report.assets.errors.length) process.exitCode = 1;
    else console.log("2.1 候選資料結構與交叉引用檢查通過（不代表內容已交付、數值平衡或正式驗收完成）。");
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
