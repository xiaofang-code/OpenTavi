import assert from "node:assert/strict";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { createEventBus } from "@opentavi/event-bus";
import { createPermissionGate } from "@opentavi/permission";
import {
  ACP_PROTOCOL,
  createAcpClient,
  pickPermissionOption,
  projectAcpUpdate,
} from "./index.ts";

const fixture = join(
  dirname(fileURLToPath(import.meta.url)),
  "fixture-agent.mjs",
);

test("ACP client is locked to protocol v1", () => {
  assert.equal(ACP_PROTOCOL, 1);
});

test("projectAcpUpdate maps message and tool updates", () => {
  const chunk = projectAcpUpdate({
    sessionUpdate: "agent_message_chunk",
    content: { type: "text", text: "hi" },
  });
  assert.equal(chunk?.type, "message.delta");
  assert.deepEqual(chunk?.payload, { text: "hi" });

  const started = projectAcpUpdate({
    sessionUpdate: "tool_call",
    toolCallId: "c1",
    name: "bash",
    rawInput: { command: "ls" },
  });
  assert.equal(started?.type, "tool.started");

  const done = projectAcpUpdate({
    sessionUpdate: "tool_call_update",
    toolCallId: "c1",
    status: "completed",
  });
  assert.equal(done?.type, "tool.completed");
});

test("pickPermissionOption maps gate decisions", () => {
  const options = [
    { optionId: "allow", kind: "allow_once" },
    { optionId: "reject", kind: "reject_once" },
  ];
  assert.deepEqual(pickPermissionOption(options, "allow"), {
    outcome: "selected",
    optionId: "allow",
  });
  assert.deepEqual(pickPermissionOption(options, "deny"), {
    outcome: "cancelled",
  });
});

async function runPrompt(policy: "always" | "never") {
  const bus = createEventBus();
  const gate = createPermissionGate({ policy, bus });
  const acp = createAcpClient({ bus, gate });
  const seen: string[] = [];
  bus.subscribe("s1", 0, (event) => seen.push(event.type));
  try {
    await acp.start({
      sessionId: "s1",
      cwd: process.cwd(),
      agentCommand: [process.execPath, fixture],
      mcp: [{ name: "demo", command: "echo", args: ["ok"] }],
    });
    await acp.prompt("s1", "hello");
    return seen;
  } finally {
    await acp.close("s1");
  }
}

test("stdio fixture prompt → tool → allow → output", async () => {
  const seen = await runPrompt("always");
  assert.ok(seen.includes("message.user"));
  assert.ok(seen.includes("message.delta"));
  assert.ok(seen.includes("tool.started"));
  assert.ok(seen.includes("tool.completed"));
  assert.ok(!seen.includes("tool.failed"));
});

test("stdio fixture permission deny fails the tool", async () => {
  const seen = await runPrompt("never");
  assert.ok(seen.includes("tool.started"));
  assert.ok(seen.includes("tool.failed"));
});
