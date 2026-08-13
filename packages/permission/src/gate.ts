import type { EventBus, SessionId } from "@opentavi/event-bus";
import type {
  PermissionDecision,
  PermissionPending,
  PermissionPolicy,
  PermissionRememberRule,
  PermissionRequest,
  PermissionRestoreRecord,
} from "./index.ts";

export const DEFAULT_TIMEOUT_MS = 5 * 60 * 1000;

const READ_TOOLS = new Set(["read", "list", "glob", "grep", "search"]);
const WRITE_TOOLS = new Set([
  "write",
  "edit",
  "delete",
  "remove",
  "move",
  "rename",
]);
const EXEC_TOOLS = new Set(["bash", "shell", "exec", "run"]);
const READ_HINT = /\b(get|list|read|search|find|query|show|describe)\b/i;
const WRITE_HINT =
  /\b(write|edit|create|delete|update|send|post|put|patch|remove|run|exec)\b/i;

export type ToolRisk = "low" | "medium" | "high";
export type ToolKind =
  | "read"
  | "write"
  | "exec"
  | "network"
  | "mcp_read"
  | "mcp_write"
  | "unknown";

export function classifyTool(toolName: string): {
  risk: ToolRisk;
  kind: ToolKind;
} {
  const name = String(toolName || "");
  const bare = name.includes(":")
    ? name.slice(name.lastIndexOf(":") + 1)
    : name;
  const mcp = name.startsWith("mcp:") || name.includes("/");

  if (READ_TOOLS.has(bare.toLowerCase())) {
    return { risk: "low", kind: mcp ? "mcp_read" : "read" };
  }
  if (WRITE_TOOLS.has(bare.toLowerCase())) {
    return { risk: "high", kind: mcp ? "mcp_write" : "write" };
  }
  if (EXEC_TOOLS.has(bare.toLowerCase())) {
    return { risk: "high", kind: "exec" };
  }
  if (/^(fetch|http|web|browser|network)/i.test(bare)) {
    return { risk: "high", kind: "network" };
  }
  if (mcp) {
    if (READ_HINT.test(bare) && !WRITE_HINT.test(bare)) {
      return { risk: "low", kind: "mcp_read" };
    }
    return { risk: "high", kind: "mcp_write" };
  }
  return { risk: "medium", kind: "unknown" };
}

export interface PermissionGateOptions {
  policy?: PermissionPolicy;
  timeoutMs?: number;
  now?: () => number;
  bus?: EventBus;
}

interface PendingRecord {
  req: PermissionRequest;
  risk: ToolRisk;
  kind: ToolKind;
  state: "requested" | "granted" | "denied" | "timed_out";
  decision?: PermissionDecision;
  expiresAt: number;
  seq?: number;
  timer: ReturnType<typeof setTimeout> | null;
  promise: Promise<PermissionDecision>;
  resolvePromise: (d: PermissionDecision) => void;
}

export function createPermissionGate(options: PermissionGateOptions = {}) {
  const policy = options.policy ?? "confirm_risky";
  if (!["always", "never", "confirm_risky"].includes(policy)) {
    throw new Error(`unknown policy: ${policy}`);
  }
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const now = options.now ?? Date.now;
  const bus = options.bus;
  const pending = new Map<string, PendingRecord>();
  const finished = new Map<string, PendingRecord>();
  const sessionAllow = new Map<SessionId, PermissionRememberRule[]>();
  const permanent: PermissionRememberRule[] = [];

  function pathFromArgs(args: unknown): string | null {
    if (!args || typeof args !== "object") return null;
    const row = args as Record<string, unknown>;
    for (const key of ["path", "file", "filepath", "target"]) {
      if (typeof row[key] === "string") return row[key];
    }
    return null;
  }

  function matchesMemory(
    list: PermissionRememberRule[],
    req: PermissionRequest,
  ): boolean {
    const path = pathFromArgs(req.args);
    return list.some((rule) => {
      if (rule.toolName && rule.toolName !== req.toolName) return false;
      if (rule.pathPrefix && !path?.startsWith(rule.pathPrefix)) {
        return false;
      }
      return true;
    });
  }

  function publish(
    type:
      | "permission.requested"
      | "permission.granted"
      | "permission.denied"
      | "permission.timed_out",
    sessionId: SessionId,
    payload: unknown,
    causeSeq?: number,
  ): number | undefined {
    if (!bus) return undefined;
    return bus.publish({
      sessionId,
      type,
      source: type === "permission.requested" ? "environment" : "user",
      payload,
      ...(causeSeq != null ? { causeSeq } : {}),
    }).seq;
  }

  function finish(
    record: PendingRecord,
    decision: PermissionDecision,
    type: "permission.granted" | "permission.denied" | "permission.timed_out",
  ): void {
    if (record.state !== "requested") return;
    record.state =
      type === "permission.timed_out"
        ? "timed_out"
        : decision === "deny"
          ? "denied"
          : "granted";
    record.decision = decision;
    if (record.timer) clearTimeout(record.timer);
    publish(
      type,
      record.req.sessionId,
      { requestId: record.req.id, decision, risk: record.risk },
      record.seq,
    );
    record.resolvePromise(decision);
    pending.delete(record.req.id);
    finished.set(record.req.id, record);
  }

  function autoDecision(
    req: PermissionRequest,
    risk: ToolRisk,
  ): PermissionDecision | null {
    if (policy === "always") return "allow";
    if (policy === "never") return "deny";
    if (matchesMemory(permanent, req)) return "allow";
    const rules = sessionAllow.get(req.sessionId) ?? [];
    if (matchesMemory(rules, req)) {
      return "allow_session";
    }
    if (risk === "low") return "allow";
    return null;
  }

  function openRequest(
    req: PermissionRequest,
    restored?: Pick<PermissionRestoreRecord, "expiresAt">,
  ): Promise<PermissionDecision> {
    const { risk, kind } = classifyTool(req.toolName);
    const auto = autoDecision(req, risk);
    let resolvePromise: (d: PermissionDecision) => void = () => undefined;
    const record: PendingRecord = {
      req,
      risk,
      kind,
      state: "requested",
      expiresAt: restored?.expiresAt ?? now() + timeoutMs,
      seq: undefined,
      timer: null,
      promise: new Promise((resolve) => {
        resolvePromise = resolve;
      }),
      resolvePromise,
    };

    if (auto) {
      record.state = auto === "deny" ? "denied" : "granted";
      record.decision = auto;
      publish(
        auto === "deny" ? "permission.denied" : "permission.granted",
        req.sessionId,
        { requestId: req.id, decision: auto, risk, kind, automatic: true },
      );
      finished.set(req.id, record);
      queueMicrotask(() => record.resolvePromise(auto));
      return record.promise;
    }

    if (now() >= record.expiresAt) {
      record.state = "timed_out";
      record.decision = "deny";
      publish("permission.timed_out", req.sessionId, {
        requestId: req.id,
        decision: "deny",
        risk,
      });
      finished.set(req.id, record);
      queueMicrotask(() => record.resolvePromise("deny"));
      return record.promise;
    }

    pending.set(req.id, record);
    record.seq = publish("permission.requested", req.sessionId, {
      requestId: req.id,
      toolName: req.toolName,
      risk,
      kind,
      reason: req.reason,
    });
    const wait = Math.max(0, record.expiresAt - now());
    record.timer = setTimeout(
      () => finish(record, "deny", "permission.timed_out"),
      wait,
    );
    record.timer.unref?.();
    return record.promise;
  }

  return {
    request(req: PermissionRequest): Promise<PermissionDecision> {
      if (!req?.id || !req.sessionId || !req.toolName) {
        throw new Error("invalid permission request");
      }
      const existing = pending.get(req.id);
      if (existing) return existing.promise;
      const done = finished.get(req.id);
      if (done) return done.promise;
      return openRequest(req);
    },

    resolve(id: string, decision: PermissionDecision): void {
      if (!["allow", "deny", "allow_session"].includes(decision)) {
        throw new Error(`unknown decision: ${decision}`);
      }
      const record = pending.get(id);
      if (!record) return;
      if (decision === "allow_session") {
        const list = sessionAllow.get(record.req.sessionId) ?? [];
        list.push({ toolName: record.req.toolName });
        sessionAllow.set(record.req.sessionId, list);
      }
      finish(
        record,
        decision,
        decision === "deny" ? "permission.denied" : "permission.granted",
      );
    },

    remember(rule: PermissionRememberRule): void {
      permanent.push(rule);
    },

    restore(records: PermissionRestoreRecord[]): void {
      for (const saved of records) {
        openRequest(saved.req, saved);
      }
    },

    getPending(): PermissionPending[] {
      return [...pending.values()].map((record) => ({
        id: record.req.id,
        sessionId: record.req.sessionId,
        toolName: record.req.toolName,
        risk: record.risk,
        kind: record.kind,
        state: record.state,
        expiresAt: record.expiresAt,
      }));
    },
  };
}
