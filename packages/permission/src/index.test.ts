import assert from "node:assert/strict";
import { test } from "node:test";
import { PERMISSION_POLICIES } from "./index.ts";

test("first-period policies are Always / Never / ConfirmRisky", () => {
  assert.deepEqual(
    [...PERMISSION_POLICIES],
    ["always", "never", "confirm_risky"],
  );
});
