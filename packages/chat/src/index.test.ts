import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { createEventBus } from "@opentavi/event-bus";
import { createJsonlSessionService } from "@opentavi/session";
import { type ChatPath, type ChatStream, createChatPath } from "./index.ts";

function tempRoot(): string {
  return mkdtempSync(join(tmpdir(), "opentavi-chat-"));
}

function fakeStream(chunks: string[], final?: string): ChatStream {
  return async function* () {
    for (const text of chunks) yield { type: "text_delta", text };
    yield { type: "done", text: final ?? chunks.join("") };
  };
}

test("chat path is a single verb", () => {
  const keys: Array<keyof ChatPath> = ["chat"];
  assert.deepEqual(keys, ["chat"]);
});

test("streaming round-trip persists user+agent and omits delta from JSONL", async () => {
  const configDir = tempRoot();
  const bus = createEventBus();
  const session = createJsonlSessionService({ configDir, bus });
  const record = await session.create({ kind: "chat", workspaceId: "ws" });
  const live: string[] = [];
  bus.subscribe(record.id, 0, (event) => live.push(event.type));

  const chat = createChatPath({
    bus,
    session,
    configDir,
    stream: fakeStream(["Hel", "lo"], "Hello"),
  });
  await chat.chat(record.id, "hi");

  assert.ok(live.includes("message.user"));
  assert.ok(live.includes("message.delta"));
  assert.ok(live.includes("message.agent"));
  assert.equal(bus.get(record.id, 3)?.type, "message.agent");

  const jsonl = readFileSync(
    join(configDir, "sessions", `${record.id}.jsonl`),
    "utf8",
  );
  assert.match(jsonl, /message.user/);
  assert.match(jsonl, /message.agent/);
  assert.equal(jsonl.includes("message.delta"), false);
  assert.match(jsonl, /Hello/);

  const restoredBus = createEventBus();
  const restored = createJsonlSessionService({ configDir, bus: restoredBus });
  await restored.resume(record.id);
  const types: string[] = [];
  restoredBus.subscribe(record.id, 0, (event) => types.push(event.type));
  assert.ok(types.includes("message.user"));
  assert.ok(types.includes("message.agent"));
  assert.equal(types.includes("message.delta"), false);
});

test("refuses agent sessions and does not call a permission gate", async () => {
  const configDir = tempRoot();
  const bus = createEventBus();
  const session = createJsonlSessionService({ configDir, bus });
  const agent = await session.create({ kind: "agent", workspaceId: "ws" });
  let streamed = false;
  const chat = createChatPath({
    bus,
    session,
    configDir,
    stream: async function* () {
      streamed = true;
      yield { type: "done", text: "nope" };
    },
  });
  await assert.rejects(() => chat.chat(agent.id, "x"), /kind agent/);
  assert.equal(streamed, false);
  assert.equal("request" in chat, false);
});

test("createPiChatStream uses pi-ai.stream via the faux provider", async () => {
  const { createModels, fauxAssistantMessage, fauxProvider, fauxText } =
    await import("@earendil-works/pi-ai");
  const { createPiChatStream } = await import("./index.ts");
  const faux = fauxProvider({ tokensPerSecond: 10_000 });
  const models = createModels();
  models.setProvider(faux.provider);
  const model = faux.getModel();
  assert.ok(model);
  faux.setResponses([fauxAssistantMessage([fauxText("from pi-ai")])]);

  const configDir = tempRoot();
  const bus = createEventBus();
  const session = createJsonlSessionService({ configDir, bus });
  const record = await session.create({ kind: "chat", workspaceId: "ws" });
  const live: string[] = [];
  bus.subscribe(record.id, 0, (event) => live.push(event.type));

  const chat = createChatPath({
    bus,
    session,
    configDir,
    stream: createPiChatStream({ models, model }),
  });
  await chat.chat(record.id, "hello");
  assert.ok(live.includes("message.delta"));
  assert.ok(live.includes("message.agent"));
  let text = "";
  for (let seq = 1; ; seq += 1) {
    const event = bus.get(record.id, seq);
    if (!event) break;
    if (event.type === "message.agent") {
      text = String((event.payload as { text?: string }).text ?? "");
    }
  }
  assert.equal(text, "from pi-ai");
});
