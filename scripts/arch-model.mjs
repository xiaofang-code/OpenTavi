/**
 * The dependency contract, transcribed from ADR-002 §模块清单 and ADR-004.
 *
 * This file is not where architecture is decided — ADR-002 is. Changing an
 * allowance here without changing the ADR is exactly the "直接写代码加模块 =
 * 契约失效" that AGENTS.md forbids. Every entry cites the line it came from.
 *
 * Why a check exists at all: npm workspaces hoist every package into the root
 * node_modules, so `import "@opentavi/daemon"` resolves from anywhere, whatever
 * package.json says. tsc project references do not stop it either. Probed on
 * 2026-08-14 by making event-bus import daemon: typecheck and lint both passed.
 */

/** Layers, outermost last. Used only for error messages — the rules are explicit below. */
export const LAYERS = {
  "event-bus": "内核",
  permission: "内核",
  workspace: "基础",
  session: "编排",
  memory: "编排",
  runtime: "执行",
  "mcp-host": "执行",
  "acp-client": "执行",
  chat: "执行",
  daemon: "控制面",
  bridge: "控制面",
  pairing: "控制面",
  push: "控制面",
  web: "产品",
  pwa: "产品",
  desktop: "产品",
};

export const CONTROL_PLANE = ["daemon", "bridge", "pairing", "push"];

/**
 * What each workspace may import, verbatim from the ADR.
 * Absent from this map ⇒ may import nothing.
 */
export const ALLOWED = {
  // ADR-002 §8「依赖：无传输、无 UI」— the load-bearing invariant. Remote can be
  // bolted on later precisely because the bus knows nothing about transport.
  "event-bus": [],
  // ADR-002 §3「依赖：无（最底层产品状态之一）」
  workspace: [],
  // ADR-002 §9「依赖：EventBus」
  permission: ["event-bus"],
  // ADR-002 §6「依赖：Workspace（读 mcp.json）、TS v2 SDK」
  "mcp-host": ["workspace"],
  // ADR-004「依赖：Workspace（目录）→ Memory → RuntimeAdapter。禁止 import UI」
  memory: ["workspace"],
  // ADR-002 §2「依赖：EventBus（发布/注入）、Workspace（读根与配置）、RuntimeAdapter 或 AcpClient 或 ChatPath」
  session: ["event-bus", "workspace"],
  // ADR-002 §11「依赖：Provider、Session、EventBus」
  chat: ["event-bus", "session"],
  // ADR-002 §10「依赖：Workspace、PermissionGate、EventBus、官方 SDK」
  "acp-client": ["event-bus", "permission", "workspace"],
  // ADR-002 §4「依赖：Pi、PermissionGate、EventBus、Workspace、McpHost、SkillsDirs」
  // SkillsDirs 与 RuntimeAdapter 同包（README：「Pi 适配 + Skills / Extensions 目录」）。
  runtime: ["event-bus", "mcp-host", "memory", "permission", "workspace"],
  // 阶段 3，ADR-002 未定契约；按 architecture.md §4 控制面只讲 BusEvent。
  daemon: ["event-bus", "bridge"],
  bridge: ["event-bus"],
  pairing: [],
  push: [],
  pwa: ["event-bus"],
  web: ["event-bus"],
  // ADR-005：Electron 主进程只 spawn host，禁止 import @opentavi/* 进 renderer / main。
  desktop: [],
};

/**
 * Reverse edges tolerated only as `import type`. A type-only edge costs nothing
 * at runtime and cannot smuggle behaviour across a layer, but it is still a
 * crack: list it here so it stays visible instead of quietly spreading.
 */
export const TYPE_ONLY_EXCEPTIONS = [
  {
    from: "runtime",
    to: "session",
    // ADR-002 §2 puts the arrow the other way (Session → RuntimeAdapter).
    // `import type { SessionRecord }` is a shape, not a call. Resolving it means
    // moving SessionRecord to a shared type home — tracked, not done here.
    why: "import type { SessionRecord }；ADR-002 §2 的箭头是反的，待把该类型挪到共享处",
  },
];

/**
 * Composition roots wire everything together, so they necessarily import across
 * layers. ADR-002 §1 constrains the *UI*, and the UI here (index.ts / main.ts)
 * imports nothing at all. Keep this list tiny — it is the one hole in the wall.
 */
export const COMPOSITION_ROOTS = ["apps/web/src/host.ts"];
