export interface WorkspaceRecord {
  id: string;
  name: string;
  slug: string;
  projectRootPath: string | null;
}

export type WorkspaceStatus =
  | "available"
  | "missing"
  | "not_directory"
  | "unavailable";

export interface McpServerConfig {
  name: string;
  command?: string;
  args?: string[];
  url?: string;
}

export interface WorkspaceService {
  list(): Promise<WorkspaceRecord[]>;
  get(id: string): Promise<WorkspaceRecord>;
  create(input: {
    name: string;
    projectRootPath?: string;
  }): Promise<WorkspaceRecord>;
  relink(id: string, projectRootPath: string): Promise<void>;
  status(id: string): Promise<WorkspaceStatus>;
  skillsDir(id: string): string;
  mcpConfig(id: string): Promise<McpServerConfig[]>;
  agentsMd(id: string): Promise<string | null>;
}
