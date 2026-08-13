import type { SessionId } from "@opentavi/event-bus";

export interface ChatPath {
  chat(sessionId: SessionId, text: string): Promise<void>;
}
