export const REMOTE_SURFACE = "pwa" as const;
export type {
  ChatLine,
  PendingPermission,
  RemotePort,
  SessionSummary,
} from "./controller.ts";
export {
  createInProcessPort,
  createRemoteController,
  deriveStatus,
} from "./controller.ts";
