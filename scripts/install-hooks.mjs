#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const hooks = path.join(root, ".githooks");
const result = spawnSync("git", ["config", "core.hooksPath", hooks], {
  cwd: root,
  encoding: "utf8",
});
if (result.status !== 0) {
  console.error(result.stderr || "git config failed");
  process.exit(result.status ?? 1);
}
console.log(`core.hooksPath = ${hooks}`);
