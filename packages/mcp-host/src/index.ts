import {
  Client,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import type { McpServerConfig, WorkspaceService } from "@opentavi/workspace";

export const MCP_PROTOCOL = "2026-07-28";
export const MCP_TRANSPORTS = ["stdio", "streamable-http"] as const;
export type McpTransport = (typeof MCP_TRANSPORTS)[number];

export interface PiCustomTool {
  name: string;
  description: string;
  inputSchema: unknown;
  execute: (args: Record<string, unknown>) => Promise<string>;
}

export interface McpHost {
  listTools(workspaceId: string): Promise<PiCustomTool[]>;
  close(): Promise<void>;
}

export type ElicitContent = {
  [key: string]: string | number | boolean | string[];
};

export type ElicitResult = {
  action: "accept" | "decline" | "cancel";
  content?: ElicitContent;
};

export type ElicitHandler = (params: unknown) => Promise<ElicitResult>;

export interface CreateMcpHostOptions {
  workspace: Pick<WorkspaceService, "mcpConfig">;
  elicit?: ElicitHandler;
  clientName?: string;
}

export function selectTransport(config: McpServerConfig): McpTransport {
  if (config.url) return "streamable-http";
  if (config.command) return "stdio";
  throw new Error(`mcp server ${config.name} needs command or url`);
}

export function customToolName(serverName: string, toolName: string): string {
  return `mcp:${serverName}/${toolName}`;
}

export function flattenToolResult(result: unknown): string {
  if (result == null) return "";
  if (typeof result === "string") return result;
  if (typeof result === "object" && result !== null && "content" in result) {
    const content = (result as { content?: unknown }).content;
    if (Array.isArray(content)) {
      return content
        .map((part) => {
          if (part && typeof part === "object" && "text" in part) {
            return String((part as { text: unknown }).text);
          }
          return JSON.stringify(part);
        })
        .join("\n");
    }
  }
  return JSON.stringify(result);
}

function clientOptions() {
  return {
    versionNegotiation: { mode: { pin: MCP_PROTOCOL } as const },
    capabilities: { elicitation: { form: {} } },
  };
}

export function createMcpHost(options: CreateMcpHostOptions): McpHost {
  const clients = new Map<string, Client>();
  const elicit = options.elicit;
  const clientName = options.clientName ?? "opentavi";

  async function connect(config: McpServerConfig): Promise<Client> {
    const existing = clients.get(config.name);
    if (existing) return existing;
    const client = new Client(
      { name: clientName, version: "0.1.0" },
      clientOptions(),
    );
    client.setRequestHandler("elicitation/create", async (params) => {
      if (!elicit) return { action: "decline" as const };
      return elicit(params);
    });
    const transport = selectTransport(config);
    if (transport === "streamable-http") {
      await client.connect(
        new StreamableHTTPClientTransport(new URL(config.url as string)),
      );
    } else {
      await client.connect(
        new StdioClientTransport({
          command: config.command as string,
          args: config.args ?? [],
        }),
      );
    }
    clients.set(config.name, client);
    return client;
  }

  return {
    async listTools(workspaceId) {
      const configs = await options.workspace.mcpConfig(workspaceId);
      const tools: PiCustomTool[] = [];
      for (const config of configs) {
        const client = await connect(config);
        const listed = await client.listTools();
        for (const tool of listed.tools) {
          const serverName = config.name;
          const toolName = tool.name;
          tools.push({
            name: customToolName(serverName, toolName),
            description: tool.description ?? `${serverName} ${toolName}`,
            inputSchema: tool.inputSchema,
            async execute(args) {
              const result = await client.callTool({
                name: toolName,
                arguments: args,
              });
              return flattenToolResult(result);
            },
          });
        }
      }
      return tools;
    },

    async close() {
      const open = [...clients.values()];
      clients.clear();
      await Promise.all(open.map((c) => c.close()));
    },
  };
}
