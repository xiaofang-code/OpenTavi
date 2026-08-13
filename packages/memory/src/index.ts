import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { WorkspaceService } from "@opentavi/workspace";

const SKILL = `---
name: memory
description: Durable facts for this workspace. Read MEMORY.md. Append only via the memory service / user.
---

# Memory

Read \`MEMORY.md\` in this directory for facts that survive sessions.
Do not put API keys, tokens, or passwords here.
`;

export interface MemoryService {
  skillPath(workspaceId: string): Promise<string>;
  read(workspaceId: string): Promise<string>;
  append(workspaceId: string, note: string): Promise<void>;
}

export function scrubMemoryText(text: string): string {
  return text.replace(
    /(api[_-]?key|token|password|secret)\s*[:=]\s*\S+/gi,
    "$1=<secret_hidden>",
  );
}

export function createMemoryService(options: {
  workspace: Pick<WorkspaceService, "get" | "skillsDir">;
}): MemoryService {
  function dirFor(workspaceId: string): string {
    return join(dirname(options.workspace.skillsDir(workspaceId)), "memory");
  }

  async function ensure(workspaceId: string): Promise<string> {
    await options.workspace.get(workspaceId);
    const dir = dirFor(workspaceId);
    await mkdir(dir, { recursive: true });
    const skill = join(dir, "SKILL.md");
    const body = join(dir, "MEMORY.md");
    try {
      await readFile(skill, "utf8");
    } catch {
      await writeFile(skill, SKILL, "utf8");
    }
    try {
      await readFile(body, "utf8");
    } catch {
      await writeFile(body, "", "utf8");
    }
    return dir;
  }

  return {
    async skillPath(workspaceId) {
      return ensure(workspaceId);
    },

    async read(workspaceId) {
      const dir = await ensure(workspaceId);
      return readFile(join(dir, "MEMORY.md"), "utf8");
    },

    async append(workspaceId, note) {
      const dir = await ensure(workspaceId);
      const file = join(dir, "MEMORY.md");
      const prev = await readFile(file, "utf8");
      const line = scrubMemoryText(note.trim());
      if (!line) return;
      const next =
        prev.endsWith("\n") || prev.length === 0 ? prev : `${prev}\n`;
      await writeFile(file, `${next}${line}\n`, "utf8");
    },
  };
}
