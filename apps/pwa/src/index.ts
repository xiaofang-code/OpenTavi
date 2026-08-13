export const REMOTE_SURFACE = "pwa" as const;
export type {
  ChatLine,
  PendingPermission,
  RemotePort,
  SessionSummary,
} from "./controller.js";
export {
  createInProcessPort,
  createRemoteController,
  deriveStatus,
} from "./controller.js";
