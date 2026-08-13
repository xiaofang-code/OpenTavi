import { randomUUID } from "node:crypto";
import {
  access,
  mkdir,
  readFile,
  rename,
  stat,
  writeFile,
} from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";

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
  extensionsDir(id: string): string;
  mcpConfig(id: string): Promise<McpServerConfig[]>;
  agentsMd(id: string): Promise<string | null>;
}

export interface WorkspaceIndex {
  version: 1;
  workspaces: WorkspaceRecord[];
}

export interface CreateWorkspaceServiceOptions {
  /** Config root. Defaults to ~/.opentavi */
  homeDir?: string;
}

const DEFAULT_SLUG = "default";

export function opentaviHome(homeDir = path.join(homedir(), ".opentavi")) {
  return homeDir;
}

export function slugify(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug || "workspace";
}

function uniqueSlug(base: string, used: Set<string>): string {
  if (!used.has(base)) return base;
  let n = 2;
  while (used.has(`${base}-${n}`)) n += 1;
  return `${base}-${n}`;
}

async function writeJsonAtomic(file: string, data: unknown): Promise<void> {
  await mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  await writeFile(tmp, `${JSON.stringify(data, null, 2)}\n`, "utf8");
  await rename(tmp, file);
}

function parseMcpConfig(raw: unknown): McpServerConfig[] {
  if (!raw || typeof raw !== "object") return [];
  const obj = raw as Record<string, unknown>;
  if (Array.isArray(obj.servers)) {
    return obj.servers.flatMap((item) => {
      if (!item || typeof item !== "object") return [];
      const row = item as Record<string, unknown>;
      if (typeof row.name !== "string") return [];
      return [
        {
          name: row.name,
          command: typeof row.command === "string" ? row.command : undefined,
          args: Array.isArray(row.args)
            ? row.args.filter((a): a is string => typeof a === "string")
            : undefined,
          url: typeof row.url === "string" ? row.url : undefined,
        },
      ];
    });
  }
  if (obj.mcpServers && typeof obj.mcpServers === "object") {
    return Object.entries(obj.mcpServers as Record<string, unknown>).flatMap(
      ([name, value]) => {
        if (!value || typeof value !== "object") return [];
        const row = value as Record<string, unknown>;
        return [
          {
            name,
            command: typeof row.command === "string" ? row.command : undefined,
            args: Array.isArray(row.args)
              ? row.args.filter((a): a is string => typeof a === "string")
              : undefined,
            url: typeof row.url === "string" ? row.url : undefined,
          },
        ];
      },
    );
  }
  return [];
}

export function createWorkspaceService(
  options: CreateWorkspaceServiceOptions = {},
): WorkspaceService {
  const home = opentaviHome(options.homeDir);
  const indexPath = path.join(home, "workspaces.json");
  const dirsRoot = path.join(home, "workspaces");
  let cache: WorkspaceIndex | null = null;

  function dirFor(slug: string): string {
    return path.join(dirsRoot, slug);
  }

  async function load(): Promise<WorkspaceIndex> {
    if (cache) return cache;
    try {
      const text = await readFile(indexPath, "utf8");
      const parsed = JSON.parse(text) as WorkspaceIndex;
      cache = { version: 1, workspaces: parsed.workspaces ?? [] };
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code;
      if (code !== "ENOENT") throw err;
      cache = { version: 1, workspaces: [] };
    }
    return cache;
  }

  async function save(index: WorkspaceIndex): Promise<void> {
    cache = index;
    await writeJsonAtomic(indexPath, index);
  }

  async function ensureDefault(): Promise<WorkspaceIndex> {
    const index = await load();
    if (index.workspaces.length > 0) return index;
    const record: WorkspaceRecord = {
      id: randomUUID(),
      name: "Default",
      slug: DEFAULT_SLUG,
      projectRootPath: null,
    };
    await mkdir(path.join(dirFor(record.slug), "skills"), { recursive: true });
    await mkdir(path.join(dirFor(record.slug), "extensions"), {
      recursive: true,
    });
    const next = { version: 1 as const, workspaces: [record] };
    await save(next);
    return next;
  }

  function requireRecord(index: WorkspaceIndex, id: string): WorkspaceRecord {
    const record = index.workspaces.find((w) => w.id === id);
    if (!record) throw new Error(`workspace not found: ${id}`);
    return record;
  }

  return {
    async list() {
      return (await ensureDefault()).workspaces.map((w) => ({ ...w }));
    },

    async get(id) {
      const index = await ensureDefault();
      return { ...requireRecord(index, id) };
    },

    async create(input) {
      const index = await ensureDefault();
      const used = new Set(index.workspaces.map((w) => w.slug));
      const record: WorkspaceRecord = {
        id: randomUUID(),
        name: input.name,
        slug: uniqueSlug(slugify(input.name), used),
        projectRootPath: input.projectRootPath ?? null,
      };
      await mkdir(path.join(dirFor(record.slug), "skills"), {
        recursive: true,
      });
      await mkdir(path.join(dirFor(record.slug), "extensions"), {
        recursive: true,
      });
      await save({
        version: 1,
        workspaces: [...index.workspaces, record],
      });
      return { ...record };
    },

    async relink(id, projectRootPath) {
      const index = await ensureDefault();
      const record = requireRecord(index, id);
      record.projectRootPath = projectRootPath;
      await save({ version: 1, workspaces: index.workspaces });
    },

    async status(id) {
      const record = await this.get(id);
      if (!record.projectRootPath) return "available";
      try {
        const info = await stat(record.projectRootPath);
        if (!info.isDirectory()) return "not_directory";
        await access(record.projectRootPath);
        return "available";
      } catch (err) {
        const code = (err as NodeJS.ErrnoException).code;
        if (code === "ENOENT") return "missing";
        if (code === "ENOTDIR") return "not_directory";
        return "unavailable";
      }
    },

    skillsDir(id) {
      if (!cache) {
        throw new Error("skillsDir requires a prior list/get/create");
      }
      const record = requireRecord(cache, id);
      return path.join(dirFor(record.slug), "skills");
    },

    extensionsDir(id) {
      if (!cache) {
        throw new Error("extensionsDir requires a prior list/get/create");
      }
      const record = requireRecord(cache, id);
      return path.join(dirFor(record.slug), "extensions");
    },

    async mcpConfig(id) {
      const record = await this.get(id);
      const file = path.join(dirFor(record.slug), "mcp.json");
      try {
        const text = await readFile(file, "utf8");
        return parseMcpConfig(JSON.parse(text));
      } catch (err) {
        const code = (err as NodeJS.ErrnoException).code;
        if (code === "ENOENT") return [];
        throw err;
      }
    },

    async agentsMd(id) {
      const record = await this.get(id);
      const file = path.join(dirFor(record.slug), "AGENTS.md");
      try {
        return await readFile(file, "utf8");
      } catch (err) {
        const code = (err as NodeJS.ErrnoException).code;
        if (code === "ENOENT") return null;
        throw err;
      }
    },
  };
}
