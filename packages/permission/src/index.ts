import type { SessionId } from "@opentavi/event-bus";

export type PermissionDecision = "allow" | "deny" | "allow_session";

export interface PermissionRequest {
  id: string;
  sessionId: SessionId;
  toolName: string;
  args: unknown;
  reason?: string;
}

export interface PermissionRememberRule {
  toolName?: string;
  pathPrefix?: string;
}

export interface PermissionRestoreRecord {
  req: PermissionRequest;
  expiresAt: number;
}

export interface PermissionPending {
  id: string;
  sessionId: SessionId;
  toolName: string;
  risk: string;
  kind: string;
  state: string;
  expiresAt: number;
}

export interface PermissionGate {
  request(req: PermissionRequest): Promise<PermissionDecision>;
  resolve(id: string, decision: PermissionDecision): void;
  remember(rule: PermissionRememberRule): void;
  restore(records: PermissionRestoreRecord[]): void;
  getPending(): PermissionPending[];
}

export const PERMISSION_POLICIES = [
  "always",
  "never",
  "confirm_risky",
] as const;
export type PermissionPolicy = (typeof PERMISSION_POLICIES)[number];

export {
  classifyTool,
  createPermissionGate,
  DEFAULT_TIMEOUT_MS,
} from "./gate.js";
