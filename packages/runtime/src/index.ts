import type { SessionId } from "@opentavi/event-bus";
import type { SessionRecord } from "@opentavi/session";

export interface RuntimeAdapter {
  start(session: SessionRecord): Promise<void>;
  prompt(sessionId: SessionId, text: string): Promise<void>;
  cancel(sessionId: SessionId): Promise<void>;
}

/** Workspace `skills/` paths handed to Pi ResourceLoader. */
export interface SkillsDirs {
  listSkillPaths(workspaceId: string): Promise<string[]>;
}
