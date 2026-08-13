import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { StreamFn } from "@earendil-works/pi-agent-core";
import { type Model, Type } from "@earendil-works/pi-ai";
import {
  createAgentSession,
  DefaultResourceLoader,
  defineTool,
  getAgentDir,
  SessionManager,
  SettingsManager,
} from "@earendil-works/pi-coding-agent";
import type { PiCustomTool } from "@opentavi/mcp-host";
import type { PiSessionFactory, PiSessionHandle } from "./index.ts";

export class PiSdkNotInstalledError extends Error {
  constructor() {
    super(
      "@earendil-works/pi-coding-agent is not installed. OpenTavi runtime requires the official Pi SDK (ADR-001).",
    );
    this.name = "PiSdkNotInstalledError";
  }
}

export class PiSdkLoadError extends Error {
  constructor(cause: unknown) {
    const detail = cause instanceof Error ? cause.message : String(cause);
    super(`failed to load Pi SDK: ${detail}`);
    this.name = "PiSdkLoadError";
    this.cause = cause;
  }
}

/** Official AgentEvent.type values from @earendil-works/pi-agent-core 0.84.1 */
export const PI_AGENT_EVENT_TYPES = [
  "agent_start",
  "agent_end",
  "turn_start",
  "turn_end",
  "message_start",
  "message_update",
  "message_end",
  "tool_execution_start",
  "tool_execution_update",
  "tool_execution_end",
] as const;

export function stubModelForTests(): Model<"openai-completions"> {
  return {
    id: "opentavi-stub",
    name: "opentavi-stub",
    api: "openai-completions",
    provider: "openai",
    baseUrl: "http://127.0.0.1:9",
    reasoning: false,
    input: ["text"],
    cost: {
      input: 0,
      output: 0,
      cacheRead: 0,
      cacheWrite: 0,
    },
    contextWindow: 128000,
    maxTokens: 4096,
  };
}

export function isolatedAgentDir(): string {
  return mkdtempSync(join(tmpdir(), "opentavi-pi-agent-"));
}

export function toPiToolDefinitions(tools: PiCustomTool[]) {
  return tools.map((tool) =>
    defineTool({
      name: tool.name,
      label: tool.name,
      description: tool.description,
      parameters: Type.Record(Type.String(), Type.Unknown()),
      prepareArguments: (args) =>
        args && typeof args === "object" && !Array.isArray(args)
          ? (args as Record<string, unknown>)
          : {},
      async execute(_toolCallId, params) {
        const text = await tool.execute(params as Record<string, unknown>);
        return {
          content: [{ type: "text" as const, text }],
          details: {},
        };
      },
    }),
  );
}

export function createPiSessionFactory(options?: {
  model?: Model<"openai-completions">;
  agentDir?: string;
  streamFn?: StreamFn;
}): PiSessionFactory {
  return async (input) => {
    const cwd = input.cwd ?? process.cwd();
    const agentDir = options?.agentDir ?? getAgentDir();
    const settingsManager = SettingsManager.create(cwd, agentDir);
    const loader = new DefaultResourceLoader({
      cwd,
      agentDir,
      settingsManager,
      additionalSkillPaths: input.additionalSkillPaths,
      additionalExtensionPaths: input.additionalExtensionPaths,
      // Skip ~/.pi and cwd/.pi; only workspace additionalExtensionPaths load.
      noExtensions: true,
    });
    await loader.reload();

    const customTools = toPiToolDefinitions(input.customTools ?? []);
    const extensionToolNames = loader
      .getExtensions()
      .extensions.flatMap((ext) => [...ext.tools.keys()]);
    const { session } = await createAgentSession({
      cwd,
      agentDir,
      model: options?.model,
      tools: [
        "read",
        "bash",
        "edit",
        "write",
        ...customTools.map((tool) => tool.name),
        ...extensionToolNames,
      ],
      customTools,
      sessionManager: SessionManager.inMemory(cwd),
      settingsManager,
      resourceLoader: loader,
    });

    if (options?.streamFn) {
      session.agent.streamFunction = options.streamFn;
    }

    const previous = session.agent.beforeToolCall;
    session.agent.beforeToolCall = async (ctx, signal) => {
      const allowed = await input.beforeToolCall(ctx.toolCall.name, ctx.args);
      if (!allowed) {
        return { block: true, reason: "permission denied" };
      }
      return previous?.(ctx, signal);
    };

    const handle: PiSessionHandle = {
      // AgentSession.prompt() insists on configured provider auth.
      // Tests inject streamFn and must go through Agent.prompt() instead.
      prompt: (text) =>
        options?.streamFn ? session.agent.prompt(text) : session.prompt(text),
      abort: () => {
        void session.abort();
      },
      subscribe: (listener) => session.subscribe(listener),
    };
    return handle;
  };
}
