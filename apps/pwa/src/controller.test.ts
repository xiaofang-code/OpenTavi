import assert from "node:assert/strict";
import { test } from "node:test";
import { createEventBus } from "@opentavi/event-bus";
import { createInProcessPort, createRemoteController } from "./controller.ts";

function seed(bus: ReturnType<typeof createEventBus>, sessionId: string) {
  bus.publish({
    sessionId,
    type: "session.started",
    source: "system",
    payload: { reason: "create" },
  });
}

test("lists sessions, sends user text, and shows agent replies", () => {
  const bus = createEventBus();
  seed(bus, "s1");
  const port = createInProcessPort(bus, [
    { id: "s1", title: "demo", status: "running" },
  ]);
  const ui = createRemoteController(port);
  ui.open("s1");
  ui.send("hello");
  bus.publish({
    sessionId: "s1",
    type: "message.agent",
    source: "agent",
    payload: { text: "hi" },
  });
  assert.deepEqual(
    ui.messages().map((m) => `${m.role}:${m.text}`),
    ["user:hello", "agent:hi"],
  );
  assert.equal(ui.list()[0].id, "s1");
});

test("approve and deny inject permission events on the same bus", () => {
  const bus = createEventBus();
  seed(bus, "s1");
  const seen: string[] = [];
  bus.subscribe("s1", 0, (e) => seen.push(e.type));
  const ui = createRemoteController(
    createInProcessPort(bus, [{ id: "s1", title: "demo", status: "running" }]),
  );
  ui.open("s1");
  const asked = bus.publish({
    sessionId: "s1",
    type: "permission.requested",
    source: "environment",
    payload: { requestId: "p1", toolName: "bash", risk: "high" },
  });
  assert.equal(ui.pendingPermission()?.seq, asked.seq);
  assert.equal(ui.list()[0].status, "waiting");
  ui.resolve("allow");
  assert.equal(ui.pendingPermission(), null);
  assert.ok(seen.includes("permission.granted"));

  bus.publish({
    sessionId: "s1",
    type: "permission.requested",
    source: "environment",
    payload: { requestId: "p2", toolName: "write", risk: "high" },
  });
  ui.resolve("deny");
  assert.ok(seen.includes("permission.denied"));
});

test("session.ended is shown as ended and empty send is ignored", () => {
  const bus = createEventBus();
  seed(bus, "s1");
  const ui = createRemoteController(
    createInProcessPort(bus, [{ id: "s1", title: "demo", status: "running" }]),
  );
  ui.open("s1");
  ui.send("   ");
  assert.equal(ui.messages().length, 0);
  bus.publish({
    sessionId: "s1",
    type: "session.ended",
    source: "system",
    payload: {},
  });
  assert.equal(ui.list()[0].status, "ended");
});
