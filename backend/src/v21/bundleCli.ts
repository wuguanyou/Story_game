import { writeFileSync } from "node:fs";
import { loadBundle, syntheticBundle } from "./V21Bundle.js";

const [command, path, ...rest] = process.argv.slice(2);
try {
  if (!path || rest.length || !["template", "check"].includes(command)) throw new Error("用法：v21:bundle -- template <檔案> 或 check <檔案>");
  if (command === "template") {
    // 不覆蓋組員已填寫的檔案。
    writeFileSync(path, JSON.stringify(syntheticBundle(), null, 2) + "\n", { encoding: "utf8", flag: "wx" });
    console.log("已輸出合成範例：" + path);
  } else {
    loadBundle(path);
    console.log("2.1 候選資料結構與交叉引用檢查通過（不代表平衡與正式驗收完成）。");
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
