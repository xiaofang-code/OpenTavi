import assert from "node:assert/strict";
import { test } from "node:test";
import { isDurable } from "./index.ts";

test("message.delta is not durable", () => {
  assert.equal(isDurable("message.delta"), false);
  assert.equal(isDurable("message.user"), true);
});
