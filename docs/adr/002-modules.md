# ADR-002 模块清单与接口契约

- 状态：**已采纳**
- 日期：2026-08-13
- 前置：ADR-001（C：工作台 + Pi Runtime + 自研控制面）、`docs/architecture-notes.md`、`docs/adr/mcp-version.md`、`docs/notes/acp.md`
- 落地：#15 按本文划 package，禁止回头抄建设手册 §5 草案
- **被修订**：[ADR-004](./004-memory.md) 补入 **Memory**（第 12 个模块，编排层，与 Workspace 平级）。本文的模块清单**不完整**，读模块边界时必须与 ADR-004 合起来看。Memory 是本文的规划遗漏，不属于「第一期明确不做」的 8 条。

## 决定

第一期（阶段 2 可运行底座）保留 **10 个模块**。其中 3 个是薄适配（直接用现成），7 个自研。阶段 3 再加 4 个远程模块，接口现在定向，代码后写。

建设手册阶段 1 表对照：

| 手册模块 | 本期 | 怎么做 |
|---|---|---|
| 工作台 UI | **做** | 自研 Web 壳 |
| 会话服务 | **做** | 自研 JSONL |
| 工作区服务 | **做** | 自研；布局学 Proma |
| Agent Runtime | **现成** | Pi `createAgentSession`；只写适配器 |
| Skills 加载器 | **现成+薄封装** | 目录约定自研，加载走 Pi ResourceLoader |
| MCP 客户端 | **做** | TS v2 SDK，锁 2026-07-28，映射 Pi customTools |
| Provider Adapter | **现成** | `pi-ai`，不自研多模型层 |
| 会话事件总线 | **做** | 自研；接口本期钉死 |
| （手册未列）ACP Client | **做** | 一等；只做 Client，锁 v1 |
| （手册未列）权限门 | **做** | 自研；挂 `beforeToolCall` / ACP `request_permission` |
| （手册未列）Chat path | **做（不阻塞 Agent）** | 直连 `pi-ai`，不进权限/Skills/MCP |

依赖方向（箭头 = 「调用 / 订阅」）：

```
UI ──► Session ──► EventBus
 │         │
 │         ├─► Workspace
 │         ├─► PermissionGate ◄── RuntimeAdapter ◄── Pi
 │         ├─► McpHost ──► Pi customTools
 │         ├─► SkillsDirs ──► Pi ResourceLoader
 │         └─► AcpClient ──► 外部 Agent 子进程
 │
 └── ChatPath ──► pi-ai          （不经 Permission / Workspace 工具）

阶段 3：Daemon ──► Session + EventBus + PermissionGate
         Bridge / Pairing / Pwa ──► Daemon
```

禁止反向：Pi / ACP Agent 不得 import UI；EventBus 不得 import 传输层；MCP/ACP 不得绕过 PermissionGate 执行危险副作用。

---

## 保留模块

下列签名是 **契约**，不是实现。类型名可在 #15 微调，语义不能改。

### 1. Workbench UI

- **职责**：对话、工作区切换、文件树、设置、本机权限按钮。不跑循环，不碰磁盘约定以外的状态。
- **第一期**：最小 Web 壳（Vite + 本机 HTTP）是默认验证面；可选 Electron 壳见 ADR-005。渲染进程仍只打本机 HTTP。无 IM、无语音、无看板。
- **依赖**：只调 Session、Workspace、EventBus、PermissionGate。
- **接口**：无库 API。对内核只通过下面各模块的函数 / 订阅。远程 UI 走同一 EventBus，不另开 IPC 语义。

### 2. Session

- **职责**：会话生命周期 + JSONL 持久化 + 恢复。不选下一步 Action。
- **第一期**：`~/.opentavi/sessions/{id}.jsonl` + 轻量索引。Chat 与 Agent 分文件、事件模型合一。无 fork UI（数据上预留 `parentId`）。
- **依赖**：EventBus（发布/注入）、Workspace（读根与配置）、RuntimeAdapter 或 AcpClient 或 ChatPath。
- **接口**：

```ts
type SessionId = string;
type SessionKind = 'chat' | 'agent' | 'acp';

interface SessionRecord {
  id: SessionId;
  kind: SessionKind;
  workspaceId: string;
  createdAt: string;
  parentId?: SessionId;
}

interface SessionService {
  create(input: { kind: SessionKind; workspaceId: string }): Promise<SessionRecord>;
  get(id: SessionId): Promise<SessionRecord>;
  list(filter?: { workspaceId?: string }): Promise<SessionRecord[]>;
  appendUserMessage(id: SessionId, text: string): Promise<void>;
  cancel(id: SessionId): Promise<void>;
  // 恢复：打开 JSONL，从 last seq 继续订 EventBus
}
```

### 3. Workspace

- **职责**：每项目的根目录、`skills/`、`mcp.json`、`AGENTS.md`、记忆文件。不执行工具。
- **第一期**：单机多工作区；根丢失只报告 `missing | not_directory | unavailable | available`，不写回索引。默认工作区不可删。
- **依赖**：无（最底层产品状态之一）。
- **接口**：

```ts
interface WorkspaceRecord {
  id: string;
  name: string;
  slug: string;
  projectRootPath: string | null;
}

interface WorkspaceService {
  list(): Promise<WorkspaceRecord[]>;
  get(id: string): Promise<WorkspaceRecord>;
  create(input: { name: string; projectRootPath?: string }): Promise<WorkspaceRecord>;
  relink(id: string, projectRootPath: string): Promise<void>;
  status(id: string): Promise<'available' | 'missing' | 'not_directory' | 'unavailable'>;
  skillsDir(id: string): string;   // 启用中的 Skills
  mcpConfig(id: string): Promise<McpServerConfig[]>;
  agentsMd(id: string): Promise<string | null>;
}
```

### 4. RuntimeAdapter（Agent Runtime）

- **职责**：把工作区/会话/权限/MCP 工具翻译成 Pi `createAgentSession` 参数；把 Pi 事件投影到 EventBus。
- **第一期**：进程内 SDK，**禁止** spawn `pi` CLI。四工具 + `beforeToolCall` 接 PermissionGate。不自研循环、不重写 read/write/edit/bash。
- **依赖**：Pi、PermissionGate、EventBus、Workspace、McpHost、SkillsDirs。
- **接口**：

```ts
interface RuntimeAdapter {
  start(session: SessionRecord): Promise<void>;
  prompt(sessionId: SessionId, text: string): Promise<void>;
  cancel(sessionId: SessionId): Promise<void>;
}
// Pi 事件 → EventBus：message.* / tool.* ；beforeToolCall → PermissionGate.request
```

### 5. SkillsDirs

- **职责**：约定工作区 `skills/` = 启用；把路径交给 Pi ResourceLoader。
- **第一期**：只扫本地目录 + `SKILL.md`。不做商店、不做跨工作区同步。
- **依赖**：Workspace。被 RuntimeAdapter 使用。
- **接口**：`listSkillPaths(workspaceId: string): Promise<string[]>`。加载语义全部交给 Pi。

### 6. McpHost

- **职责**：按 2026-07-28 连用户配置的 MCP server，把 tools 映成 Pi `customTools`。
- **第一期**：stdio + Streamable HTTP；无 `Mcp-Session-Id`；MRTR；至少跑通 `spikes/minimal-mcp-server`。不做旧 HTTP+SSE、不做 DCR、不做 Tasks 扩展。
- **依赖**：Workspace（读 `mcp.json`）、TS v2 SDK。**不**被 Pi 核心知道。
- **接口**：

```ts
interface McpHost {
  listTools(workspaceId: string): Promise<PiCustomTool[]>;
  // customTool handler 内部：callTool；若 resultType=input_required 则走 MRTR
  // 危险工具仍先过 PermissionGate（由 RuntimeAdapter 在 beforeToolCall 统一拦）
}
```

### 7. Provider（pi-ai）

- **职责**：多模型 chat/stream。渠道与 Key 的存放是工作台设置，不是新抽象层。
- **第一期**：直接用 `pi-ai`。接 1–2 家（含一个兼容端点即可）。不自研 adapter 框架。
- **依赖**：无（被 ChatPath 与 Pi session 使用）。
- **接口**：不包装。设置 UI 只负责 `apiKey` / `baseUrl` / `model` 落盘（加密 at rest）。

### 8. EventBus

- **职责**：会话事件可订阅、可注入、可按 offset 续订。进程内实现；不绑 WS/IPC。
- **第一期**：内存 + 与 Session JSONL 同一 `seq`。流式 delta **不**进 durable 日志。不加密（离开本机再由阶段 3 Bridge 封）。
- **依赖**：无传输、无 UI。被 Session / Runtime / ACP / Permission / 以后 Daemon 使用。
- **接口**（形状对齐 `docs/notes/openhands.md` §6）：

```ts
type EventSource = 'user' | 'agent' | 'environment' | 'system';

type EventType =
  | 'session.started' | 'session.ended'
  | 'message.user' | 'message.agent' | 'message.delta' // delta 非 durable
  | 'tool.started' | 'tool.updated' | 'tool.completed' | 'tool.failed'
  | 'permission.requested' | 'permission.granted' | 'permission.denied' | 'permission.timed_out'
  | 'session.cancel' | 'error';

interface BusEvent {
  seq: number;          // 单调，订阅 cursor
  id: string;           // 稳定 uuid
  ts: string;
  sessionId: SessionId;
  type: EventType;
  source: EventSource;
  causeSeq?: number;
  payload: unknown;     // 禁止明文密钥
}

interface EventBus {
  publish(event: Omit<BusEvent, 'seq' | 'id' | 'ts'> & Partial<Pick<BusEvent, 'id'>>): BusEvent;
  subscribe(sessionId: SessionId, fromSeq: number, cb: (e: BusEvent) => void): () => void;
  get(sessionId: SessionId, seq: number): BusEvent | undefined;
}
```

注入路径：远程/UI 一律 `publish`（`message.user` / `permission.granted` / `session.cancel`），禁止直调 Runtime。

### 9. PermissionGate

- **职责**：策略 + 待批队列 + 本机/远程确认。不在服务端代批。
- **第一期**：Always / Never / ConfirmRisky。挂 Pi `beforeToolCall` 与 ACP `session/request_permission`。超时发 `permission.timed_out`。
- **依赖**：EventBus。被 RuntimeAdapter、AcpClient 调用。
- **接口**：

```ts
type PermissionDecision = 'allow' | 'deny' | 'allow_session';

interface PermissionRequest {
  id: string;
  sessionId: SessionId;
  toolName: string;
  args: unknown;
  reason?: string;
}

interface PermissionGate {
  request(req: PermissionRequest): Promise<PermissionDecision>; // 可挂起
  resolve(id: string, decision: PermissionDecision): void;      // UI / 远程注入
}
```

MCP elicitation（MRTR）**不是**权限门，不要揉进这个状态机。

### 10. AcpClient

- **职责**：stdio JSON-RPC 驱动外部编码 Agent。消费 `session/update` 与 `session/request_permission`。
- **第一期**：锁 ACP v1 + capability 协商。用官方 TS SDK。至少一个 Agent（建议 OpenCode 或 Gemini CLI）跑通。不做 ACP Agent 出口、不解析 PTY、不把 draft HTTP 传输当主路径。
- **依赖**：Workspace（cwd + MCP 配置交给 Agent）、PermissionGate、EventBus、官方 `@agentclientprotocol/sdk`。
- **接口**：

```ts
interface AcpClient {
  start(input: { sessionId: SessionId; cwd: string; agentCommand: string[]; mcp: McpServerConfig[] }): Promise<void>;
  prompt(sessionId: SessionId, text: string): Promise<void>;
  cancel(sessionId: SessionId): Promise<void>;
}
```

### 11. ChatPath（最小，不阻塞 Agent）

- **职责**：无工作区副作用的问答 / 流式。
- **第一期**：`pi-ai.stream` → EventBus `message.*`。无 Skills、无 MCP、无权限门。
- **依赖**：Provider、Session、EventBus。
- **接口**：`chat(sessionId, text): Promise<void>`。

---

## 阶段 3 模块（只定向，本期不实现）

| 模块 | 职责 | 依赖方向 |
|---|---|---|
| Daemon | 本机常驻；注册可遥控会话；远程 spawn | → Session / EventBus / PermissionGate |
| Pairing | QR / 一次性 token | → Daemon |
| Bridge | 密文收发；可挂 Relay | → Daemon；**不**碰工具执行 |
| PWA | 列表 / 聊天 / 批准 / 推送入口 | → Bridge；只讲 EventBus 事件，不讲 Pi/ACP |

第一期远程加密：TLS + 应用层会话密钥即可。完整 E2E 中继不做。

---

## 第一期明确不做

写进本文防止范围蔓延（与 ADR-001 一致）：

- 自研 Agent 循环 / 自研四工具 / 自研多模型层
- ACP Agent 出口（让 Zed 接我们）
- PTY / TUI wrapper（Happy 已废弃路径）
- 看板编排、Leader–Worker、自动 Review 流水线
- 完整移动 App、多设备时钟、完整 E2E 中继
- 旧 MCP（HTTP+SSE、`Mcp-Session-Id`、`initialize` 主路径）
- Roots / Sampling / Logging / Tasks 扩展当一等能力
- 合入 Agent Kanban 源码（FSL，与 AGPL 不兼容）

---

## 对后续卡

- **#15**：一个 package 对一个上表模块（RuntimeAdapter / SkillsDirs 可与 `runtime` 同包，但 README 仍分节）。工具链自定，四条命令：build / typecheck / test / lint。
- **#16**：只实现 EventBus 契约 + 一页说明；进程内即可。
- **#17**：只实现 PermissionGate 契约；adapter 后挂。
- **#18–#23**：阶段 2 实现卡，不得扩大到「不做」清单。
- **#24–#28**：阶段 3；未完成 #16/#17 不得开工。

## 推翻条件

- ADR-001 被推翻。
- Pi / ACP / MCP 锁定版本发生破发且官方 SDK 在 12 个月内不跟。
- 实践证明 Chat 与 Agent 必须共用权限门（再开 ADR，不要偷偷把 ChatPath 接进去）。
