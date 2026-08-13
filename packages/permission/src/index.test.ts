import assert from "node:assert/strict";
import { test } from "node:test";
import { classifyTool, PERMISSION_POLICIES } from "./index.ts";

test("first-period policies are Always / Never / ConfirmRisky", () => {
  assert.deepEqual(
    [...PERMISSION_POLICIES],
    ["always", "never", "confirm_risky"],
  );
});

test("classifyTool never skips MCP writes", () => {
  assert.equal(classifyTool("mcp:jira/createIssue").risk, "high");
  assert.equal(classifyTool("read").risk, "low");
  assert.equal(classifyTool("bash").risk, "high");
});
