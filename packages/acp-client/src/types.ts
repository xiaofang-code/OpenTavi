import type { SessionId } from "@opentavi/event-bus";
import type { McpServerConfig } from "@opentavi/workspace";

export const ACP_PROTOCOL = 1 as const;

export interface AcpClient {
  start(input: {
    sessionId: SessionId;
    cwd: string;
    agentCommand: string[];
    mcp: McpServerConfig[];
  }): Promise<void>;
  prompt(sessionId: SessionId, text: string): Promise<void>;
  cancel(sessionId: SessionId): Promise<void>;
  close(sessionId: SessionId): Promise<void>;
}
