import type { EventType } from "@opentavi/event-bus";

export interface ProjectedUpdate {
  type: EventType;
  source: "agent" | "environment";
  payload: unknown;
}

function chunkText(update: Record<string, unknown>): string | undefined {
  const content = update.content;
  if (content && typeof content === "object" && "text" in content) {
    return String((content as { text: unknown }).text);
  }
  return undefined;
}

/** Map ACP session/update → EventBus, aligned with RuntimeAdapter. */
export function projectAcpUpdate(update: unknown): ProjectedUpdate | null {
  if (!update || typeof update !== "object") return null;
  const rec = update as Record<string, unknown>;
  const kind = rec.sessionUpdate;
  if (kind === "agent_message_chunk") {
    return {
      type: "message.delta",
      source: "agent",
      payload: { text: chunkText(rec) },
    };
  }
  if (kind === "tool_call") {
    return {
      type: "tool.started",
      source: "environment",
      payload: {
        toolName: rec.name ?? rec.title,
        args: rec.rawInput,
        toolCallId: rec.toolCallId,
      },
    };
  }
  if (kind === "tool_call_update") {
    const status = rec.status;
    const type: EventType =
      status === "completed"
        ? "tool.completed"
        : status === "failed"
          ? "tool.failed"
          : "tool.updated";
    return {
      type,
      source: "environment",
      payload: {
        toolName: rec.name ?? rec.title,
        args: rec.rawInput,
        toolCallId: rec.toolCallId,
        status,
      },
    };
  }
  if (kind === "agent_thought_chunk") {
    return {
      type: "message.delta",
      source: "agent",
      payload: { kind: "thought", text: chunkText(rec) },
    };
  }
  if (kind === "plan") {
    return {
      type: "message.agent",
      source: "agent",
      payload: { kind: "plan", entries: rec.entries ?? rec.plan },
    };
  }
  if (kind === "available_commands_update") {
    return {
      type: "message.agent",
      source: "agent",
      payload: {
        kind: "commands",
        commands: rec.availableCommands ?? rec.commands,
      },
    };
  }
  if (kind === "current_mode_update") {
    return {
      type: "message.agent",
      source: "agent",
      payload: { kind: "mode", mode: rec.currentModeId ?? rec.mode },
    };
  }
  return null;
}

export function pickPermissionOption(
  options: Array<{ optionId: string; kind: string }>,
  decision: "allow" | "deny" | "allow_session",
): { outcome: "cancelled" } | { outcome: "selected"; optionId: string } {
  if (decision === "deny") return { outcome: "cancelled" };
  const want = decision === "allow_session" ? "allow_always" : "allow_once";
  const match =
    options.find((option) => option.kind === want) ??
    options.find((option) => option.kind.startsWith("allow"));
  if (!match) return { outcome: "cancelled" };
  return { outcome: "selected", optionId: match.optionId };
}
