import type { EventBus, SessionId } from "@opentavi/event-bus";

/** Stand-in until #21 embeds Pi. Echoes over the same EventBus. */
export function sendToPlaceholderRuntime(
  bus: EventBus,
  sessionId: SessionId,
  text: string,
): void {
  bus.publish({
    sessionId,
    type: "message.user",
    source: "user",
    payload: { text },
  });
  const started = bus.publish({
    sessionId,
    type: "tool.started",
    source: "agent",
    payload: { toolName: "echo", args: { text } },
  });
  bus.publish({
    sessionId,
    type: "message.delta",
    source: "agent",
    payload: { text: "echo: " },
  });
  bus.publish({
    sessionId,
    type: "message.agent",
    source: "agent",
    payload: { text: `echo: ${text}` },
  });
  bus.publish({
    sessionId,
    type: "tool.completed",
    source: "environment",
    causeSeq: started.seq,
    payload: { toolName: "echo", result: text },
  });
}

export function requestDemoPermission(
  bus: EventBus,
  sessionId: SessionId,
): void {
  bus.publish({
    sessionId,
    type: "permission.requested",
    source: "environment",
    payload: { toolName: "bash", args: { command: "ls" } },
  });
}
