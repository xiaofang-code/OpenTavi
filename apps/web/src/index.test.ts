import assert from "node:assert/strict";
import { test } from "node:test";
import { WORKBENCH_SHELL } from "./index.ts";

test("first-period workbench is a web shell, not Electron", () => {
  assert.equal(WORKBENCH_SHELL, "web");
});
