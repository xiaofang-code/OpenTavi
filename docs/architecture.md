# OpenTavi 架构与实现路径

- 日期：2026-08-14
- 前置：`docs/adr/001-scope.md`（范围，UI 条款由 ADR-005 修订）、`docs/adr/002-modules.md` + `docs/adr/004-memory.md`（契约）、`docs/adr/005-desktop-client.md`（桌面壳）、`docs/adr/mcp-version.md`
- 本文定位：ADR-001 定**做什么**，ADR-002 定**接口契约**，本文定**怎么落地**——分层全貌、数据流、实现批次、技术选型。
- **契约冲突时以 ADR-002 为准。** 本文不新增契约。ADR-002 的模块清单不完整，Memory 在 ADR-004，桌面壳在 ADR-005。

---

## 1. 分层架构

```
┌─ 控制面（阶段 3，可后挂）───────────────────────────────┐
│  PWA ──► Bridge ──► Daemon        Pairing ──► Daemon     │
│  只讲 BusEvent，不讲 Pi / ACP / MCP                       │
└────────────────────────┬────────────────────────────────┘
                         │ subscribe(fromSeq) / publish（白名单注入）
┌─ 产品层 ───────────────▼────────────────────────────────┐
│  Workbench UI —— Web 壳和/或 Electron 壳（ADR-005）          │
│                 对话 / 工作区 / 文件树 / 设置 / 权限按钮         │
└────────────────────────┬────────────────────────────────┘
┌─ 编排层 ───────────────▼────────────────────────────────┐
│  Session      会话生命周期 + JSONL 持久化 + 恢复           │
│  Workspace    项目根 / skills/ / mcp.json / AGENTS.md     │
│  Memory       每工作区 MEMORY.md + 脱敏写入（ADR-004）     │
└────────────────────────┬────────────────────────────────┘
┌─ 内核（唯一横切）───────▼────────────────────────────────┐
│  EventBus         seq 单调 · 可订阅 · 可注入 · 可按 offset 续订 │
│  PermissionGate   策略 + 待批队列 + 本机/远程确认           │
└────────────────────────┬────────────────────────────────┘
┌─ 执行层（可替换）───────▼────────────────────────────────┐
│  RuntimeAdapter ──► Pi createAgentSession（进程内 SDK）    │
│  AcpClient      ──► 外部 Agent 子进程（stdio JSON-RPC）    │
│  ChatPath       ──► pi-ai.stream                          │
│  McpHost        ──► MCP server（stdio / Streamable HTTP）  │
│  SkillsDirs     ──► Pi ResourceLoader                     │
└──────────────────────────────────────────────────────────┘
```

### 四条不变量

来自 ADR-002「禁止反向」，违反即架构失效。**前三条由 `npm run arch:check` 机器判定**（并入 `verify`），契约抄在 `scripts/arch-model.mjs`；第 4 条是设计约束，判不了，靠评审：

1. **EventBus 不 import 任何传输层。** 远程因此可以后挂而不改内核。
2. **MCP / ACP 不得绕过 PermissionGate 执行危险副作用。**
3. **Pi / ACP Agent 不得 import UI。**
4. **远程 UI 与本机 UI 走同一 EventBus，不另开 IPC 语义。**

第 4 条是「从第一天按可远程设计」的全部含义。它不要求现在写远程代码，只要求现在不写出让远程无法后挂的代码。

---

## 2. 三条执行路径

| 路径 | 入口 | 权限门 | 工具 | Skills / MCP | 会话 kind |
|---|---|---|---|---|---|
| **Chat** | `ChatPath` → `pi-ai.stream` | 不经过 | 无 | 无 | `chat` |
| **Agent** | `RuntimeAdapter` → Pi `createAgentSession` | `beforeToolCall` | Pi 四工具 + MCP customTools | 有 | `agent` |
| **ACP** | `AcpClient` → 外部 Agent 子进程 | `session/request_permission` | 外部 Agent 自带 | cwd + `mcp.json` 传下去 | `acp` |

三条路径**汇合在 EventBus 上**。UI 与远程只认 `BusEvent`，不认路径来源。

这是整个架构最重要的一条推论：

> **换 Runtime 不动 UI，加远程不动 Runtime。**

Chat 与 Agent 分路是 ADR-002 §11 的刻意设计——Chat 无工作区副作用，不该为它付权限门的复杂度。ADR-002 §推翻条件写明：若实践证明两者必须共用权限门，**开新 ADR，不许偷偷把 ChatPath 接进去**。

---

## 3. 权限流

唯一的横切关注点，两个上游、两个下游，一个状态机。

```
Pi beforeToolCall ─────────┐
                           ├──► PermissionGate.request(req)
ACP session/request_permission ┘         │
                                         ├──► publish  permission.requested
                                         │
                                    （Promise 挂起）
                                         │
        本机 UI 按钮 ──┐                  │
                      ├──► gate.resolve(id, decision)
        远程 PWA ─────┘                  │
                                         ├──► publish  permission.granted / denied
                                         │
                                    （Promise resolve）
                                         │
                        超时 ──────────► publish  permission.timed_out
```

第一期策略只有三档：`Always` / `Never` / `ConfirmRisky`（ADR-002 §9）。

**红线**：MCP 的 elicitation（MRTR）**不是**权限门，不要揉进这个状态机。两者语义不同——MRTR 是 MCP server 向用户要输入参数，权限门是我们决定要不要让这个工具跑。混在一起会同时毁掉两个模型。

---

## 4. 远程为什么能后挂

关键全在 EventBus 的三个能力：**可订阅、可注入、可按 offset 续订**。

```
本机                                              远程
─────────────────────────────────────────────────────────
Daemon: bus.subscribe(sessionId, fromSeq)
   │
   └──► Bridge 加密封装 ──► TLS + 应用层会话密钥 ──► PWA
                                                     │
   ┌◄── Bridge 解密 ◄── 注入白名单（仅两类）◄─────────┘
   │        message.user
   │        permission.resolved
   └──► bus.publish(...)
```

三个设计后果：

- **relay 读不到 payload** —— A11 的验收项，不是「以后再加密」。
- **注入只有两类事件** —— 防止远程退化成任意 RPC。远程能说话、能批准，不能直接驱动 Runtime。
- **断线重连靠 `fromSeq`** —— PWA 记住最后消费的 seq，重连从那里续订。

所以 EventBus 第一期就要求 seq 单调 + offset 续订，不是过度设计，是远程的地基。调研里 Happy 的公共 relay 超时逼出自托管、官方 Claude RC 约 10 分钟断网即超时退出，都是这一层没做好的代价。

流式 `message.delta` **不进 durable 日志**（ADR-002 §8）——否则 JSONL 会被 token 级增量撑爆，重连重放也会变成灾难。

---

## 5. 实现路径（五批）

### 批次 0 — 止血（#29 #30 #31）

`main` 当前三条 CI 命令全红，且 `.github/workflows/ci.yml` 从未执行过一次（无 git remote）。

**#31 比 #29 重要。** 修好 main 不解决根本问题：十一个 worktree 各自绿着合并、无合流复验，这个模式已经证明会漏。先装刹车，再修车。

### 批次 1 — 补真实底座（#41 #32 #33）

**#41（真实接入 Pi）是整条关键路径的瓶颈。** ADR-001 的核心决策是「Runtime 收窄到 Pi」，但 Pi 从未安装——`packages/runtime` 靠一个 6 行手写 `.d.ts` 假装模块存在，`loadCreateAgentSession()` 在 import 失败时静默 `return null`，测试注入 fake factory 所以全绿。

适配器本身写得对（依赖注入、事件投影、`beforeToolCall` 接权限门），但 `PI_TO_BUS` 那张事件名映射表从未对着真实 Pi 验证过。**名字对不上则 `projectPiEvent` 全部返回 `null`，总线上一个事件都没有，而现有测试结构上不可能发现。**

#32 ACP Client 与 #33 ChatPath 是 ADR-002 第一期要求、但阶段 2 从未建卡的两个模块。

### 批次 2 — 还债（#34 #37 #35 #36）

#34 收敛 `docs/design/*.mjs` 与 `packages/*` 的双实现；#37 把 bridge / pairing / push 从文档原型提升为正式 package 并纳入 CI（这 5 个 `.test.mjs` 从未跑过）。#34 必须先于 #37。

### 批次 3 — 验收（#38 #39）

两份验收标准从未被整体实测过。要求走完整用户路径，不是跑单测。

### 批次 4 — 定义完成（#40）

ADR-003：v0.1 完成定义 + dogfooding（用 OpenTavi 开发 OpenTavi）。

### 依赖图

```
#29 A1 typecheck ──┬──► #41 A13 Pi ──┐
                   ├──► #32 A4 ACP ──┼──► #38 A10 阶段2验收 ──┐
                   └──► #33 A5 Chat ─┘                        ├──► #40 A12 ADR-003
#31 A3 CI 关卡（越早越好，不阻塞但影响一切）                     │
#34 A6 双实现收敛 ──► #37 A7 remote package ──► #39 A11 阶段3验收┘
#30 A2 lint    #35 A8 spike    #36 A9 卫生   （可并行插空）
```

**可并行**：#30 #35 #36 与任何卡无冲突。#32 / #33 / #41 触碰不同 package，适合三个 worktree 同时开。
**必须串行**：#34 → #37；#41 → #38。

---

## 6. 技术选型

版本均已对 npm registry 核实（2026-08-13）。

### 工具链

| 项 | 选择 | 现状 | 说明 |
|---|---|---|---|
| 运行时 | Node ≥ 22.19（开发机 v24.19.0） | 已定 | `engines` 已声明 |
| 语言 | TypeScript ^5.8 | 已定 | `module: NodeNext`、`strict`、`verbatimModuleSyntax` |
| 构建 | `tsc -b` project references | 已定 | 11 个 reference；mcp-host 断链会导致下游全部不产出 dist |
| 包管理 | npm workspaces | 已定 | `apps/*` + `packages/*` |
| 测试 | `tsx --test`（node:test） | 已定 | 无第三方 runner，够用 |
| Lint/Format | Biome ^2.2 | 已定 | 当前 37 errors 待清 |
| 前端 | Vite ^7.1 | 已定 | web 与 pwa 各一个壳。web 的 Vite 必须经 `apps/web/scripts/vite.mjs`（`node --import tsx`）启动，见下 |

**Workspace 包解析（#68）**：`@opentavi/*` 的 `exports` 指向 `src/index.ts`，源码内部按 NodeNext 写 `./foo.js`。tsc 和 tsx 会把 `.js` 映回 `.ts`。Vite 默认用原生 Node 加载 `vite.config.ts`，找不到 `bus.js` 就会崩。策略：**不改 exports、不改后缀、不引入 dist 构建顺序**；web 的 Vite 入口用 `node --import tsx`。daemon 等纯 Node 进程同样走 tsx。dev 改 src 立即生效。否决：条件导出走 dist（先 tsc 才能 dev）；Vite alias（对 config 加载无效）；改 `moduleResolution: bundler`（破坏 daemon 的 Node 运行）。

**启动冒烟（#69）**：`npm run verify` 末尾跑 `smoke:web`。`createWebHost` 听 port 0，GET `/api/workspaces` 与 `/api/models` 必须 200；再用 #68 同一条 tsx 加载器解析 `@opentavi/event-bus`（E1 的崩溃点）。不拉起完整 Vite 进程——6s+ 且 file watcher 易挂，会随机封死所有 agent。判定逻辑在 `scripts/smoke-web.mjs`，纯函数单测在 `scripts/smoke-web.test.mjs`。

**独立进程（#70）**：`npm start` → `apps/web/bin/opentavi.mjs` → `createWebHost` 听 8787 并 serve `apps/web/ui`（Vite 产物；`dist/` 仍是 tsc 输出）。端口占用则退出（不偷偷换）。Vite `configureServer` 仍是 dev 路径；Electron（#72）复用这个 host。

**Electron 壳（#72 / ADR-005）**：`apps/desktop` 主进程 spawn 系统 `node` 跑同一个 host（port 0），`BrowserWindow` 只加载 `http://127.0.0.1`。`contextIsolation` + 无 Node + sandbox。菜单「绑定项目目录」走 host 的 relink HTTP。关窗即退，不进托盘。打包清单（extraResources/host、asarUnpack）见 #73 / `docs/notes/packaging.md`。

**已知工具链缺陷**：`tsconfig.base.json` 的 `exclude: ["**/*.test.ts"]` 让测试文件**从不参与 typecheck**。测试里的类型错误无人发现。建议在 #29 一并处理。

### 运行时依赖

| 用途 | 包 | 核实版本 | 协议 | 备注 |
|---|---|---|---|---|
| Agent 循环 / CLI 能力 | `@earendil-works/pi-coding-agent` | 0.84.1 | MIT | **当前未安装**（#41） |
| Agent 核心 | `@earendil-works/pi-agent-core` | 0.84.1 | MIT | |
| 多模型 | `@earendil-works/pi-ai` | 0.84.1 | MIT | Chat 路径直接用 |
| MCP 客户端 | `@modelcontextprotocol/client` | 2.0.0 | — | 已声明未安装（#29） |
| MCP server（spike） | `@modelcontextprotocol/server` + `/node` | 2.0.0 | — | spike 用 |
| ACP | `@agentclientprotocol/sdk` | 1.3.0 | Apache-2.0 | 官方 SDK，锁 protocol v1 |

**不用**：`@modelcontextprotocol/sdk`（1.30.0，旧线）、`@zed-industries/agent-client-protocol`（0.4.5，旧 scope）。

### 协议版本锁定

| 协议 | 锁定 | 理由 |
|---|---|---|
| MCP | **2026-07-28** | 无会话核心、MRTR、强制 `Mcp-Method` 头。不做旧 HTTP+SSE / `Mcp-Session-Id` / DCR / Tasks 扩展 |
| ACP | **v1**（stable） | v2 于 2026-07-20 进 draft，无 GA 时间表。锁 v1 + capability 协商 |

MCP 的实测细节见 `spikes/minimal-mcp-server/NOTES.md`——那份笔记是真跑出来的（MRTR 报文形状、`ttlMs` 挂在 list 结果根上而非每个 tool 上、stdio 下 `console.log` 会毁掉 JSON-RPC 通道），McpHost 实现时逐条对照。

### 许可

项目采用 **AGPL-3.0**。两个后果：

- 可自由阅读并借鉴 Proma（同为 AGPL-3.0），需保留 attribution。
- **§13 网络条款**：远程用户通过网络与程序交互即触发源码提供义务。阶段 3 的 Bridge/Relay 正是该形态——一旦对外提供托管，必须向远程用户提供对应源码。自用不受影响。
- **不可合入** Agent Kanban（FSL-1.1-ALv2，与 AGPL 不兼容）。

---

## 7. 已知风险

| 风险 | 影响 | 应对 |
|---|---|---|
| **Pi 事件名映射未经验证** | 总线可能一个事件都收不到，测试结构上无法发现 | #41 对真实 SDK 逐个核对；补不依赖 fake factory 的集成测试 |
| **测试可以绕过真实依赖** | 「形状 done、功能没 done」会重演 | 每个外部集成点必须有一个不用 fake 的端到端测试 |
| 跟 Pi 小版本 | 破发需跟进 | 面比包三家 TUI 小；ADR-001 已接受此代价 |
| ACP v2 GA 时间未知 | v1 可能被弃 | 锁 v1 + capability 协商；v2 冻结后再评估 |
| MCP 刚破发升级 | SDK 成熟度参差（Rust 仍 beta） | 用 TS Tier-1 SDK；spike 已验证可用 |
| 无 git remote | CI 永不执行 | #31 |
| 单人/小团队做三层 | 调研判定性价比低 | ADR-001 选 C 已收窄：Runtime 用 Pi、多 Agent 用 ACP、只自研工作台 + 控制面 |

---

## 8. 推翻条件

本文随 ADR-001 / ADR-002 失效而失效。此外，出现以下情况应修订本文而非绕过：

- 批次 1 发现 Pi 的事件模型无法投影到 ADR-002 §8 的 `EventType`（说明契约或选型有一方错了）。
- 远程被证明必须做云端执行（Daemon/Bridge 模型失效）。
- Chat 与 Agent 被证明必须共用权限门（按 ADR-002 开新 ADR）。
