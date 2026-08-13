import assert from "node:assert/strict";
import { test } from "node:test";
import { REMOTE_SURFACE } from "./index.ts";

test("remote control surface is a PWA, not a native app", () => {
  assert.equal(REMOTE_SURFACE, "pwa");
});
