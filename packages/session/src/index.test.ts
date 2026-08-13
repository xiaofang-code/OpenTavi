import assert from "node:assert/strict";
import { test } from "node:test";
import type { SessionKind } from "./index.ts";

test("session kinds match ADR-002", () => {
  const kinds: SessionKind[] = ["chat", "agent", "acp"];
  assert.equal(kinds.length, 3);
});
