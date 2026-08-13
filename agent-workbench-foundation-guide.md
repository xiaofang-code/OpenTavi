# Agent 工作台 + 底座 建设参考手册

> 目标：先做**强大、可扩展**的工作台与 Runtime 底座；支持类似 Happy / Claude Remote Control 的远程接管；编排 / 看板 / 工作流后置。  
> 更新：2026-08-13

---

## 0. 定位与原则

### 你现在要做的

| 优先 | 内容 |
|------|------|
| ✅ 工作台 | 对话、工作区、文件、Skills、MCP、记忆、多模型入口 |
| ✅ 底座 Runtime | Agent 循环、工具、权限、会话、沙箱、可插拔扩展 |
| ✅ 远程控制（设计预留 → 分阶段实现） | 本机执行 + 手机/Web 接管会话、权限批准、推送 |
| ⏳ 延后 | 看板编排、Leader–Worker、自动 Review 流水线 |

### 扩展原则（从第一天遵守）

1. **新能力优先做成 Skill 或 MCP**，而不是改核心代码  
2. **状态外置**：会话 / 工作区 / 记忆落本地文件，不依赖单次对话  
3. **推理与执行分离**：Agent 决定下一步，Runtime 真正动手  
4. **Provider / 执行端可替换**：统一 Adapter，不绑死一家模型或 CLI  
5. **远程只做控制面**：执行永远在本地；远程只传加密会话与控制信号  

---

## 1. 核心参考项目

### 1.1 工作台层

#### Proma（首选）

| 项 | 内容 |
|----|------|
| GitHub | https://github.com/proma-ai/Proma |
| 官网 | https://proma.cool |
| 协议 | AGPL-3.0 |
| 定位 | 本地优先 AI 桌面工作台（Chat + Agent + 工作区 + Skills + MCP） |

**重点参考**

| 模块 | 学什么 |
|------|--------|
| 工作区 | 每项目独立 Skills / MCP / 文件根 / 配置 |
| Chat vs Agent | 两种模式的职责边界 |
| 本地存储 | `~/.proma/`、JSON / JSONL，无重型数据库 |
| 扩展面 | Skills、MCP、AGENTS.md |
| 架构 | Electron 主进程服务拆分（session / workspace / memory / browser） |
| Runtime 接入 | 多模型渠道如何接到统一 Agent Runtime |
| 弱远程 | 飞书 / 钉钉 / 微信桥接（远程**触发**任务，非实时接管会话） |

**建议阅读顺序**

1. `README.md` / `README.en.md`  
2. `tutorial/`  
3. `apps/electron/src/main/lib/`（orchestrator、workspace、session、memory）  
4. Skills / MCP 加载与配置相关代码  

---

#### Eigent（多 Agent 桌面备选）

| 项 | 内容 |
|----|------|
| GitHub | https://github.com/eigent-ai/eigent |
| 文档 | https://docs.eigent.ai |
| 底层框架 | https://github.com/camel-ai/camel |
| 协议 | Apache-2.0 |
| 定位 | 本地多 Agent Workforce 桌面端，内置大量 MCP |

**重点参考**：Electron + 本地后端、MCP 集成方式、多 Agent 产品形态（后期可挂）。

---

### 1.2 底座 Runtime 层

#### Pi（强烈推荐）

| 项 | 内容 |
|----|------|
| GitHub | https://github.com/earendil-works/pi |
| 文档 | https://pi.dev |
| 包 | `@earendil-works/pi-ai` / `pi-agent-core` / `pi-coding-agent` |
| 协议 | MIT |
| 定位 | 精简核心 + 扩展优先的 Agent Harness |

**重点参考**

| 包 | 学什么 |
|----|--------|
| `pi-ai` | 多模型统一 API |
| `pi-agent-core` | Agent 循环、工具调用、状态管理 |
| `pi-coding-agent` | CLI、会话、Skills / Extensions 加载 |
| 扩展模型 | Skills、TypeScript Extensions、Packages；核心保持精简 |

**原则对齐**：核心小，能力靠扩展长 —— 与「可扩展底座」一致。

---

#### OpenCode

| 项 | 内容 |
|----|------|
| GitHub | https://github.com/anomalyco/opencode |
| 文档 | https://opencode.ai |
| 协议 | MIT |
| 定位 | 开源 Coding Agent（多 Provider、Skills、MCP） |

**重点参考**：多 Provider、不绑死模型；Skills / MCP 工程结构；会话与工具权限；`packages/` 与 `specs/`。

---

#### OpenHands（平台分层）

| 项 | 内容 |
|----|------|
| GitHub | https://github.com/OpenHands/OpenHands |
| 文档 | https://docs.openhands.dev |
| 协议 | MIT |
| 定位 | Agent 开发平台（Agent / Runtime / State 分离） |

**重点参考**

| 概念 | 学什么 |
|------|--------|
| Agent | 只负责产出下一步 Action |
| Runtime | 真正执行（命令 / 文件 / 浏览器） |
| State / EventStream | 历史与状态外置 |
| Sandbox | 执行隔离 |

适合把「推理」和「动手」彻底拆开，后续加沙箱、观察器、策略门、远程事件流更干净。

---

#### Codex CLI（沙箱与权限）

| 项 | 内容 |
|----|------|
| GitHub | https://github.com/openai/codex |
| 协议 | Apache-2.0 |
| 定位 | 开源 Coding Agent CLI，强调 OS 级沙箱 |

**重点参考**：沙箱模型、权限升级、工具执行边界。

---

### 1.3 远程控制层（Happy / Claude Remote Control 对标）

目标形态：

> **Agent 继续在本机跑（文件、MCP、工具都在本地），手机 / 网页只当遥控器：看进度、发指令、批准权限、收推送。**

#### Happy（开源远程控制，首选实现对标）

| 项 | 内容 |
|----|------|
| 官网 | https://happy.engineering/ |
| GitHub | https://github.com/slopus/happy |
| 安装 | `npm install -g happy` |
| 用法 | 本机用 `happy` / `happy codex` 代替 `claude` / `codex`，扫码用手机接管 |
| 定位 | 开源远程控制层：包现有 CLI，E2E 加密，手机/Web 控制本机会话 |

**重点学**

- CLI wrapper：不重写 Agent，包一层现有 CLI  
- Daemon：本机常驻，支持远程 spawn 会话  
- E2E 加密：密钥在设备，中继只传密文  
- 推送 + 权限批准流  
- 多 Agent（Claude / Codex / ACP 兼容）  

相关：

| 项目 | 链接 | 说明 |
|------|------|------|
| Happier | https://github.com/happier-dev/happier | 多客户端、多 Agent、可自托管 |
| Happy Agent CLI | 见 Happy monorepo `packages/happy-agent` | 只控制、不本地跑 Agent |

#### Claude Code Remote Control（官方产品行为规格）

| 项 | 内容 |
|----|------|
| 文档 | https://code.claude.com/docs/en/remote-control.md |
| 命令 | `claude remote-control` 或会话内 `/remote-control` |
| 客户端 | Claude iOS/Android App、claude.ai/code |
| 定位 | 本机 Claude Code 会话 + 官方 App/网页窗口；代码执行不离开本机 |

**重点学**

- 「本机跑 Agent + 云端只做会话同步窗口」的产品模型  
- QR / URL 配对  
- 断线重连、多端同时在线  
- 推送时机（完成 / 需要决策）  

**注意**：官方只服务 Claude Code。自建工作台应学 **Happy 的开源架构**，Claude RC 当体验与安全边界参考。

#### 远程能力清单

| 能力 | 说明 | 优先级 |
|------|------|--------|
| 会话镜像 | 终端对话在手机同步，可双向发消息 | P0 |
| 权限远程批准 | 写文件/跑命令时手机确认 | P0 |
| 推送通知 | 卡住、报错、完成时通知 | P0 |
| 远程起会话 | 电脑在线时从手机新建项目会话 | P1 |
| 设备切换 | 电脑/手机随时接管同一会话 | P1 |
| 多机会话 | 多台机器 / 多项目列表 | P2 |

**原则**：执行永远在本地；远程只传加密后的会话与控制信号。

---

### 1.4 扩展协议（一等公民）

| 协议 | 地址 | 作用 |
|------|------|------|
| MCP 规范 | https://modelcontextprotocol.io | 连接外部系统的标准 |
| MCP 源码/示例 | https://github.com/modelcontextprotocol | 规范与示例 Server |
| Agent Skills | Anthropic Skills 文档 + 社区 `SKILL.md` 实践 | 行为 / 流程说明书 |
| ACP（可选） | Claude Code / Zed 等生态文档 | Agent 客户端互操作 |

**约定**

- **MCP** = 能碰到什么系统  
- **Skill** = 按什么流程碰  
- 新功能默认走扩展，不走改核心  

---

### 1.5 编排层（先收藏，不急实现）

| 项目 | GitHub | 以后用时看什么 |
|------|--------|----------------|
| Agent Kanban | https://github.com/saltbo/agent-kanban | Leader/Worker、认领、daemon、PR 闭环、身份系统 |
| agent-tasks | https://github.com/keshrath/agent-tasks | 阶段门、依赖、审批、MCP 优先 |
| Agent Orchestrator 类 | 搜索 `agent-orchestrator` + worktree | 插件槽位、一任务一 worktree |

---

## 2. 推荐架构

### 2.1 整体（含远程）

```
┌──────────────────────────────────────────────┐
│  远程客户端（手机 App / Web / 另一台电脑）        │
│  会话列表 · 实时消息 · 权限按钮 · 推送            │
└──────────────────┬───────────────────────────┘
                   │ 仅密文会话 + 控制指令
                   ▼
┌──────────────────────────────────────────────┐
│  Relay（可选：自建或第三方）                      │
│  只转发密文，不能解密                            │
└──────────────────┬───────────────────────────┘
                   │
┌──────────────────────────────────────────────┐
│  本机 Bridge / Daemon                          │
│  配对 · 会话注册 · 加密收发 · 权限上抛 · 远程 spawn │
└──────────────────┬───────────────────────────┘
                   │
┌──────────────────────────────────────────────┐
│  工作台 UI                                     │
│  对话 / 工作区 / 文件树 / 设置（对标 Proma）       │
├──────────────────────────────────────────────┤
│  会话 & 记忆 & 工作区管理                        │
├──────────────────────────────────────────────┤
│  Agent Runtime（循环 / 工具 / Hooks / 权限）     │
│  （对标 Pi + OpenHands 分层）                   │
├──────────────────────────────────────────────┤
│  扩展层：Skills · MCP · Provider Adapter        │
├──────────────────────────────────────────────┤
│  执行环境：Shell / 文件 / 沙箱 / 浏览器           │
└──────────────────────────────────────────────┘

以后再挂：规划 Skill · 看板 App · Review 门 · IM 桥接
```

### 2.2 远程最小模块

| 模块 | 职责 |
|------|------|
| Daemon | 本机常驻；管理可被远程控制的会话 |
| 会话事件总线 | 消息、工具状态、权限请求可订阅、可注入 |
| 配对 | QR / 一次性 token，设备绑定 |
| Bridge | 加密收发；对接 Relay 或直连 |
| 控制面客户端 | 第一期用 Web/PWA 即可验证手机遥控 |
| 权限门 | 危险操作必须本机或远程确认 |

加密：第一期可用 TLS + 应用层会话密钥；对标 Happy 再上完整 E2E。

---

## 3. 分阶段开工计划

### 阶段 0：环境与精读（3–5 天）

```bash
# 工作台
git clone https://github.com/proma-ai/Proma.git

# Runtime
git clone https://github.com/earendil-works/pi.git

# 平台分层
git clone https://github.com/OpenHands/OpenHands.git

# 远程控制（开源对标）
git clone https://github.com/slopus/happy.git

# 协议：打开 modelcontextprotocol.io，跑通一个最小 MCP server
```

**产出**：一页架构笔记 —— 工作台模块、Runtime 生命周期、扩展点、远程事件接口。

---

### 阶段 1：定模块边界（约 1 周）

| 模块 | 职责 | 第一期范围 |
|------|------|------------|
| 工作台 UI | 对话、工作区、文件、设置 | Web 或 Electron 最小壳 |
| 会话服务 | 创建/恢复会话、消息持久化 | JSONL 即可 |
| 工作区服务 | 项目根、配置、Skills/MCP 绑定 | 单工作区先跑通 |
| Agent Runtime | 推理循环、工具调用、流式 | 基础四工具 |
| Skills 加载器 | 发现与注入 `SKILL.md` | 本地目录约定 |
| MCP 客户端 | 连接标准 Server | 至少 1 个示例 |
| Provider Adapter | 统一 chat/stream | 先接 1–2 家模型 |
| 会话事件总线 | 为远程预留：消息/工具/权限可订阅 | 接口先定义，实现可简 |

**第一期明确不做**：看板、多 Worker、自动 Review、完整移动 App、完整 E2E 中继。

---

### 阶段 2：最小可运行底座（2–3 周）

1. **Provider 层**（对标 Pi `pi-ai`）  
2. **Agent 循环**（对标 `pi-agent-core` / OpenHands）  
3. **基础工具**：`read` / `write` / `edit` / `bash`  
4. **Skills** + **MCP**  
5. **工作台壳** + **本地持久化**  
6. **权限钩子 + 会话事件总线**（远程前置条件）

**验收标准**

- [ ] 多模型对话可用  
- [ ] Agent 能读改文件、执行命令  
- [ ] 能加载 Skill、调用 MCP  
- [ ] 会话可恢复，工作区可切换  
- [ ] 权限请求可被拦截并等待确认（本机 UI 即可）  
- [ ] 会话消息/工具状态可被外部订阅（为远程铺路）  

---

### 阶段 3：远程控制（再 2–3 周）

1. 本机 Daemon + 会话注册  
2. 配对（QR / token）  
3. Bridge：同步消息、权限请求、工具状态  
4. Web/PWA 控制面：列表、聊天、批准按钮  
5. 推送（可先 Web Push 或简易轮询）  
6. （可选）远程 spawn 新会话  

**验收标准**

- [ ] 手机/另一浏览器可看到本机会话并双向发消息  
- [ ] 权限请求可在远程批准/拒绝  
- [ ] 本机断线重连后会话可恢复订阅  
- [ ] 明文代码与密钥不经过不可信中继（或明确仅 TLS 过渡方案）  

---

### 阶段 4：持续可扩展（长期）

每加功能先问：

1. 能否做成 **Skill**？  
2. 能否做成 **MCP**？  
3. 能否做成 **Adapter**？  
4. 是否只需挂在 **会话事件 / Daemon** 上？  

**以后加编排时**

- 规划 → Skill 或独立规划 Agent  
- 看板 → 工作台上的 App（参考 Agent Kanban）  
- Worker → Adapter 调 Claude Code / Codex / 自有 Runtime  
- Review → 人审门 + 可选 Review Agent  
- IM → Proma 式飞书/钉钉桥接（远程触发，补强而非替代 Remote Control）  

---

## 4. 第一周阅读清单

| 优先级 | 仓库 / 文档 | 动作 |
|--------|-------------|------|
| P0 | [Proma](https://github.com/proma-ai/Proma) | 跑起来；读工作区 / Skills / MCP / 主进程服务 |
| P0 | [Pi](https://github.com/earendil-works/pi) | 读三层包 + 扩展机制 |
| P0 | [MCP](https://modelcontextprotocol.io) | 写/跑一个最小 Server |
| P0 | [Happy](https://github.com/slopus/happy) | 跑通一次手机接管；读 Daemon / CLI wrapper / 加密思路 |
| P1 | [Claude Remote Control 文档](https://code.claude.com/docs/en/remote-control.md) | 产品行为与安全边界 |
| P1 | [OpenHands](https://github.com/OpenHands/OpenHands) | Agent / Runtime / State |
| P1 | [OpenCode](https://github.com/anomalyco/opencode) | 多 Provider + Skills |
| P2 | [Eigent](https://github.com/eigent-ai/eigent) / [Happier](https://github.com/happier-dev/happier) | 桌面形态 / 可自托管客户端 |
| 以后 | [Agent Kanban](https://github.com/saltbo/agent-kanban) | 编排与任务真相源 |

---

## 5. 建议的仓库目录骨架

```
your-agent-workbench/
├── apps/
│   ├── desktop/              # 或 web/ 先做验证
│   └── remote-web/           # PWA 控制面（阶段 3）
├── packages/
│   ├── core/                 # 类型、事件、错误
│   ├── provider/             # 多模型 Adapter
│   ├── agent-runtime/        # 循环、工具、Hooks、权限
│   ├── skills/               # Skill 发现与加载
│   ├── mcp-client/           # MCP 客户端
│   ├── workspace/            # 工作区与本地配置
│   ├── session/              # 会话持久化（JSONL）+ 事件总线
│   ├── memory/               # 简单文件记忆
│   ├── daemon/               # 本机常驻、会话注册
│   └── remote-bridge/        # 配对、加密收发、权限上抛
├── skills/                   # 内置 / 示例 Skills
├── docs/
│   ├── architecture.md
│   ├── extension-guide.md
│   ├── remote-control.md
│   └── roadmap.md
└── README.md
```

---

## 6. 一句话策略

1. **工作台** → 主参考 **Proma**  
2. **Runtime** → 主参考 **Pi**，分层参考 **OpenHands**  
3. **扩展** → 从第一天按 **Skills + MCP + Adapter** 设计  
4. **远程** → 体验对标 **Claude Remote Control**，实现对标 **Happy**；先做会话事件 + 权限钩子，再挂 Daemon/Bridge  
5. **编排 / 看板** → 整包延后，等底座与远程稳定后再挂  

---

## 7. 相关链接速查

| 用途 | 链接 |
|------|------|
| Proma | https://github.com/proma-ai/Proma |
| Pi | https://github.com/earendil-works/pi |
| OpenCode | https://github.com/anomalyco/opencode |
| OpenHands | https://github.com/OpenHands/OpenHands |
| Codex CLI | https://github.com/openai/codex |
| Eigent | https://github.com/eigent-ai/eigent |
| CAMEL | https://github.com/camel-ai/camel |
| Happy | https://github.com/slopus/happy |
| Happy 官网 | https://happy.engineering/ |
| Happier | https://github.com/happier-dev/happier |
| Claude Remote Control | https://code.claude.com/docs/en/remote-control.md |
| MCP 规范 | https://modelcontextprotocol.io |
| MCP 仓库 | https://github.com/modelcontextprotocol |
| Agent Kanban（后置） | https://github.com/saltbo/agent-kanban |
| agent-tasks（后置） | https://github.com/keshrath/agent-tasks |

---

*本文档仅作建设参考；具体 API 与目录以各仓库当前主分支为准。*
