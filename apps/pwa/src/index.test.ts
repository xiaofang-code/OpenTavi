import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { REMOTE_SURFACE } from "./index.ts";

test("remote control surface is a PWA, not a native app", () => {
  assert.equal(REMOTE_SURFACE, "pwa");
});

test("main talks to the daemon over createHttpRemotePort", () => {
  const main = readFileSync(
    join(dirname(fileURLToPath(import.meta.url)), "main.ts"),
    "utf8",
  );
  assert.match(main, /createHttpRemotePort/);
  assert.doesNotMatch(main, /createInProcessPort/);
});
