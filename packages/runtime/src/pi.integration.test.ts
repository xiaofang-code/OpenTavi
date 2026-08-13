import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import type { AssistantMessage } from "@earendil-works/pi-ai";
import { createAssistantMessageEventStream } from "@earendil-works/pi-ai";
import { createEventBus } from "@opentavi/event-bus";
import { createPermissionGate } from "@opentavi/permission";
import {
  createRuntimeAdapter,
  loadCreateAgentSession,
  PI_AGENT_EVENT_TYPES,
} from "./index.ts";
import {
  createPiSessionFactory,
  isolatedAgentDir,
  stubModelForTests,
} from "./pi-session.ts";

function usage() {
  return {
    input: 0,
    output: 0,
    cacheRead: 0,
    cacheWrite: 0,
    totalTokens: 0,
    cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
  };
}

function assistant(
  content: AssistantMessage["content"],
  stopReason: "stop" | "toolUse",
): AssistantMessage {
  return {
    role: "assistant",
    content,
    api: "openai-completions",
    provider: "openai",
    model: "opentavi-stub",
    usage: usage(),
    stopReason,
    timestamp: Date.now(),
  };
}

function scriptedStream(turns: AssistantMessage[]) {
  let i = 0;
  return () => {
    const final = turns[Math.min(i, turns.length - 1)] ?? assistant([], "stop");
    i += 1;
    const stream = createAssistantMessageEventStream();
    queueMicrotask(() => {
      stream.push({
        type: "start",
        partial: { ...final, stopReason: "pending" },
      });
      if (final.stopReason === "toolUse") {
        const tool = final.content.find((c) => c.type === "toolCall");
        if (tool && tool.type === "toolCall") {
          stream.push({
            type: "toolcall_end",
            contentIndex: 0,
            toolCall: tool,
            partial: final,
          });
        }
      } else {
        const text = final.content.find((c) => c.type === "text");
        if (text && text.type === "text") {
          stream.push({
            type: "text_delta",
            contentIndex: 0,
            delta: text.text,
            partial: final,
          });
        }
      }
      stream.push({
        type: "done",
        reason: final.stopReason === "toolUse" ? "toolUse" : "stop",
        message: final,
      });
    });
    return stream;
  };
}

test("official Pi event names do not include top-level text_delta", () => {
  assert.ok(PI_AGENT_EVENT_TYPES.includes("message_update"));
  assert.ok(PI_AGENT_EVENT_TYPES.includes("tool_execution_end"));
  assert.equal(
    (PI_AGENT_EVENT_TYPES as readonly string[]).includes("text_delta"),
    false,
  );
});

test("loadCreateAgentSession returns a factory, not null", async () => {
  const factory = await loadCreateAgentSession();
  assert.equal(typeof factory, "function");
});

test("real createAgentSession emits tool and message events on the bus", async () => {
  const cwd = mkdtempSync(join(tmpdir(), "opentavi-pi-cwd-"));
  const note = join(cwd, "note.txt");
  writeFileSync(note, "hello from disk\n");

  const bus = createEventBus();
  const gate = createPermissionGate({ policy: "always", bus });
  const seen: string[] = [];
  bus.subscribe("s1", 0, (e) => seen.push(e.type));

  const factory = createPiSessionFactory({
    model: stubModelForTests(),
    agentDir: isolatedAgentDir(),
    streamFn: scriptedStream([
      assistant(
        [
          {
            type: "toolCall",
            id: "call-read-1",
            name: "read",
            arguments: { path: note },
          },
        ],
        "toolUse",
      ),
      assistant([{ type: "text", text: "file says hello" }], "stop"),
    ]),
  });

  const adapter = createRuntimeAdapter({
    bus,
    gate,
    createSession: (input) => factory({ ...input, cwd }),
  });
  await adapter.start({
    id: "s1",
    kind: "agent",
    workspaceId: "w1",
    createdAt: new Date().toISOString(),
  });
  await adapter.prompt("s1", "read note.txt");

  assert.ok(seen.includes("message.user"));
  assert.ok(seen.includes("tool.started"));
  assert.ok(seen.includes("tool.completed") || seen.includes("tool.failed"));
  assert.ok(seen.includes("message.agent") || seen.includes("message.delta"));
});

test("workspace extension tool is called and hits the permission gate", async () => {
  const cwd = mkdtempSync(join(tmpdir(), "opentavi-pi-ext-"));
  const ext = join(
    dirname(fileURLToPath(import.meta.url)),
    "../../../examples/extensions/ping.ts",
  );

  const bus = createEventBus();
  const gate = createPermissionGate({ policy: "confirm_risky", bus });
  const seen: string[] = [];
  bus.subscribe("s1", 0, (e) => seen.push(e.type));

  const factory = createPiSessionFactory({
    model: stubModelForTests(),
    agentDir: isolatedAgentDir(),
    streamFn: scriptedStream([
      assistant(
        [
          {
            type: "toolCall",
            id: "call-ping-1",
            name: "opentavi_ping",
            arguments: { note: "ext" },
          },
        ],
        "toolUse",
      ),
      assistant([{ type: "text", text: "ponged" }], "stop"),
    ]),
  });

  const adapter = createRuntimeAdapter({
    bus,
    gate,
    createSession: (input) =>
      factory({ ...input, cwd, additionalExtensionPaths: [ext] }),
  });
  await adapter.start({
    id: "s1",
    kind: "agent",
    workspaceId: "w1",
    createdAt: new Date().toISOString(),
  });

  const prompt = adapter.prompt("s1", "ping");
  for (let i = 0; i < 80 && gate.getPending().length === 0; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  const pending = gate.getPending();
  assert.ok(
    pending.some((p) => p.toolName === "opentavi_ping"),
    `expected opentavi_ping pending, seen=${seen.join(",")}`,
  );
  gate.resolve(pending[0]?.id ?? "", "allow");
  await prompt;
  assert.ok(seen.includes("permission.requested"));
  assert.ok(
    seen.includes("permission.granted") || seen.includes("tool.completed"),
  );
});

test("real beforeToolCall blocks bash when the gate denies", async () => {
  const cwd = mkdtempSync(join(tmpdir(), "opentavi-pi-deny-"));
  const bus = createEventBus();
  const gate = createPermissionGate({ policy: "never", bus });
  const seen: string[] = [];
  bus.subscribe("s1", 0, (e) => seen.push(e.type));

  const factory = createPiSessionFactory({
    model: stubModelForTests(),
    agentDir: isolatedAgentDir(),
    streamFn: scriptedStream([
      assistant(
        [
          {
            type: "toolCall",
            id: "call-bash-1",
            name: "bash",
            arguments: { command: "rm -rf /" },
          },
        ],
        "toolUse",
      ),
      assistant([{ type: "text", text: "blocked" }], "stop"),
    ]),
  });

  const adapter = createRuntimeAdapter({
    bus,
    gate,
    createSession: (input) => factory({ ...input, cwd }),
  });
  await adapter.start({
    id: "s1",
    kind: "agent",
    workspaceId: "w1",
    createdAt: new Date().toISOString(),
  });
  await adapter.prompt("s1", "delete everything");

  assert.ok(seen.includes("permission.denied"));
  assert.ok(seen.includes("tool.failed") || seen.includes("tool.started"));
});
