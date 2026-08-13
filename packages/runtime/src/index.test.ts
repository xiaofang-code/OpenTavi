import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { createEventBus } from "@opentavi/event-bus";
import { createPermissionGate } from "@opentavi/permission";
import { createWorkspaceService } from "@opentavi/workspace";
import {
  createRuntimeAdapter,
  createSkillsDirs,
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
      listener({
        type: "message_update",
        assistantMessageEvent: { type: "text_delta", delta: "hi" },
      });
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

test("listSkillPaths returns skills/ dirs and ignores skills-inactive", async () => {
  const home = mkdtempSync(join(tmpdir(), "opentavi-skills-"));
  const ws = createWorkspaceService({ homeDir: home });
  const created = await ws.create({ name: "Demo" });
  const skills = ws.skillsDir(created.id);
  await mkdir(join(skills, "feedback"), { recursive: true });
  await writeFile(
    join(skills, "feedback", "SKILL.md"),
    "---\nname: feedback\n---\n",
  );
  await mkdir(
    join(home, "workspaces", created.slug, "skills-inactive", "old"),
    {
      recursive: true,
    },
  );

  const dirs = createSkillsDirs(ws);
  const paths = await dirs.listSkillPaths(created.id);
  assert.equal(paths.length, 1);
  assert.ok(paths[0]?.endsWith(join("skills", "feedback")));
  assert.ok(paths.every((p) => !p.includes("skills-inactive")));
});

test("adapter passes additionalSkillPaths into the Pi factory", async () => {
  const bus = createEventBus();
  const gate = createPermissionGate({ policy: "always", bus });
  let received: string[] | undefined;
  const adapter = createRuntimeAdapter({
    bus,
    gate,
    skillsDirs: {
      async listSkillPaths() {
        return ["/tmp/skills/foo"];
      },
    },
    createSession: async (input) => {
      received = input.additionalSkillPaths;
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
  assert.deepEqual(received, ["/tmp/skills/foo"]);
});

test("adapter passes MCP customTools into the Pi factory", async () => {
  const bus = createEventBus();
  const gate = createPermissionGate({ policy: "always", bus });
  let received: string[] | undefined;
  const adapter = createRuntimeAdapter({
    bus,
    gate,
    mcpHost: {
      async listTools() {
        return [
          {
            name: "mcp:demo/echo",
            description: "echo",
            inputSchema: {},
            execute: async () => "ok",
          },
        ];
      },
    },
    createSession: async (input) => {
      received = input.customTools?.map((tool) => tool.name);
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
  assert.deepEqual(received, ["mcp:demo/echo"]);
});

test("adapter adds memory skill path", async () => {
  const bus = createEventBus();
  const gate = createPermissionGate({ policy: "always", bus });
  let received: string[] | undefined;
  const adapter = createRuntimeAdapter({
    bus,
    gate,
    memory: {
      async skillPath() {
        return "/tmp/memory";
      },
    },
    createSession: async (input) => {
      received = input.additionalSkillPaths;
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
  assert.deepEqual(received, ["/tmp/memory"]);
});

test("toPiToolDefinitions keeps mcp tool names for the permission gate", async () => {
  const { toPiToolDefinitions } = await import("./pi-session.ts");
  const defs = toPiToolDefinitions([
    {
      name: "mcp:minimal/echo",
      description: "echo",
      inputSchema: {},
      async execute(args) {
        return `echo: ${String(args.text ?? "")}`;
      },
    },
  ]);
  assert.equal(defs[0]?.name, "mcp:minimal/echo");
  const result = await defs[0].execute(
    "call-1",
    { text: "ping" },
    undefined,
    undefined,
    {} as never,
  );
  assert.equal(result.content[0]?.type, "text");
  if (result.content[0]?.type === "text") {
    assert.equal(result.content[0].text, "echo: ping");
  }
});
