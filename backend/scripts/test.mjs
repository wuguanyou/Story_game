import { spawnSync } from "node:child_process";
import { readdirSync, realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";

const TEST_FILE_PATTERN = /\.test\.(?:[cm]?js|ts)$/;

export function collectTestFiles(directory = "src") {
  const files = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const fullPath = `${directory}/${entry.name}`;
    if (entry.isDirectory()) {
      files.push(...collectTestFiles(fullPath));
    } else if (entry.isFile() && TEST_FILE_PATTERN.test(entry.name)) {
      files.push(fullPath);
    }
  }
  return files.sort();
}

const isMain = Boolean(process.argv[1])
  && realpathSync.native(process.argv[1]) === realpathSync.native(fileURLToPath(import.meta.url));

if (isMain) {
  const directory = "src";
  const files = collectTestFiles(directory);

  if (files.length === 0) {
    throw new Error(`No test files found in ${directory}`);
  }

  const result = spawnSync(process.execPath, ["--import", "tsx", "--test", ...files], {
    stdio: "inherit"
  });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
}
