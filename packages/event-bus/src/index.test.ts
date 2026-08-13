import assert from "node:assert/strict";
import { test } from "node:test";
import { createEventBus, isDurable } from "./index.ts";

test("message.delta is not durable", () => {
  assert.equal(isDurable("message.delta"), false);
  assert.equal(isDurable("message.user"), true);
});

test("hydrate restores seq so the next publish continues", () => {
  const bus = createEventBus();
  bus.hydrate("s1", [
    {
      seq: 1,
      id: "e1",
      ts: "2026-08-13T00:00:00.000Z",
      sessionId: "s1",
      type: "session.started",
      source: "system",
      payload: { reason: "create" },
    },
    {
      seq: 2,
      id: "e2",
      ts: "2026-08-13T00:00:01.000Z",
      sessionId: "s1",
      type: "message.user",
      source: "user",
      payload: { text: "hi" },
    },
  ]);
  assert.equal(bus.get("s1", 2)?.id, "e2");
  const next = bus.publish({
    sessionId: "s1",
    type: "message.agent",
    source: "agent",
    payload: { text: "yo" },
  });
  assert.equal(next.seq, 3);
});
