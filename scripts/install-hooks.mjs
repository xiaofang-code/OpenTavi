#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const inside = spawnSync("git", ["rev-parse", "--is-inside-work-tree"], {
  cwd: root,
  encoding: "utf8",
});
if (inside.status !== 0 || inside.stdout.trim() !== "true") {
  process.exit(0);
}

const common = spawnSync(
  "git",
  ["rev-parse", "--path-format=absolute", "--git-common-dir"],
  {
    cwd: root,
    encoding: "utf8",
  },
);
const commonDir = (common.stdout || "").trim();
// Always point at the primary checkout's .githooks, not a disposable worktree.
const primaryRoot = path.resolve(commonDir, "..");
const sourceHooks = path.join(root, ".githooks");
const hooks = path.join(primaryRoot, ".githooks");
mkdirSync(hooks, { recursive: true });
if (existsSync(sourceHooks)) {
  for (const name of readdirSync(sourceHooks)) {
    if (name.startsWith(".")) continue;
    copyFileSync(path.join(sourceHooks, name), path.join(hooks, name));
  }
}
const result = spawnSync("git", ["config", "core.hooksPath", hooks], {
  cwd: root,
  encoding: "utf8",
});
if (result.status !== 0) {
  console.error(result.stderr || "git config failed");
  process.exit(result.status ?? 1);
}

const installed = existsSync(hooks)
  ? readdirSync(hooks).filter((name) => !name.startsWith("."))
  : [];

console.log(`core.hooksPath = ${hooks}`);
console.log(
  `git-common-dir = ${commonDir} (all worktrees share this + hooksPath)`,
);
console.log(`hooks: ${installed.join(", ") || "(none)"}`);
console.log(
  ".git/hooks/*.sample is unused while core.hooksPath points at .githooks",
);
