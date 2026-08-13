import { readdir } from "node:fs/promises";
import { join } from "node:path";
import type { WorkspaceService } from "@opentavi/workspace";

export interface ExtensionsDirs {
  listExtensionPaths(workspaceId: string): Promise<string[]>;
}

/**
 * Enabled extensions are `*.ts` files in workspace `extensions/`.
 * Disabled copies live in `extensions-inactive/` and are not listed.
 */
export function createExtensionsDirs(
  workspace: WorkspaceService,
): ExtensionsDirs {
  return {
    async listExtensionPaths(workspaceId) {
      await workspace.get(workspaceId);
      const dir = workspace.extensionsDir(workspaceId);
      try {
        const entries = await readdir(dir, { withFileTypes: true });
        return entries
          .filter((entry) => entry.isFile() && entry.name.endsWith(".ts"))
          .map((entry) => join(dir, entry.name));
      } catch (err) {
        const code = (err as NodeJS.ErrnoException).code;
        if (code === "ENOENT") return [];
        throw err;
      }
    },
  };
}
