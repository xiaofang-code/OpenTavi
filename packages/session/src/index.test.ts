import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { createEventBus } from "@opentavi/event-bus";
import { createJsonlSessionService } from "./index.ts";

function tempRoot(): string {
  return mkdtempSync(join(tmpdir(), "opentavi-session-"));
}

test("session kinds match ADR-002", async () => {
  const service = createJsonlSessionService({
    configDir: tempRoot(),
    bus: createEventBus(),
  });
  const kinds = ["chat", "agent", "acp"] as const;
  for (const kind of kinds) {
    const record = await service.create({ kind, workspaceId: "ws-1" });
    assert.equal(record.kind, kind);
  }
});

test("restart restores index and hydrates events by session id", async () => {
  const configDir = tempRoot();
  const firstBus = createEventBus();
  const first = createJsonlSessionService({ configDir, bus: firstBus });
  const created = await first.create({ kind: "agent", workspaceId: "ws-a" });
  await first.appendUserMessage(created.id, "hello after reboot");
  await first.create({ kind: "chat", workspaceId: "ws-b" });

  const secondBus = createEventBus();
  const second = createJsonlSessionService({ configDir, bus: secondBus });
  const restored = await second.get(created.id);
  assert.equal(restored.id, created.id);
  assert.equal(restored.kind, "agent");
  assert.equal(restored.workspaceId, "ws-a");

  const listed = await second.list({ workspaceId: "ws-a" });
  assert.equal(listed.length, 1);
  assert.equal(listed[0]?.id, created.id);

  await second.resume(created.id);
  assert.equal(secondBus.get(created.id, 1)?.type, "session.started");
  assert.equal(secondBus.get(created.id, 2)?.type, "message.user");
  assert.deepEqual(secondBus.get(created.id, 2)?.payload, {
    text: "hello after reboot",
  });
  const resumed = secondBus.get(created.id, 3);
  assert.equal(resumed?.type, "session.started");
  assert.deepEqual(
    (resumed?.payload as { reason?: string } | undefined)?.reason,
    "resume",
  );

  const replayed: string[] = [];
  secondBus.subscribe(created.id, 0, (event) => replayed.push(event.type));
  assert.deepEqual(replayed, [
    "session.started",
    "message.user",
    "session.started",
  ]);
});

test("cancel and missing session", async () => {
  const bus = createEventBus();
  const service = createJsonlSessionService({ configDir: tempRoot(), bus });
  const session = await service.create({ kind: "chat", workspaceId: "ws" });
  await service.cancel(session.id);
  assert.equal(bus.get(session.id, 2)?.type, "session.cancel");
  await assert.rejects(() => service.get("missing"), /session not found/);
});
