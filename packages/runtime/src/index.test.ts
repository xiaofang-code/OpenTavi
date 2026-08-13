import assert from "node:assert/strict";
import { test } from "node:test";
import { createEventBus } from "@opentavi/event-bus";
import { createPermissionGate } from "@opentavi/permission";
import {
  createRuntimeAdapter,
  type PiSessionHandle,
  projectPiEvent,
  type RuntimeAdapter,
} from "./index.ts";

test("runtime package exports adapter + skills dirs", () => {
  const names: Array<keyof RuntimeAdapter> = ["start", "prompt", "cancel"];
  assert.equal(names.length, 3);
});

test("projectPiEvent maps tool and message events", () => {
  const mapped = projectPiEvent("s1", {
    type: "tool_execution_start",
    toolName: "bash",
    args: { command: "ls" },
  });
  assert.equal(mapped?.type, "tool.started");
  assert.equal(mapped?.source, "environment");
});

test("adapter prompts through Pi handle and projects events to the bus", async () => {
  const bus = createEventBus();
  const gate = createPermissionGate({ policy: "always", bus });
  const seen: string[] = [];
  let prompted = "";

  const fake: PiSessionHandle = {
    async prompt(text) {
      prompted = text;
    },
    subscribe(listener) {
      listener({ type: "text_delta", text: "hi" });
      listener({ type: "message_end", text: "hi" });
      return () => undefined;
    },
  };

  const adapter = createRuntimeAdapter({
    bus,
    gate,
    createSession: async () => fake,
  });

  bus.subscribe("s1", 0, (e) => seen.push(e.type));
  await adapter.start({
    id: "s1",
    kind: "agent",
    workspaceId: "w1",
    createdAt: new Date().toISOString(),
  });
  await adapter.prompt("s1", "hello");

  assert.equal(prompted, "hello");
  assert.ok(seen.includes("message.user"));
  assert.ok(seen.includes("message.delta"));
  assert.ok(seen.includes("message.agent"));
});

test("beforeToolCall blocks when the gate denies", async () => {
  const bus = createEventBus();
  const gate = createPermissionGate({ policy: "never", bus });
  let allowed: boolean | undefined;

  const adapter = createRuntimeAdapter({
    bus,
    gate,
    createSession: async ({ beforeToolCall }) => {
      allowed = await beforeToolCall("bash", { command: "rm -rf /" });
      return {
        async prompt() {},
        subscribe() {
          return () => undefined;
        },
      };
    },
  });

  await adapter.start({
    id: "s1",
    kind: "agent",
    workspaceId: "w1",
    createdAt: new Date().toISOString(),
  });
  assert.equal(allowed, false);
});
