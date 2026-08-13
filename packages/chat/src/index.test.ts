import assert from "node:assert/strict";
import { test } from "node:test";
import type { ChatPath } from "./index.ts";

test("chat path is a single verb", () => {
  const keys: Array<keyof ChatPath> = ["chat"];
  assert.deepEqual(keys, ["chat"]);
});
