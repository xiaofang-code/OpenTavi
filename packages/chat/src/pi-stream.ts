import {
  type Api,
  type AssistantMessage,
  createModels,
  type Message,
  type Model,
  type Models,
} from "@earendil-works/pi-ai";
import { anthropicProvider } from "@earendil-works/pi-ai/providers/anthropic";
import { openaiProvider } from "@earendil-works/pi-ai/providers/openai";
import type { ChatMessage, ChatStream } from "./index.js";

const EMPTY_USAGE = {
  input: 0,
  output: 0,
  cacheRead: 0,
  cacheWrite: 0,
  totalTokens: 0,
  cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
};

export function toPiMessages(
  messages: ChatMessage[],
  model: Model<Api>,
): Message[] {
  return messages.map((message) => {
    if (message.role === "user") {
      return {
        role: "user" as const,
        content: message.content,
        timestamp: Date.now(),
      };
    }
    const replay: AssistantMessage = {
      role: "assistant",
      content: [{ type: "text", text: message.content }],
      api: model.api,
      provider: model.provider,
      model: model.id,
      usage: EMPTY_USAGE,
      stopReason: "stop",
      timestamp: Date.now(),
    };
    return replay;
  });
}

export function createPiChatStream(options: {
  models: Models;
  model: Model<Api>;
}): ChatStream {
  return async function* ({ messages }) {
    const stream = options.models.stream(options.model, {
      systemPrompt: "You are a helpful chat assistant. Do not call tools.",
      messages: toPiMessages(messages, options.model),
    });
    let assembled = "";
    for await (const event of stream) {
      if (event.type === "text_delta") {
        assembled += event.delta;
        yield { type: "text_delta", text: event.delta };
      } else if (event.type === "done") {
        const text = event.message.content
          .filter((block) => block.type === "text")
          .map((block) => block.text)
          .join("");
        yield { type: "done", text: text || assembled };
      } else if (event.type === "error") {
        yield {
          type: "error",
          error: event.error.errorMessage ?? "pi-ai stream error",
        };
        return;
      }
    }
  };
}

/** OpenAI + Anthropic via env keys (ADR-002: do not invent a provider layer). */
export async function createEnvPiChatStream(): Promise<ChatStream> {
  const models = createModels();
  models.setProvider(openaiProvider());
  models.setProvider(anthropicProvider());
  const available = await models.getAvailable();
  const model = available[0];
  if (!model) {
    return async function* () {
      yield {
        type: "error",
        error:
          "no pi-ai provider configured (set OPENAI_API_KEY or ANTHROPIC_API_KEY)",
      };
    };
  }
  return createPiChatStream({ models, model });
}
