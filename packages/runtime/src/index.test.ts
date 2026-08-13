import assert from "node:assert/strict";
import { test } from "node:test";
import type { RuntimeAdapter, SkillsDirs } from "./index.ts";

test("runtime package exports adapter + skills dirs", () => {
  const names: Array<keyof RuntimeAdapter | keyof SkillsDirs> = [
    "start",
    "prompt",
    "cancel",
    "listSkillPaths",
  ];
  assert.equal(names.length, 4);
});
