import type { EventBus, EventType, SessionId } from "@opentavi/event-bus";
import type { PermissionGate } from "@opentavi/permission";
import type { SessionRecord } from "@opentavi/session";
import type { SkillsDirs } from "./skills.js";

export interface RuntimeAdapter {
  start(session: SessionRecord): Promise<void>;
  prompt(sessionId: SessionId, text: string): Promise<void>;
  cancel(sessionId: SessionId): Promise<void>;
}

export type { SkillsDirs } from "./skills.js";
export { createSkillsDirs } from "./skills.js";

/**
 * Minimal surface of a Pi `createAgentSession()` handle.
 * We do not reimplement the loop — this is the SDK object.
 */
export interface PiSessionHandle {
  prompt(text: string): Promise<void>;
  abort?: () => void;
  subscribe(listener: (event: PiAgentEvent) => void): () => void;
}

export interface PiAgentEvent {
  type: string;
  toolName?: string;
  args?: unknown;
  text?: string;
  error?: string;
}

export type PiSessionFactory = (input: {
  session: SessionRecord;
  cwd?: string;
  additionalSkillPaths?: string[];
  beforeToolCall: (toolName: string, args: unknown) => Promise<boolean>;
  onEvent: (event: PiAgentEvent) => void;
}) => Promise<PiSessionHandle>;

export interface RuntimeAdapterOptions {
  bus: EventBus;
  gate: PermissionGate;
  createSession: PiSessionFactory;
  skillsDirs?: SkillsDirs;
}

const PI_TO_BUS: Record<string, EventType | undefined> = {
  agent_start: "session.started",
  agent_end: "session.ended",
  message_start: undefined,
  message_update: "message.delta",
  message_end: "message.agent",
  text_delta: "message.delta",
  tool_execution_start: "tool.started",
  tool_execution_update: "tool.updated",
  tool_execution_end: "tool.completed",
  tool_error: "tool.failed",
  error: "error",
};

export function projectPiEvent(
  _sessionId: SessionId,
  event: PiAgentEvent,
): {
  type: EventType;
  source: "agent" | "environment" | "system";
  payload: unknown;
} | null {
  const type = PI_TO_BUS[event.type];
  if (!type) return null;
  const source =
    type.startsWith("tool.") || type === "error" ? "environment" : "agent";
  return {
    type,
    source,
    payload: {
      text: event.text,
      toolName: event.toolName,
      args: event.args,
      error: event.error,
    },
  };
}

export function createRuntimeAdapter(
  options: RuntimeAdapterOptions,
): RuntimeAdapter {
  const handles = new Map<SessionId, PiSessionHandle>();

  async function beforeToolCall(
    sessionId: SessionId,
    toolName: string,
    args: unknown,
  ): Promise<boolean> {
    const decision = await options.gate.request({
      id: `${sessionId}:${toolName}:${Date.now()}`,
      sessionId,
      toolName,
      args,
    });
    return decision !== "deny";
  }

  return {
    async start(session) {
      const additionalSkillPaths = options.skillsDirs
        ? await options.skillsDirs.listSkillPaths(session.workspaceId)
        : [];
      const handle = await options.createSession({
        session,
        additionalSkillPaths,
        beforeToolCall: (toolName, args) =>
          beforeToolCall(session.id, toolName, args),
        onEvent: (event) => {
          const mapped = projectPiEvent(session.id, event);
          if (!mapped) return;
          options.bus.publish({
            sessionId: session.id,
            type: mapped.type,
            source: mapped.source,
            payload: mapped.payload,
          });
        },
      });
      handle.subscribe((event) => {
        const mapped = projectPiEvent(session.id, event);
        if (!mapped) return;
        options.bus.publish({
          sessionId: session.id,
          type: mapped.type,
          source: mapped.source,
          payload: mapped.payload,
        });
      });
      handles.set(session.id, handle);
    },

    async prompt(sessionId, text) {
      const handle = handles.get(sessionId);
      if (!handle) throw new Error(`runtime session not started: ${sessionId}`);
      options.bus.publish({
        sessionId,
        type: "message.user",
        source: "user",
        payload: { text },
      });
      await handle.prompt(text);
    },

    async cancel(sessionId) {
      const handle = handles.get(sessionId);
      handle?.abort?.();
      options.bus.publish({
        sessionId,
        type: "session.cancel",
        source: "user",
        payload: {},
      });
    },
  };
}

/**
 * Dynamic import of official Pi SDK. Never spawn the `pi` CLI.
 * Callers that don't have the package installed should pass a test factory.
 */
export async function loadCreateAgentSession(): Promise<
  ((opts: Record<string, unknown>) => Promise<PiSessionHandle>) | null
> {
  try {
    const mod = (await import(
      /* @vite-ignore */ "@earendil-works/pi-coding-agent"
    )) as {
      createAgentSession?: (
        opts: Record<string, unknown>,
      ) => Promise<PiSessionHandle>;
    };
    return mod.createAgentSession ?? null;
  } catch {
    return null;
  }
}
