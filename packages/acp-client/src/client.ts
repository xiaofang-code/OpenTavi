import { spawn } from "node:child_process";
import { Readable, Writable } from "node:stream";
import {
  client,
  type McpServer,
  methods,
  ndJsonStream,
  PROTOCOL_VERSION,
  type RequestPermissionRequest,
  type SessionNotification,
} from "@agentclientprotocol/sdk";
import type { EventBus, SessionId } from "@opentavi/event-bus";
import type { PermissionGate } from "@opentavi/permission";
import type { McpServerConfig } from "@opentavi/workspace";
import { pickPermissionOption, projectAcpUpdate } from "./project.js";
import type { AcpClient } from "./types.js";

export interface CreateAcpClientOptions {
  bus: EventBus;
  gate: PermissionGate;
}

interface LiveSession {
  child: ReturnType<typeof spawn>;
  prompt: (text: string) => Promise<void>;
  cancel: () => Promise<void>;
  close: () => void;
}

export async function mcpFromWorkspace(
  workspace: { mcpConfig(id: string): Promise<McpServerConfig[]> },
  workspaceId: string,
): Promise<McpServerConfig[]> {
  return workspace.mcpConfig(workspaceId);
}

export function toMcpServers(mcp: McpServerConfig[]): McpServer[] {
  const out: McpServer[] = [];
  for (const server of mcp) {
    if (server.command) {
      out.push({
        name: server.name,
        command: server.command,
        args: server.args ?? [],
        env: [],
      });
      continue;
    }
    if (server.url) {
      out.push({
        type: "http",
        name: server.name,
        url: server.url,
        headers: [],
      });
    }
  }
  return out;
}

export function createAcpClient(options: CreateAcpClientOptions): AcpClient {
  const lives = new Map<SessionId, LiveSession>();

  return {
    async start(input) {
      if (input.agentCommand.length === 0) {
        throw new Error("agentCommand required");
      }
      const [command, ...args] = input.agentCommand;
      const child = spawn(command, args, {
        cwd: input.cwd,
        stdio: ["pipe", "pipe", "pipe"],
      });
      if (!child.stdin || !child.stdout) {
        child.kill();
        throw new Error("agent stdio not available");
      }

      const stream = ndJsonStream(
        Writable.toWeb(child.stdin),
        Readable.toWeb(child.stdout),
      );

      const app = client({ name: "opentavi" })
        .onRequest(
          methods.client.session.requestPermission,
          async ({ params }: { params: RequestPermissionRequest }) => {
            const toolName =
              params.toolCall.name ?? params.toolCall.title ?? "tool";
            const decision = await options.gate.request({
              id: String(params.toolCall.toolCallId),
              sessionId: input.sessionId,
              toolName,
              args: params.toolCall.rawInput,
            });
            return {
              outcome: pickPermissionOption(params.options, decision),
            };
          },
        )
        .onNotification(
          methods.client.session.update,
          ({ params }: { params: SessionNotification }) => {
            const mapped = projectAcpUpdate(params.update);
            if (!mapped) return;
            options.bus.publish({
              sessionId: input.sessionId,
              type: mapped.type,
              source: mapped.source,
              payload: mapped.payload,
            });
          },
        );

      const conn = app.connect(stream);
      const init = await conn.agent.request(methods.agent.initialize, {
        protocolVersion: PROTOCOL_VERSION,
        clientCapabilities: {
          fs: { readTextFile: false, writeTextFile: false },
        },
        clientInfo: { name: "opentavi", version: "0.1.0" },
      });
      if (init.protocolVersion !== PROTOCOL_VERSION) {
        conn.close();
        child.kill();
        throw new Error(
          `ACP version mismatch: wanted ${PROTOCOL_VERSION}, got ${init.protocolVersion}`,
        );
      }

      const session = await conn.agent
        .buildSession({
          cwd: input.cwd,
          mcpServers: toMcpServers(input.mcp),
        })
        .start();

      lives.set(input.sessionId, {
        child,
        prompt: async (text) => {
          options.bus.publish({
            sessionId: input.sessionId,
            type: "message.user",
            source: "user",
            payload: { text },
          });
          await session.prompt(text);
        },
        cancel: async () => {
          await conn.agent.notify(methods.agent.session.cancel, {
            sessionId: session.sessionId,
          });
          options.bus.publish({
            sessionId: input.sessionId,
            type: "session.cancel",
            source: "user",
            payload: {},
          });
        },
        close: () => {
          session.dispose();
          conn.close();
          child.kill();
        },
      });
    },

    async prompt(sessionId, text) {
      const live = lives.get(sessionId);
      if (!live) throw new Error(`acp session not started: ${sessionId}`);
      await live.prompt(text);
    },

    async cancel(sessionId) {
      const live = lives.get(sessionId);
      if (!live) throw new Error(`acp session not started: ${sessionId}`);
      await live.cancel();
    },

    async close(sessionId) {
      const live = lives.get(sessionId);
      if (!live) return;
      live.close();
      lives.delete(sessionId);
    },
  };
}
