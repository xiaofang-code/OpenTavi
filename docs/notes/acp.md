# ACP 规范精读与一等对接评估

> 阅读对象：[agentclientprotocol.com](https://agentclientprotocol.com) 文档源 + [agentclientprotocol/agent-client-protocol](https://github.com/agentclientprotocol/agent-client-protocol)（Apache-2.0）
> 稳定线：**protocol v1**（`initialize.protocolVersion = 1`）
> v2：2026-07-20 进入 Draft，**无 GA 时间表**；官方要求生产默认仍走 v1
> 产出任务：#8

**不是** IBM 的同名 [Agent Communication Protocol](https://agentcommunicationprotocol.dev)。本仓库说 ACP 一律指 Zed + JetBrains 共治的 **Agent Client Protocol**。

---

## 决策建议（先看这个）

| 问题 | 建议 |
|---|---|
| 是否升为一等公民？ | **是。** 作为**本地编辑器 ↔ Agent 互操作协议**，与 MCP（工具/资源）、自建远程控制面并列，而不是「可选附录」。 |
| 第一期做什么？ | 做 **ACP Client**（工作台 spawn / 驱动外部 Agent）。 |
| 是否同时做 ACP Agent？ | **第一期不做。** 等自有 Runtime 稳定后再加，让 Zed / JetBrains 反向接入。 |
| 锁哪个版本？ | **锁 v1 + capability 协商。** 跟踪 v2 Draft，不阻塞实现；v2 稳定后再双栈。 |
| 远程 / 手机接管？ | **ACP 不覆盖。** E2E 中继、配对、推送、多端接管走自建 Daemon / Bridge。 |

一句话：学 LSP 的位置放 ACP——解决「工作台怎么跟一堆现成 Agent 说话」；Happy / Claude Remote Control 那层仍要自建。

---

## 1. 协议是什么

ACP 标准化 **Client（编辑器 / 工作台）** 与 **Agent（会改代码的编码智能体）** 之间的双向通信，对标 LSP。

- 编码：JSON-RPC 2.0，UTF-8，**一行一条**（消息内不得嵌换行）
- 稳定传输：**stdio**。Client 把 Agent 拉成子进程，stdin/stdout 跑协议，stderr 仅日志
- 远程传输：文档写 HTTP / WebSocket「适合远程」，但 **Full support for remote agents is a work in progress**。`protocol/v1/transports.mdx` 里 Streamable HTTP 仍是 draft；独立 RFD 在讨论 POST+SSE / WebSocket，尚未成为稳定线
- 类型尽量复用 MCP JSON；另加 diff、plan、tool_call 等编码 UX 类型
- 用户可见文本默认 Markdown

信任模型（官方 architecture）：**你在信任的编辑器里跟信任的模型说话**。编辑器把本地文件和 MCP 配置交给 Agent，同时用权限请求管工具。这不是零信任远程协议。

### 连接生命周期（v1）

```text
initialize（版本 + capabilities + clientInfo/agentInfo）
  → authenticate（若 agent 声明 authMethods）
  → session/new | session/load | session/resume
  → session/prompt
       ↺ session/update（消息块 / tool_call / plan / 命令 / 模式）
       ↺ session/request_permission
       ↺ fs/*、terminal/*（若 Client 声明了能力）
  → session/prompt 的 stop reason 结束这一 turn
```

`session/new` 必带 **绝对路径 cwd** + 一组 **MCP server 配置**；Agent 自己去连 MCP（或走 Client 提供的 stdio 代理）。

### v1 方法面（schema/v1/meta.json）

Agent：`initialize`、`authenticate`、`logout`、`session/{new,load,set_mode,set_config_option,prompt,cancel,list,delete,resume,close}`

Client：`session/request_permission`、`session/update`、`fs/{read,write}_text_file`、`terminal/{create,output,release,wait_for_exit,kill}`、`elicitation/{create,complete}`

协议层：`$/cancel_request`

非破坏性能力用 `initialize` 里的 capabilities 开关；省略 = 不支持。自定义扩展走 `_meta`、下划线方法名。

### v2 Draft 会破什么（2026-07-20）

- prompt 不再「拥有整个 turn」：`session/prompt` 只表示消息被接收；`session/update` 可在任意时刻推；用 idle `state_update` 表示可接受下一输入（背景工作可继续）
- 消息 / tool call / 终端输出按稳定 ID patch
- diff 从 old/new 文本改为结构化文件变更（含可选 `git_patch`）
- 权限请求与 tool call 解耦（自带 title/description + 可扩展 subject）
- 枚举默认可前向兼容（`_` 前缀私有变体）
- 方法更名：`authenticate` → `auth/login` 等
- v2 schema 的 Client 方法面暂时**没有** `fs/*` / `terminal/*`（挪到 v2 RFD 的 client filesystem/terminal capabilities）——再一个不要现在锁 v2 的理由

官方原话：Draft 会改；生产必须用版本协商 **且** feature flag；**加 v2 不等于丢 v1**。

---

## 2. 生态（证明「一等」有人用）

官方 agents 列表已远超 30 个，包括：Claude Agent（Zed adapter）、Codex CLI（Zed adapter）、Gemini CLI、GitHub Copilot CLI、Cursor、Goose、Cline、OpenCode、OpenHands、Pi（`pi-acp` adapter）、Junie、Kimi CLI、Qwen Code 等。

Client：Zed、JetBrains、Neovim 多家插件、VS Code 扩展、Qt Creator、Emacs、Obsidian，以及若干桌面/Web ACP UI。

官方 SDK：TypeScript / Python / Rust / Java / Kotlin。实现应走 SDK + `schema/v1`，不要手写 JSON-RPC 信封。

Registry：`https://cdn.agentclientprotocol.com/registry/v1/latest/registry.json`（只收声明了认证的 Agent）。

---

## 3. 四个必答问题

### Q1. 做 ACP Client 能否省掉「包 CLI」的全部工作量？

**不能全部省掉，能省掉「解析 TUI / PTY 包一层」这一类工作。**

| 省得掉 | 省不掉 |
|---|---|
| 对 **原生 ACP Agent**（Gemini CLI、OpenCode、OpenHands、Copilot CLI、Cursor、Goose…）不再需要 Happy 式 PTY wrapper | 进程生命周期、PATH / cwd / env、渠道与 API Key 注入 |
| 会话、流式输出、diff、权限、终端、取消都有类型化 RPC | 工作区、Skills、本机 MCP 目录、权限策略 UI |
| 用 Registry 发现可安装 Agent | 自己的 Chat / 记忆 / 远程控制面 |
| | 仍只有 TUI、没有 ACP 的 Agent（或质量差的 adapter） |

注意：Claude Agent、Codex、Pi 在官方列表里仍是 **adapter**（`claude-agent-acp`、`codex-acp`、`pi-acp`）。Adapter 本身就是一种「包 CLI」，只是包的是 ACP 而不是 ANSI。

对 OpenTavi：ACP Client 替代的是「每个 Agent 写一套私有 IPC」；**不替代** Runtime，也不替代 Happy 那种「把任意现有 TUI 变成遥控器」——后者只对非 ACP Agent 才需要，且应后置。

### Q2. 是否同时做 ACP Agent（让 Zed / JetBrains 用我们的 Runtime）？

**第一期只做 Client。Agent 面列为阶段 4 可选出口。**

理由：

- 产品第一优先是「本机工作台 + 自有 Runtime + 远程控制」。Client 立刻带来 30+ 外部 Agent。
- 做 Agent 等于把 Pi/自研循环的会话、工具、权限、diff **再投影一遍**到 ACP。在内部事件总线（#16）和权限门（#17）稳定之前做，会双份状态机。
- Zed/JB 分发是增长渠道，不是阶段 0–2 的阻塞项。
- 若以后做 Agent：用官方 TS/Rust SDK，capabilities 按需声明，不要承诺 v2。

### Q3. 锁 v1 + capability，还是等 v2？

**锁 v1 + `initialize` capability 协商。**

- 当前稳定线就是整数 `protocolVersion: 1`（README 原文）。
- v1 已用 RFD 加了 15+ 个可选能力（session list/resume/close/delete、elicitation、config options、usage…），不必为新功能等大版本。
- v2 Draft 无 GA；官方明确：不要默认上生产；v1-only 对端会长期存在。
- 实现策略：Client 在 `initialize` 报自己支持的最新 **稳定** 大版本（现在是 1）；Agent 回选交集。把 v2 代码路径藏在 flag 后，schema 跟 `schema/v2` 走，但不作为验收。

### Q4. ACP 不覆盖的部分是否由自建控制面承担？

**是，必须自建。** ACP 即使将来有远程传输，解决的也是「编辑器连云端 Agent」，不是「手机遥控本机 Agent」。

| 能力 | ACP | 自建控制面（Daemon / Bridge） |
|---|---|---|
| 本地 spawn Agent、会话、流式 UX | ✅ stdio | 可订阅同一会话事件 |
| 工具权限批准（编辑器内） | ✅ `session/request_permission` | 远程按钮应复用同一权限门 |
| 本机文件 / 终端 | ✅ 可选 Client 能力 | 执行仍在本机 |
| MCP 配置下发 | ✅ `session/new.mcpServers` | 工作区 MCP 目录仍是我们的 |
| E2E 加密中继 | ❌ | ✅ |
| 设备配对 / QR / token | ❌ | ✅ |
| 推送（完成 / 卡住 / 要决策） | ❌ | ✅ |
| 多设备同时在线、会话镜像到手机 | ❌（远程传输 WIP，且无设备模型） | ✅ |
| 远程 spawn 新会话 | ❌（无设备在线模型） | ✅ |

映射：工作台内的 ACP `session/update` / `request_permission` 应进入 #16 的会话事件总线，再由 Bridge 加密外送。不要让手机去讲 ACP。

---

## 4. 和相邻协议的位置

```text
MCP     = Agent 能碰到什么外部系统（工具 / 资源）
ACP     = 工作台 / IDE 怎么驱动一个编码 Agent（会话 / 权限 / diff）
Skills  = 按什么流程碰
自建控制面 = 人在另一台设备上怎么看、怎么批、怎么收推送
```

Proma 选择「主进程直接调 Pi SDK」。OpenTavi 建议：

- **自有 Runtime**：可以像 Proma 一样进程内调 Pi（快、可控）。
- **外部 Agent**（Claude / Codex / OpenCode / Gemini…）：一律 ACP Client，不要再为每家写 PTY wrapper。
- 内部 Runtime 与 ACP Client 共用会话事件 + 权限门，这样远程控制面只对接一种事件模型。

许可证：ACP 规范与 SDK 为 Apache-2.0，可被 AGPL 项目链接；不要把规范文本整份复制进仓库。

---

## 5. 建议写入 ADR / 骨架的条目（本卡不改 ADR）

给 #13 / #14 / #15 的现成句子：

1. ACP 是一等本地互操作协议；第一期只实现 **Client**。
2. 协议锁 **v1**，能力靠 `initialize` 协商；v2 仅跟踪。
3. 外部编码 Agent 优先 ACP；没有 ACP 的 CLI 不在阶段 1 用 PTY 硬包。
4. 远程控制不走 ACP；配对 / 中继 / 推送 / 多端属于自建控制面。
5. SDK 优先官方 TypeScript（若桌面用 TS）或 Rust；schema 以仓库 `schema/v1` 为准。

---

## 6. 源码 / 文档地图

| 主题 | 路径 |
|---|---|
| 定位 | `docs/get-started/introduction.mdx` |
| 架构 / MCP 转发 | `docs/get-started/architecture.mdx` |
| v1 总览 | `docs/protocol/v1/overview.mdx` |
| 版本与能力 | `docs/protocol/v1/initialization.mdx` |
| 传输 | `docs/protocol/v1/transports.mdx` |
| 会话 | `docs/protocol/v1/session-setup.mdx` |
| 工具与权限 | `docs/protocol/v1/tool-calls.mdx` |
| v2 Draft 公告 | `docs/announcements/acp-v2-draft.mdx` |
| 远程传输 RFD | `docs/rfds/streamable-http-websocket-transport.mdx` |
| 方法表 | `schema/v1/meta.json` / `schema/v2/meta.json` |
| Agent / Client 列表 | `docs/get-started/agents.mdx`、`clients.mdx` |
