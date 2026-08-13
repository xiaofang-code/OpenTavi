export const REMOTE_SURFACE = "pwa" as const;
export type {
  ChatLine,
  PendingPermission,
  RemotePort,
  SessionSummary,
} from "./controller.js";
export {
  createHttpRemotePort,
  createInProcessPort,
  createRemoteController,
  deriveStatus,
} from "./controller.js";
