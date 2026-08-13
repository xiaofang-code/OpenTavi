import type { SessionId } from "@opentavi/event-bus";

export type { SessionId };
export type SessionKind = "chat" | "agent" | "acp";

export interface SessionRecord {
  id: SessionId;
  kind: SessionKind;
  workspaceId: string;
  createdAt: string;
  parentId?: SessionId;
}

export interface SessionService {
  create(input: {
    kind: SessionKind;
    workspaceId: string;
  }): Promise<SessionRecord>;
  get(id: SessionId): Promise<SessionRecord>;
  list(filter?: { workspaceId?: string }): Promise<SessionRecord[]>;
  appendUserMessage(id: SessionId, text: string): Promise<void>;
  resume(id: SessionId): Promise<void>;
}
