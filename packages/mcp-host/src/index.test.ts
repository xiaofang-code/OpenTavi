import assert from "node:assert/strict";
import { test } from "node:test";
import { MCP_PROTOCOL, MCP_TRANSPORTS } from "./index.ts";

test("MCP is locked to 2026-07-28 with two transports", () => {
  assert.equal(MCP_PROTOCOL, "2026-07-28");
  assert.deepEqual([...MCP_TRANSPORTS], ["stdio", "streamable-http"]);
});
