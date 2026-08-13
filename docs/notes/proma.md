# Proma 源码精读：工作区 / Skills / MCP / 主进程拆分

> 阅读对象：[proma-ai/Proma](https://github.com/proma-ai/Proma) `main`（本笔记基于 2026-08 浅克隆）
> 协议：AGPL-3.0（2026-05-25 由 Apache/MIT 切换）
> 桌面包版本：`@proma/electron` 0.17.21
> Agent runtime：`@earendil-works/pi-*` **0.82.1**（`pi-ai` / `pi-agent-core` / `pi-coding-agent`，带 Proma 私有 patch）
> MCP SDK：`@modelcontextprotocol/sdk` ^1.29.0
> 产出任务：#5

本项目与 Proma 同为 AGPL-3.0，可以阅读并借鉴实现，但复制/派生文件必须保留 attribution。当前仓库尚未并入 Proma 代码。详见 [docs/licensing.md](../licensing.md)。

---

## 1. 一句话定位

Proma = **Electron 工作台壳 + 自管本地状态 + Pi Agent Runtime**。

- **Chat**：`@proma/core` 的 Provider Adapter 直连模型，主进程只做流式桥接、附件、轻量 function-calling。
- **Agent**：主进程编排层把渠道 / 工作区 / Skills / MCP / 权限翻译成 Pi 的 `createAgentSession` 参数；循环、工具、压缩、重试都在 Pi 里。
- README 对用户的边界：**Chat 给答案，Agent 去干活。**

对 OpenTavi 的直接含义：工作台层学 Proma 的拆分与本地文件布局；Runtime 层直接依赖 Pi，不要再包一层「第三家 Agent SDK」。

---

## 2. Chat vs Agent 职责边界

| | Chat | Agent |
|---|---|---|
| 入口 | `chat-service.ts` | `agent-orchestrator.ts` → `PiAgentAdapter` |
| 模型层 | `@proma/core` Provider Adapter（OpenAI / Anthropic / Google / 兼容） | `@earendil-works/pi-coding-agent` + 动态注册的 Proma 渠道 |
| 工具 | `ChatToolRegistry` + `ChatToolExecutor`，最多 999 轮续接 | Pi `customTools`：内置文件/shell + Proma 产品工具 + 用户 MCP 映射 |
| 权限 | 无工作区权限门 | `agent-permission-service` + `canUseTool` 注入 Pi |
| 工作区 / Skills / MCP | 不绑定项目根 | 每工作区独立 `skills/`、`mcp.json`、项目根 |
| 持久化 | `~/.proma/conversations.json` + `conversations/{id}.jsonl` | `~/.proma/agent-sessions.json` + `agent-sessions/{id}.jsonl` |
| 历史 | 可续写 | 早期 Claude runtime 会话只读（不可 continue / fork / rewind） |

通信主路径（README + `ipc.ts`）：

```text
@proma/shared 类型与 IPC 常量
  -> main/ipc.ts handlers
  -> preload/index.ts window.electronAPI
  -> renderer Jotai atoms + React
```

编排层刻意不碰 Electron：`AgentOrchestrator` 通过 `EventBus` + `SessionCallbacks` 发事件，由 `agent-service.ts` 再绑到 `webContents.send()`。Chat 则仍直接拿 `WebContents`。OpenTavi 若要做远程控制面，应学 Agent 这一侧的解耦，而不是 Chat 的直连 IPC。

---

## 3. 工作区模型

实现：`apps/electron/src/main/lib/agent-workspace-manager.ts`。

### 3.1 两层存储

| 层 | 路径 | 内容 |
|---|---|---|
| 索引 | `~/.proma/agent-workspaces.json` | `{ version, workspaces[] }`，轻量元数据（id / name / slug / projectRootPath / timestamps） |
| 目录 | `~/.proma/agent-workspaces/{slug}/` | Skills、MCP、记忆、会话 cwd、托管文件 |

索引版本现为 **v2**（v1→v2 默认启用 `skill-creator`）。写入走 `writeJsonFileAtomic`。

`projectRootPath` 是可选项：

- **有本地根**：用户选中的真实目录（`realpathSync` + 可读可写可执行检查）。`getProjectFilesPath()` 直接返回它。
- **无本地根（空白项目）**：回退到 Proma 托管的 `workspace-files/`，兼容历史数据。
- 运行前用 `getLocalProjectRootStatus()` 做硬阻断：`missing` / `not_directory` / `unavailable` / `available`。状态只附加到 IPC 返回值，**不写回索引**。
- 支持 `relink`（换文件夹）和 `restore`（路径缺失时在原路径建空目录）。

默认工作区 `slug: default` 不可删除，且至少保留一个项目。

### 3.2 单工作区目录

```text
~/.proma/agent-workspaces/{slug}/
├── AGENTS.md                 # 工作区级指令（旧 CLAUDE.md 幂等迁移）
├── memory/                   # 长期记忆（旧 .claude/memory/ 幂等迁移）
├── mcp.json                  # 该工作区用户 MCP（内置 MCP 不写入此文件）
├── skills/                   # 启用中的 Skills（Pi ResourceLoader 扫描）
├── skills-inactive/          # 禁用的 Skills（移出扫描路径，而不是改 frontmatter）
├── workspace-files/          # 空白项目的文件根
└── {sessionId}/              # 该会话独立 cwd
```

另有「附加目录 / 附加文件 / worktree repo」挂在工作区元数据上，编排层把 extra roots 写进 system prompt（Pi 内置工具 factory 不接收多 root）。

项目指令**不走 Pi 磁盘自动发现**：`project-instruction-resolver.ts` 只在用户授权的 `projectRoot` 内、从根走到目标路径，每层最多取一个候选（`AGENTS.md` > `AGENTS.MD` > `CLAUDE.md` > `CLAUDE.MD`），总预算 128 KiB。越界直接抛错。

---

## 4. Skills

- 规范：每个 Skill 一个目录 + `SKILL.md` YAML frontmatter（`name` / `description` / `group` / `icon` / `version`）。解析器去 BOM，支持 `|` / `>` block scalar。
- **启用 = 在 `skills/`，禁用 = 挪到 `skills-inactive/`**。Pi 只扫 active 目录。
- 新建工作区从 `~/.proma/default-skills/` 复制；该目录由 App bundle / 源码 `default-skills/` 按 semver 同步。退役 Skill 用显式白名单（当前 `brainstorming`），不根据 bundle 缺失自动删除，避免误删用户自装 Skill。
- 复制过滤：跳过 `.git` / `node_modules` / `dist` 等，防止启动期同步把主进程打爆。
- 编排层把 `getWorkspaceSkillsDir(slug)` 作为 `additionalSkillPaths` 交给 `DefaultResourceLoader`；显式 `@mention` 的 Skill 另走 `skillMentions`。
- 工作区 `AGENTS.md` 与 Skill 文件可在 UI 里读写；长期记忆是独立的 `memory/` 树，带符号链接防护，冲突不静默合并。

OpenTavi 可直接复用这个「目录即开关」模型，不要再发明一套 enabled 标志数据库。

---

## 5. MCP

两套来源，职责分开：

1. **用户 MCP**（每工作区 `mcp.json`）
   - `normalizeWorkspaceMcpConfig()` 规范化 `type`（stdio / http / sse），缺省则推断。
   - 与内置保留名冲突的条目被丢弃；内置 MCP **从不写进** `mcp.json`。
2. **内置 MCP**（`builtin-mcp/`）
   - `catalog.ts` 只提供展示元数据 + 可用性（登录态、API Key、是否已选工作区）。
   - 运行时注入在编排层，不与 catalog 循环依赖。

Pi **没有** Claude Agent SDK 那种 `mcpServers` 参数。Proma 在主进程用官方 `@modelcontextprotocol/sdk` 自己连 stdio / SSE / Streamable HTTP，再把 tools 映射成 Pi `customTools`（`adapters/pi-mcp-tools.ts`）。连接带 lease / 超时 / session-id 拒绝重试。

对 OpenTavi：MCP 客户端应是工作台/Runtime 自己的模块，经 Adapter 喂给 Pi；不要等 Pi 原生 MCP。

依赖版本线索：`@modelcontextprotocol/sdk@^1.29.0`。目标规范版本由任务 #9 锁定，这里只记录 Proma 实际用的 SDK。

---

## 6. `~/.proma/` 本地布局

开发模式目录名为 `~/.proma-dev/`（`PROMA_DEV=1` 或未打包 Electron），正式版 `~/.proma/`。全部 JSON / JSONL，**无应用数据库**（仅 `planning.db` 给任务/日程用）。

```text
~/.proma/
├── channels.json                 # 渠道 + 加密 API Key
├── settings.json
├── user-profile.json
├── proxy-settings.json
├── system-prompts.json
├── chat-tools.json
├── conversations.json            # Chat 索引
├── conversations/{id}.jsonl      # Chat 消息
├── attachments/{conversationId}/
├── agent-sessions.json           # Agent 索引（v2 = Pi-only）
├── agent-sessions/{id}.jsonl     # Agent 消息（SDKMessage 兼容协议）
├── agent-workspaces.json         # 工作区索引
├── agent-workspaces/{slug}/      # 见 §3.2
├── default-skills/               # 内置 Skill 用户侧缓存
├── sdk-config/                   # Pi session artifact（与 ~/.claude.json / ~/.pi 隔离）
├── scratch-pad.md
├── automations.json
├── planning.db
├── default-apps.json
├── feishu.json / feishu-bindings[-{botId}].json / feishu-metadata-{botId}.json
├── dingtalk.json / dingtalk-bindings-{botId}.json
└── wechat.json / wechat-sync.json / wechat-bindings.json
```

要点：

- Chat 与 Agent **索引 + JSONL 分家**，模式相同（`conversation-manager` / `agent-session-manager`）。
- Pi 的 session 文件落在 `sdk-config/` + 每会话 `piSessionDir`，不污染用户的 Claude Code / Pi CLI 配置。
- 飞书 / 钉钉 / 微信是 **IM 桥接**（远程触发），不是 Happy 式会话接管。

---

## 7. 主进程服务拆分

文件集中在 `apps/electron/src/main/lib/`。按职责归类（不是完整清单）：

| 服务 | 文件 | 职责 |
|---|---|---|
| 编排 | `agent-orchestrator.ts` | 并发守卫、解密渠道、拼 env、走 Adapter、累积事件、持久化、标题、错误 |
| Pi 适配 | `adapters/pi-agent-adapter.ts` | `createAgentSession`、ResourceLoader 覆盖、消息协议转换、压缩/重试 |
| 会话 | `agent-session-manager.ts` | Agent 索引 + JSONL；cwd / worktree / rewind |
| 工作区 | `agent-workspace-manager.ts` | 项目、Skills、MCP、记忆、附加路径 |
| Chat | `chat-service.ts` + `conversation-manager.ts` | 非 Pi 的流式对话 |
| 渠道 | `channel-manager.ts` | CRUD、Key 加密、连通性、OAuth 回写 |
| 权限 | `agent-permission-service.ts` | `canUseTool` 状态机 |
| 浏览器 | `browser-controller.ts` + `browser-*.ts` | 内置托管浏览器 / CDP |
| 记忆刷新 | `agent-memory-refresh-service.ts` | Chat/Agent 共享工作区记忆的变更提示 |
| IM 桥 | `feishu-bridge.ts` / `dingtalk-bridge.ts` / `wechat-bridge.ts` | 远程触发，非实时接管 |
| 路径 | `config-paths.ts` | `~/.proma/` 唯一真源 |
| 事件 | `agent-event-bus.ts` | 编排与 IPC 解耦 |

Pi 相关适配器再拆一层（`pi-mcp-tools`、`pi-builtin-tools`、`pi-message-adapter`、`pi-model-registry`、`pi-resource-loader-overrides`、`pi-project-instruction-scope`），避免 orchestrator 直接依赖 SDK 细节。

打包约束：`esbuild` 把 `@earendil-works/pi-*` 标成 external；`sync:runtime-deps` 在 `electron-builder` 前拷贝 runtime closure + native + `pdfjs-dist`。改工作台打包时必须保持这条链。

---

## 8. Pi runtime 怎么接进去

`PiAgentAdapter.query()` 的关键步骤：

1. 动态 `import('@earendil-works/pi-coding-agent')`（保持 external，避免打进 main bundle）。
2. `SessionManager.create/open(cwd, piSessionDir)` —— 恢复靠 session 文件，找不到则报错。
3. `buildModel()` 把 Proma 渠道映射成 Pi model runtime（OpenAI Chat/Responses、Anthropic Messages、Google、Codex/xAI OAuth 等）。
4. `SettingsManager.inMemory`：自动压缩（窗口约 80% 预留）、原生 retry（最多 8 次 / 累计 5 分钟），**不用外层重投 prompt**（避免副作用工具重跑）。
5. `DefaultResourceLoader`：
   - `agentsFilesOverride`：Proma 已校验的 instruction files，关掉 Pi 自动发现。
   - `additionalSkillPaths` + `skillsOverride`：工作区 Skills。
   - `systemPromptOverride`：编排层拼好的系统提示。
6. `createAgentSession({ noTools: 'builtin', customTools })`：关掉 Pi 内置工具集，改用 Proma 包装过的 builtin + 产品工具 + MCP tools。
7. `session.agent.toolExecution = 'sequential'`。
8. 对外仍发 Proma 的 `SDKMessage`，渲染层 / JSONL / 历史 UI 不跟 Pi 类型绑死。

OAuth（Codex / xAI）用 Proma 自己的 credential store，**不读 `~/.pi`**；刷新后回写渠道。

---

## 9. 对 OpenTavi 的建议（只记结论，不在本卡实现）

**值得照着做**

1. 工作台与 Runtime 分离：Chat 走 Provider Adapter；Agent 只做「翻译 + 编排」，循环交给 Pi。
2. 状态外置：索引 JSON + 消息 JSONL + 每工作区目录；不要一上来上数据库。
3. 每项目独立 Skills / MCP / 文件根；Skill 用目录挪动表示启用。
4. 项目指令只在授权根内解析，禁止 Pi 向上爬目录。
5. MCP 自管客户端，映射成 Pi customTools。
6. 编排层与 IPC / UI 解耦（EventBus + callbacks），为以后的会话事件总线 / 远程控制预留。
7. Runtime 配置与 Claude Code / Pi CLI 隔离（独立 `sdk-config/`）。

**不要照抄**

- Electron 主进程里膨胀出的 IM 桥、Island、Planning SQLite、语音、自动更新——不是阶段 0/1 范围。
- Chat 与 Agent 两套几乎平行的会话栈可以学「分家」，但 OpenTavi 应尽早共用一种会话事件模型（见任务 #16）。
- Proma 的 MCP 目标版本是它自己的 `^1.29.0`，本仓库以任务 #9 锁定的 2026-07-28 spec 为准。

**与后续任务的接口**

- #4 Pi 精读：本笔记假定「循环/工具/压缩在 Pi」；具体哪些 API 可直接依赖以 `docs/notes/pi.md` 为准。
- #9 / #11 MCP：客户端形态可对标 `pi-mcp-tools.ts`，协议版本另锁。
- #15 仓库骨架：可对标 `apps/electron` + `packages/{core,shared,session-core,ui}`，但 OpenTavi 按 foundation guide 拆 `agent-runtime` / `workspace` / `session`。
- #16 会话事件总线：从 `agent-event-bus.ts` + orchestrator callbacks 抽接口，而不是从 Chat IPC。
- #17 权限门：从 `agent-permission-service` + `canUseTool` 抽状态机。

---

## 10. 源码地图（以后回看）

| 主题 | 路径 |
|---|---|
| 总览 | `README.en.md` Architecture 一节 |
| 路径真源 | `apps/electron/src/main/lib/config-paths.ts` |
| 工作区 / Skills / MCP / 记忆 | `.../agent-workspace-manager.ts` |
| 项目指令 | `.../project-instruction-resolver.ts` |
| 编排 | `.../agent-orchestrator.ts` |
| Pi 适配 | `.../adapters/pi-agent-adapter.ts` |
| MCP → Pi tools | `.../adapters/pi-mcp-tools.ts` |
| Agent 会话 JSONL | `.../agent-session-manager.ts` |
| Chat | `.../chat-service.ts`、`conversation-manager.ts` |
| 包与 pin | 根 `package.json` `overrides` + `apps/electron/package.json` |

阅读顺序建议：`config-paths` → `agent-workspace-manager` → `project-instruction-resolver` → `agent-session-manager` → `agent-orchestrator` → `pi-agent-adapter` → `pi-mcp-tools`。
