export interface PiCustomTool {
  name: string;
  description: string;
  inputSchema: unknown;
}

export interface McpHost {
  listTools(workspaceId: string): Promise<PiCustomTool[]>;
}

export const MCP_PROTOCOL = "2026-07-28";
export const MCP_TRANSPORTS = ["stdio", "streamable-http"] as const;
