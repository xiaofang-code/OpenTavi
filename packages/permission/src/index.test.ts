import assert from "node:assert/strict";
import { test } from "node:test";
import {
  classifyTool,
  createPermissionGate,
  PERMISSION_POLICIES,
} from "./index.ts";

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

test("restore expires old records; remember is permanent", async () => {
  const now = () => 10_000;
  const gate = createPermissionGate({ timeoutMs: 1_000, now });
  gate.restore([
    {
      req: { id: "old", sessionId: "s", toolName: "write", args: {} },
      expiresAt: 9_000,
    },
    {
      req: { id: "live", sessionId: "s", toolName: "bash", args: {} },
      expiresAt: 12_000,
    },
  ]);
  assert.equal(
    await gate.request({
      id: "old",
      sessionId: "s",
      toolName: "write",
      args: {},
    }),
    "deny",
  );
  assert.equal(
    gate.getPending().some((p) => p.id === "live"),
    true,
  );
  gate.resolve("live", "allow");
  gate.remember({ toolName: "write" });
  assert.equal(
    await gate.request({
      id: "later",
      sessionId: "s2",
      toolName: "write",
      args: {},
    }),
    "allow",
  );
});
