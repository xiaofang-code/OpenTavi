import assert from "node:assert/strict";
import { test } from "node:test";
import { createEventBus } from "@opentavi/event-bus";
import { sendToPlaceholderRuntime } from "./placeholder-runtime.ts";

test("placeholder runtime publishes user message and agent echo", () => {
  const bus = createEventBus();
  const seen: string[] = [];
  bus.subscribe("s1", 0, (e) => seen.push(e.type));
  sendToPlaceholderRuntime(bus, "s1", "hello");
  assert.ok(seen.includes("message.user"));
  assert.ok(seen.includes("message.agent"));
  assert.ok(seen.includes("tool.completed"));
  const user = bus.get("s1", 1);
  assert.equal(user?.type, "message.user");
});
