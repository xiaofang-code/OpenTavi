import type { EventBus, EventType, SessionId } from "@opentavi/event-bus";
import type { McpHost, PiCustomTool } from "@opentavi/mcp-host";
import type { MemoryService } from "@opentavi/memory";
import type { PermissionGate } from "@opentavi/permission";
import type { SessionRecord } from "@opentavi/session";
import type { ExtensionsDirs } from "./extensions.js";
import type { SkillsDirs } from "./skills.js";

export interface RuntimeAdapter {
  start(session: SessionRecord): Promise<void>;
  prompt(sessionId: SessionId, text: string): Promise<void>;
  cancel(sessionId: SessionId): Promise<void>;
}

export type { ExtensionsDirs } from "./extensions.js";
export { createExtensionsDirs } from "./extensions.js";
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
  isError?: boolean;
  result?: unknown;
  assistantMessageEvent?: { type?: string; delta?: string };
}

export type PiSessionFactory = (input: {
  session: SessionRecord;
  cwd?: string;
  additionalSkillPaths?: string[];
  additionalExtensionPaths?: string[];
  customTools?: PiCustomTool[];
  beforeToolCall: (toolName: string, args: unknown) => Promise<boolean>;
  onEvent: (event: PiAgentEvent) => void;
}) => Promise<PiSessionHandle>;

export interface RuntimeAdapterOptions {
  bus: EventBus;
  gate: PermissionGate;
  createSession: PiSessionFactory;
  skillsDirs?: SkillsDirs;
  extensionsDirs?: ExtensionsDirs;
  mcpHost?: Pick<McpHost, "listTools">;
  memory?: Pick<MemoryService, "skillPath">;
}

/**
 * Official `AgentEvent.type` values from @earendil-works/pi-agent-core 0.84.1.
 * `text_delta` is NOT a top-level AgentEvent — it lives on
 * `message_update.assistantMessageEvent`.
 */
const PI_TO_BUS: Record<string, EventType | undefined> = {
  agent_start: "session.started",
  agent_end: "session.ended",
  turn_start: undefined,
  turn_end: undefined,
  message_start: undefined,
  message_update: "message.delta",
  message_end: "message.agent",
  tool_execution_start: "tool.started",
  tool_execution_update: "tool.updated",
  tool_execution_end: "tool.completed",
};

export function projectPiEvent(
  _sessionId: SessionId,
  event: PiAgentEvent,
): {
  type: EventType;
  source: "agent" | "environment" | "system";
  payload: unknown;
} | null {
  if (event.type === "tool_execution_end" && event.isError) {
    return {
      type: "tool.failed",
      source: "environment",
      payload: {
        toolName: event.toolName,
        args: event.args,
        error: event.error ?? event.result,
      },
    };
  }

  const type = PI_TO_BUS[event.type];
  if (!type) return null;
  const source =
    type.startsWith("tool.") || type === "error" ? "environment" : "agent";
  const inner = event.assistantMessageEvent as
    | { type?: string; delta?: string }
    | undefined;
  const text =
    event.text ?? (inner?.type === "text_delta" ? inner.delta : undefined);
  return {
    type,
    source,
    payload: {
      text,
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
      if (options.memory) {
        additionalSkillPaths.push(
          await options.memory.skillPath(session.workspaceId),
        );
      }
      const additionalExtensionPaths = options.extensionsDirs
        ? await options.extensionsDirs.listExtensionPaths(session.workspaceId)
        : [];
      const customTools = options.mcpHost
        ? await options.mcpHost.listTools(session.workspaceId)
        : [];
      const handle = await options.createSession({
        session,
        additionalSkillPaths,
        additionalExtensionPaths,
        customTools,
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

export {
  createPiSessionFactory,
  PI_AGENT_EVENT_TYPES,
  PiSdkLoadError,
  PiSdkNotInstalledError,
  toPiToolDefinitions,
} from "./pi-session.js";

/**
 * Resolve the official Pi factory. Never spawn the `pi` CLI.
 * Missing install vs load failure are distinct errors (no silent null).
 */
export async function loadCreateAgentSession(): Promise<PiSessionFactory> {
  const { createPiSessionFactory, PiSdkLoadError, PiSdkNotInstalledError } =
    await import("./pi-session.js");
  try {
    await import("@earendil-works/pi-coding-agent");
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code === "ERR_MODULE_NOT_FOUND") {
      throw new PiSdkNotInstalledError();
    }
    throw new PiSdkLoadError(err);
  }
  return createPiSessionFactory();
}
