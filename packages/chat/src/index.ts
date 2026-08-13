import { appendFileSync } from "node:fs";
import { join } from "node:path";
import {
  type BusEvent,
  type EventBus,
  isDurable,
  type SessionId,
} from "@opentavi/event-bus";
import type { SessionService } from "@opentavi/session";

export interface ChatPath {
  chat(sessionId: SessionId, text: string): Promise<void>;
}

export type ChatStreamChunk =
  | { type: "text_delta"; text: string }
  | { type: "done"; text: string }
  | { type: "error"; error: string };

export type ChatMessage = { role: "user" | "assistant"; content: string };

/** Injected stream. Production wires `pi-ai.stream` / `streamSimple` here. */
export type ChatStream = (input: {
  messages: ChatMessage[];
}) => AsyncIterable<ChatStreamChunk>;

export interface CreateChatPathOptions {
  bus: EventBus;
  session: SessionService;
  stream: ChatStream;
  /** Same configDir as the JSONL session service. Used to persist durable events. */
  configDir: string;
}

function textOf(event: BusEvent): string {
  const payload = event.payload;
  if (payload && typeof payload === "object" && "text" in payload) {
    return String((payload as { text: unknown }).text);
  }
  return "";
}

export function historyFromBus(
  bus: EventBus,
  sessionId: SessionId,
): ChatMessage[] {
  const messages: ChatMessage[] = [];
  for (let seq = 1; ; seq += 1) {
    const event = bus.get(sessionId, seq);
    if (!event) break;
    if (event.type === "message.user") {
      messages.push({ role: "user", content: textOf(event) });
    } else if (event.type === "message.agent") {
      messages.push({ role: "assistant", content: textOf(event) });
    }
  }
  return messages;
}

export function persistChatEvent(configDir: string, event: BusEvent): void {
  if (!isDurable(event.type)) return;
  appendFileSync(
    join(configDir, "sessions", `${event.sessionId}.jsonl`),
    `${JSON.stringify(event)}\n`,
    "utf8",
  );
}

export type { ChatModelInfo } from "./pi-stream.js";
export {
  createConfiguredModels,
  createEnvPiChatStream,
  createPiChatStream,
  listEnvPiModels,
  NO_CHAT_PROVIDER,
  toPiMessages,
} from "./pi-stream.js";
export {
  createFileCredentialStore,
  defaultHomeDir,
  type OpenTaviSettings,
  readSettings,
  saveProviderApiKey,
  writeSettings,
} from "./settings.js";

export function createChatPath(options: CreateChatPathOptions): ChatPath {
  return {
    async chat(sessionId, text) {
      const record = await options.session.get(sessionId);
      if (record.kind !== "chat") {
        throw new Error(`chat path refuses session kind ${record.kind}`);
      }
      await options.session.appendUserMessage(sessionId, text);

      const messages = historyFromBus(options.bus, sessionId);
      let assembled = "";
      try {
        for await (const chunk of options.stream({ messages })) {
          if (chunk.type === "text_delta") {
            assembled += chunk.text;
            options.bus.publish({
              sessionId,
              type: "message.delta",
              source: "agent",
              payload: { text: chunk.text },
            });
          } else if (chunk.type === "done") {
            assembled = chunk.text || assembled;
          } else if (chunk.type === "error") {
            const event = options.bus.publish({
              sessionId,
              type: "error",
              source: "environment",
              payload: { error: chunk.error },
            });
            persistChatEvent(options.configDir, event);
            return;
          }
        }
      } catch (err) {
        const event = options.bus.publish({
          sessionId,
          type: "error",
          source: "environment",
          payload: { error: err instanceof Error ? err.message : String(err) },
        });
        persistChatEvent(options.configDir, event);
        return;
      }

      const completed = options.bus.publish({
        sessionId,
        type: "message.agent",
        source: "agent",
        payload: { text: assembled },
      });
      persistChatEvent(options.configDir, completed);
    },
  };
}
