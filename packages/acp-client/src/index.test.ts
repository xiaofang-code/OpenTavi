import assert from "node:assert/strict";
import { test } from "node:test";
import { ACP_PROTOCOL } from "./index.ts";

test("ACP client is locked to protocol v1", () => {
  assert.equal(ACP_PROTOCOL, 1);
});
