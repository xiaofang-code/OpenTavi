import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const webRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(join(webRoot, "package.json"));

test("tsx resolves workspace NodeNext .js specifiers", () => {
  const tsx = pathToFileURL(require.resolve("tsx")).href;
  const loaded = spawnSync(
    process.execPath,
    [
      "--import",
      tsx,
      "--input-type=module",
      "-e",
      "await import('@opentavi/event-bus')",
    ],
    { cwd: webRoot, encoding: "utf8" },
  );
  assert.equal(loaded.status, 0, loaded.stderr || loaded.stdout);
});

test("vite entry uses tsx and config still imports the host", () => {
  const pkg = JSON.parse(readFileSync(join(webRoot, "package.json"), "utf8"));
  assert.equal(pkg.scripts.dev, "node ./scripts/vite.mjs");
  const launcher = readFileSync(join(webRoot, "scripts", "vite.mjs"), "utf8");
  assert.match(launcher, /--import/);
  assert.match(launcher, /tsx/);
  const config = readFileSync(join(webRoot, "vite.config.ts"), "utf8");
  assert.match(config, /createWebApp/);
  assert.match(config, /from "\.\/src\/host\.ts"/);
});
