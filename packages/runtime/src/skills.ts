import { readdir } from "node:fs/promises";
import { join } from "node:path";
import type { WorkspaceService } from "@opentavi/workspace";

export interface SkillsDirs {
  listSkillPaths(workspaceId: string): Promise<string[]>;
}

/**
 * Enabled skills live in workspace `skills/`.
 * Disabled skills are moved to `skills-inactive/` and must not be listed.
 */
export function createSkillsDirs(workspace: WorkspaceService): SkillsDirs {
  return {
    async listSkillPaths(workspaceId) {
      await workspace.get(workspaceId);
      const skillsDir = workspace.skillsDir(workspaceId);
      try {
        const entries = await readdir(skillsDir, { withFileTypes: true });
        return entries
          .filter((entry) => entry.isDirectory())
          .map((entry) => join(skillsDir, entry.name));
      } catch (err) {
        const code = (err as NodeJS.ErrnoException).code;
        if (code === "ENOENT") return [];
        throw err;
      }
    },
  };
}
