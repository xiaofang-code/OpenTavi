import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const installer = path.join(here, "install-hooks.mjs");

test("hooks:install points core.hooksPath at tracked .githooks", () => {
  const result = spawnSync(process.execPath, [installer], {
    cwd: root,
    encoding: "utf8",
  });
  assert.equal(result.status, 0, result.stderr + result.stdout);
  assert.match(result.stdout, /core\.hooksPath/);
  assert.match(result.stdout, /pre-push/);

  const hooksPath = spawnSync("git", ["config", "--get", "core.hooksPath"], {
    cwd: root,
    encoding: "utf8",
  });
  assert.match(hooksPath.stdout.replace(/\\/g, "/"), /\.githooks/);
  assert.ok(existsSync(path.join(root, ".githooks", "pre-commit")));
  assert.ok(existsSync(path.join(root, ".githooks", "pre-push")));
});
