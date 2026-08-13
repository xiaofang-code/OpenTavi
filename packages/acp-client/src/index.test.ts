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

  const plan = projectAcpUpdate({
    sessionUpdate: "plan",
    entries: [{ content: "read file", status: "pending" }],
  });
  assert.ok(plan);
  assert.equal(plan.type, "message.agent");
  assert.equal((plan.payload as { kind?: string }).kind, "plan");

  const cmds = projectAcpUpdate({
    sessionUpdate: "available_commands_update",
    availableCommands: [{ name: "compact" }],
  });
  assert.ok(cmds);
  assert.equal((cmds.payload as { kind?: string }).kind, "commands");

  const mode = projectAcpUpdate({
    sessionUpdate: "current_mode_update",
    currentModeId: "ask",
  });
  assert.ok(mode);
  assert.equal((mode.payload as { mode?: string }).mode, "ask");
});

test("toMcpServers maps workspace stdio and http configs", async () => {
  const { mcpFromWorkspace, toMcpServers } = await import("./index.ts");
  const listed = await mcpFromWorkspace(
    {
      async mcpConfig() {
        return [
          { name: "local", command: "node", args: ["s.js"] },
          { name: "remote", url: "http://127.0.0.1:9/mcp" },
        ];
      },
    },
    "ws-1",
  );
  const mapped = toMcpServers(listed);
  assert.equal(mapped.length, 2);
  assert.equal("command" in mapped[0] ? mapped[0].command : "", "node");
  assert.equal(
    "url" in mapped[1] ? mapped[1].url : "",
    "http://127.0.0.1:9/mcp",
  );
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
