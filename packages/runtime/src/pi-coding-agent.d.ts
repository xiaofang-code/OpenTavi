declare module "@earendil-works/pi-coding-agent" {
  export function createAgentSession(
    opts: Record<string, unknown>,
  ): Promise<import("./index.ts").PiSessionHandle>;
}
