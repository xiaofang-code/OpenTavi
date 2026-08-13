# Pi 精读：三层包与扩展机制

来源：https://github.com/earendil-works/pi（MIT，自 `badlogic/pi-mono` 迁至 `earendil-works`）  
文档：https://pi.dev  
读本：2026-08-13 浅克隆 `main`，包版本 **0.84.1**（Canopy 现用 0.82.1，API 同族）  
对照：Canopy `apps/electron/src/main/lib/adapters/pi-agent-adapter.ts` 已用 SDK 嵌入

## 三层边界

```
应用 / CLI / Electron 壳
        │  createAgentSession() / RPC / ExtensionAPI
        ▼
@earendil-works/pi-coding-agent     会话、工具、Skills、Extensions、Packages、TUI/RPC/SDK
        │  Agent / AgentHarness / beforeToolCall
        ▼
@earendil-works/pi-agent-core       Agent 循环、工具执行、事件流、会话树 / 压缩
        │  Models.stream() / Context / Tool
        ▼
@earendil-works/pi-ai               多模型统一 API（只收录支持 tool calling 的模型）
```

同仓还有：`pi-tui`（终端差量渲染）、`pi-telemetry`、`pi-protocol` + `pi-client` + `pi-server`（实验性远程会话，CBOR + Unix socket / 可换传输）、`pi-session-backend-sqlite-node`。

### `pi-ai`：多模型统一 API

- 抽象：`Models` 集合 + `Provider` 工厂；`stream` / `streamSimple` 出统一事件（`text_delta` / `thinking_*` / tool call 流）。
- 根入口 **无副作用**：provider 在 `@earendil-works/pi-ai/providers/*`，旧全局 API 在 `/compat`，可按需注册以控制包体。
- 能力：TypeBox 工具 schema、token/cost、思考档位、跨 provider 交接、Context 序列化、OAuth / credential store、自定义 `createProvider()`（OpenAI / Anthropic / Google 兼容）。
- **不是**：工作台、权限、MCP、会话 UI。

### `pi-agent-core`：Agent 循环与状态

- `Agent` + `agentLoop`：`prompt` / `continue` / `steer` / `followUp`。
- 事件：`agent_start/end` → `turn_start/end` → `message_start/update/end` → `tool_execution_start/update/end`。UI / 远程控制面应订阅这套事件，不要另起一套循环。
- 消息：`AgentMessage` 可声明合并自定义类型；`transformContext` 修剪/注入，`convertToLlm` 滤成 LLM 三件套（user / assistant / toolResult）。
- 工具：并行或串行；**`beforeToolCall` / `afterToolCall` 是权限门的官方挂钩**。`{ block, reason, terminate }` 即可拦截。
- Harness（较新）：会话 = 不可变 entry 树 + facts + lanes + usage ledger；可崩溃恢复、分叉、压缩。Canopy 仍主要走 `AgentSession` 兼容层。
- **没有内置权限系统**（README 原文）。默认等于启动用户权限。

### `pi-coding-agent`：可嵌入的编码 harness

- 四种模式：interactive TUI、print/JSON、**RPC（stdin/stdout JSONL）**、**SDK**。
- 默认四工具：`read` / `write` / `edit` / `bash`。其余靠扩展长。
- 嵌入首选：`createAgentSession()` + `session.subscribe()`（Canopy 即此路）。TS 应用不要为了嵌 Pi 去 spawn CLI。
- 实验性：`@earendil-works/pi-coding-agent/client` 的 `RemoteSession` + `PiClient`（传输中立）。适合「本机 daemon + 远端遥控」的传输层参考，**不是** Happy 那种手机 E2E 遥控成品。

## 扩展三件套

| 机制 | 是什么 | 谁执行 | 典型用途 |
|------|--------|--------|----------|
| **Skills** | `SKILL.md` 能力包，对齐 [Agent Skills](https://agentskills.io/specification) | 模型按描述按需 `read` 全文 | 流程/领域说明书；可复用 Claude/Codex 的 skills 目录 |
| **TypeScript Extensions** | `export default function (pi: ExtensionAPI)` | 进程内任意代码 | 自定义工具、拦截 `tool_call`、命令、UI、provider |
| **Packages** | npm/git 分发的 bundle（`package.json` 的 `pi` 键） | 安装后展开为上面两类 + prompts/themes | 分享扩展与 skills；`pi install npm:…` |

职责一句话：

- Skill = **告诉模型怎么做**（prompt，渐进披露）
- Extension = **改 runtime 行为**（工具、钩子、命令）
- Package = **分发与安装单元**

Pi 哲学（与建设手册对齐）：**核心极小，能力靠扩展长。** 明确不做：内置 MCP、子 Agent、权限弹窗、plan mode、todo、后台 bash。

## 循环里可插的点

```
用户输入 → session.prompt
  → transformContext / convertToLlm
  → pi-ai.stream
  → assistant message
  → beforeToolCall / extension "tool_call"   ← 权限门
  → tool execute（可并行）
  → afterToolCall
  → turn_end → shouldStopAfterTurn（压缩等）
  → 下一 turn 或 agent_end
```

权限批准、远程确认应挂在 `beforeToolCall` 或 extension `tool_call`（可 `ctx.ui.confirm`，也可换成自家 IPC / 手机批准）。不要重写循环。

## 哪些直接依赖 Pi，哪些必须自研

### 直接依赖（不要自研）

1. **多模型 Provider 层** — `pi-ai`（含 OAuth / 目录刷新 / 自定义兼容端点）。自研 adapters 是重复劳动。
2. **Agent 循环 + 工具调用 + 流式事件** — `pi-agent-core`。
3. **会话 / 压缩 / 分叉 / 恢复** — `createAgentSession` + SessionManager；不必从零写 JSONL。
4. **内置文件/bash 工具** — 用其 factory，用钩子包权限，不要重写 read/write/edit/bash。
5. **Skills 发现与注入** — 实现 Agent Skills 标准，可共用 `.agents/skills`。
6. **扩展加载模型** — 新能力优先写成 Extension / Skill / Package，而不是改核心。

### 不要当成品依赖（Pi 故意留空）

| 能力 | 原因 | 对本项目 |
|------|------|----------|
| **权限 / 批准状态机** | 官方「No permission popups」；只有 hook | **必须自研**（#17）。挂 `beforeToolCall`，状态机、策略、远程批准是自己的 |
| **MCP** | 官方「No MCP」；靠 extension（如 `pi-mcp-adapter`）或自写桥 | **必须自研或选一个 extension 再包一层**。工作台要把 MCP 当一等配置，不能指望 Pi 核心 |
| **工作区 / 多项目壳** | Pi 是单 cwd harness | **必须自研**（Proma/Canopy 那层：每项目 Skills/MCP/根目录） |
| **Chat vs Agent 产品模式** | Pi 只有 Agent | 工作台自己切 |
| **完整远程控制面** | `pi-client` 只是本机/可信传输上的会话 RPC；无 E2E、无推送、无多设备配对 | 传输可参考；产品形态对标 Happy，**自研 daemon/bridge** |
| **沙箱** | 无内置；文档指向容器 / Gondolin / OpenShell | 阶段 1 用 hook + OS 权限即可；强隔离另做 |
| **Electron / PWA UI** | 只有 TUI | 自研 |

### 视范围可选依赖

- `pi-tui`：只做终端壳时用；桌面工作台不用。
- `pi-client` / `pi-server` / `pi-protocol`：若遥控只接 Pi 会话，可当本机 control plane 传输；若还要包 Claude/Codex CLI，这条不够。
- 第三方 Pi Package（MCP、subagent）：能装则装，但协议与产品边界仍要自己锁。

## 对后续卡的含义

- **#13 ADR**：选 B（Pi 循环 + 自研事件总线 / 权限门 / 遥控器）与 Pi 设计一致。选 A 等于重做 `pi-ai` + `agent-core` + 再造一套扩展模型。
- **#16 事件总线**：最小集合可直接映射 Pi 事件：`message_*`、`tool_execution_*`、外加自研 `permission_request`（Pi 没有这条）。
- **#17 权限门**：实现为 `beforeToolCall` 适配器，不要改 Pi。
- **依赖许可**：MIT，可被本仓库 AGPL-3.0 吸收；保留版权声明。要求 **Node ≥ 22.19**。
- **版本追逐**：Canopy 已在打 patch（`pi-ai` / `pi-coding-agent`）。把 Pi 当 runtime 就要接受跟版本；这是建设手册里「最容易低估的工作量」之一。

## 建设手册订正

手册写「Pi = 精简核心 + 扩展优先」正确。需补三句：

1. Pi **明确拒绝**内置 MCP / 权限弹窗；工作台这两块不能「等 Pi 以后加」。
2. 嵌入路径是 **SDK `createAgentSession`**，不是包一层 CLI（CLI/RPC 留给非 TS 宿主）。
3. `pi-client` 远程会话是实验性、传输中立的 **本机会话 RPC**，不能替代 Happy 级遥控。
