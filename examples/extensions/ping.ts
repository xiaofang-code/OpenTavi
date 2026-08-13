/**
 * Minimal workspace extension: registers opentavi_ping.
 * Loaded only from a workspace extensions/ path (Pi noExtensions stays on).
 */
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Type } from "@earendil-works/pi-ai";

export default function (pi: ExtensionAPI): void {
  pi.registerTool({
    name: "opentavi_ping",
    label: "OpenTavi Ping",
    description: "Returns pong. Proves workspace TypeScript extensions load.",
    parameters: Type.Object({
      note: Type.String(),
    }),
    async execute(_toolCallId, params) {
      return {
        content: [{ type: "text", text: `pong:${params.note}` }],
        details: {},
      };
    },
  });
}
