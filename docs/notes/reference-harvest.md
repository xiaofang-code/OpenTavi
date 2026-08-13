# 参考项目精华对照（#57）

日期：2026-08-13。执行：grok-dev-3。  
读本：`../opentavi-refs/` 浅克隆（#47）+ 本仓库 `main`（含 #43–#53、#56）。  
约束：结论不得违反 ADR-002 八条「第一期不做」；ADR-003 已决定全部保留。只记录到期条件。

---

## 1. pi（MIT，直接依赖 0.84.1）

对照源：`packages/coding-agent/docs/{extensions,packages,skills,sdk}.md`，`packages/runtime/src/pi-session.ts`。

| 精华点 | 我们的状态 | 处置 |
|---|---|---|
| 三层包：`pi-ai` / `pi-agent-core` / `pi-coding-agent`，循环不自研 | **已吸收** | 立刻：保持。#41 锁 0.84.1 |
| `createAgentSession` 进程内 SDK，禁止 spawn `pi` CLI | **已吸收** | 立刻：保持 |
| Skills = `SKILL.md`，目录即启用 | **部分** | 开卡后做：`createSkillsDirs` + `additionalSkillPaths` 已接；默认工作区根仍可能为空（#53 relink 后要手绑）。dogfood 时加本仓 `skills/kanban-md/` |
| TypeScript Extensions：`export default (pi) => { pi.on / registerTool }` | **未吸收** | **立刻做（#58）**。我们 `DefaultResourceLoader({ noExtensions: true })`，等于关掉官方扩展面 |
| Packages：`pi install npm:` / git，bundle skill+extension+theme | **未吸收** | 开卡后做。第一期用目录 Skills + 手写 extension 就够；商店会变成权限面 |
| `beforeToolCall` / extension `tool_call` 挂权限 | **已吸收** | 立刻：PermissionGate。不要再用 `ctx.ui.confirm` 当产品门 |
| ResourceLoader：cwd + agentDir + settings + additionalSkillPaths | **部分** | 立刻：继续走官方 loader。打开 extension 后跟 Pi 的 `~/.pi/agent/extensions` / `.pi/extensions` |
| 会话树 / 压缩 / Harness facts+lanes | **未吸收** | 开卡后做。第一期 JSONL + EventBus 够用；长会话爆窗再接 Pi compaction |
| `pi-client` / Unix RPC 远程会话 | **未吸收** | ADR 不做当手机遥控。本机 debug 可参考，不要替代 Daemon/Bridge |
| 官方「No MCP / No permission popups / No plan mode」 | **已吸收（反向）** | 立刻：MCP 与门必须自研。不要等上游 |

核心理念对照：Pi「核心小，能力靠扩展长」。我们扩展点写了 Skill / MCP / Adapter / EventBus，但 **进程内第三层（Extension）被 `noExtensions: true` 钉死**，四问里的 Adapter 只剩我们手写的 factory。这是扩展点设计还没被证伪、也还没被用过的缺口。

---

## 2. Proma（AGPL-3.0，同协议，借鉴要 attribution）

对照源：`apps/electron/src/main/lib/*`、`docs/notes/proma.md`。

| 精华点 | 我们的状态 | 处置 |
|---|---|---|
| 「Chat 给答案，Agent 去干活」产品边界 | **已吸收** | 立刻：ChatPath 拒 agent；UI 有开关 |
| 主进程拆成 session / workspace / permission / chat / agent adapter | **已吸收** | 立刻：我们对齐 ADR-002 包，不抄 Electron IPC |
| Memory 服务 + `.memory/` 文件 + 日更任务 | **未吸收** | **开卡后做（#59）**。做成工作区文件 + Skill，不要新循环、不要 Island |
| `~/.proma/{conversations,agent-sessions}/*.jsonl` 分家存储 | **部分** | 立刻：我们 `~/.opentavi/sessions/` 一种 JSONL + `kind`。不必再拆目录 |
| 工作区 `skills/` + `mcp.json` + 项目根 | **已吸收** | 立刻：#19 + #53 relink |
| MCP → Pi `customTools`（`pi-mcp-tools.ts`） | **已吸收** | 立刻：#45 |
| 权限服务注入 `canUseTool` | **已吸收** | 立刻：gate + `beforeToolCall` |
| IM 桥（飞书/钉钉/微信） | **未吸收** | ADR：编排/IM 不是第一期。远程走 Daemon，不走 IM |
| Agent Island / Planning SQLite / 语音 | **未吸收** | ADR 不做清单精神：产品壳膨胀。记录，不要开卡 |
| 自研 `@proma/core` Provider Adapter | **未吸收（有意）** | ADR 不做自研多模型层。继续 `pi-ai` |

Proma 证明「Pi + 壳」成立。我们不要把壳做成第二份 Proma（Electron + Island + IM）。该抄的是 **主进程边界和本地文件布局**，已经抄了。

---

## 3. OpenHands（MIT）

对照源：`docs/architecture.md`、`docs/notes/openhands.md`。

| 精华点 | 我们的状态 | 处置 |
|---|---|---|
| Agent 只出下一步；Runtime 只执行；历史在事件日志 | **已吸收** | 立刻：Pi 循环 + EventBus |
| EventStream：单调 seq、按 offset 续订、delta 非 durable | **已吸收** | 立刻：#16 |
| Action / Observation 细粒度（命令、文件、浏览各一类） | **部分** | 开卡后做。我们压成 `tool.*` + payload。UI 要 diff 再加字段，不要新事件族 |
| Sandbox / Docker 隔离执行 | **未吸收** | **ADR 明确不做**（自研循环/沙箱属于「自研 Runtime」）。到期：Pi 明确不做且无法用 Extension 补、并有原型 |
| 前端不执行 action，只讲 Agent Server API | **已吸收** | 立刻：浏览器只打 `/api` / Daemon 信封 |
| 云 sandbox + 多 backend 切换 | **未吸收** | ADR：执行永远本机。不要云执行 |

---

## 4. happy（MIT）

对照源：`packages/happy-app`、`packages/happy-server/deploy/integration-tests/POSTMORTEM.md`、阶段 0 笔记。

| 精华点 | 我们的状态 | 处置 |
|---|---|---|
| 本机 daemon + 127.0.0.1 控制口 + spawn | **已吸收** | 立刻：`packages/daemon` |
| 结构化 hook（`canUseTool`），禁止 PTY | **已吸收** | 立刻：保持。PTY 在不做清单 |
| AES 信封，中继不可读 | **部分** | 立刻：#42 本机信封 PASS。公网 relay 未建 |
| 设备密钥 / 配对 token | **部分** | 开卡后做：`pairing` 包在；PWA 真机绑定未 dogfood |
| 推送三类：批准 / 失败 / 完成 | **部分** | 开卡后做：`push` 包 + 合同在；未接真实推送通道 |
| 断线重连 + 防 reconnect-storm | **未吸收** | 开卡后做（阶段 3 打磨）。Happy 事故：重连窗口 RPC 风暴 |
| 在 App 内压制推送 | **未吸收** | 开卡后做。避免人在屏幕前被推打扰 |
| 完整 E2E 中继 + 多设备时钟 | **未吸收** | **ADR 明确不做**。到期：第二台真设备 + 不可信网络 |
| 包多家 TUI CLI | **未吸收** | **ADR 明确不做**（PTY）。外部 Agent 走 ACP |

---

## 5. agent-client-protocol（Apache-2.0，锁 v1）

对照源：规范笔记 `docs/notes/acp.md`、`packages/acp-client/src/project.ts`。

| 精华点 | 我们的状态 | 处置 |
|---|---|---|
| Client spawn Agent stdio JSON-RPC，锁 v1 + capability 协商 | **部分** | 立刻：fixture e2e PASS。Web 无 ACP 入口（产品 FAIL，#48） |
| `session/update`：message / tool_call / plan / 命令 / 模式 | **部分** | 开卡后做：我们只投影 `agent_message_chunk`、`tool_call`、`tool_call_update`。plan / available_commands / current_mode **丢了** |
| `session/request_permission` → 本机门 | **已吸收** | 立刻：`pickPermissionOption` |
| Agent 自己连 MCP（cwd + mcp 配置在 `session/new`） | **部分** | 开卡后做：接口有 `mcp` 字段；产品路径没把工作区 `mcp.json` 交出去 |
| v2 draft：prompt 不再拥有 turn、权限与 tool 解耦 | **未吸收** | 跟踪，不锁。官方：生产仍 v1 |
| ACP Agent 出口（Zed 接我们） | **未吸收** | **ADR 明确不做**。到期：自有 Runtime 日常稳定且有编辑器要嵌 |
| HTTP/WS 远程 Agent | **未吸收** | 规范仍 draft。远程走自建 Daemon，不走 ACP 传输 |

---

## 6. 该吸收但没吸收（按价值）

1. **Pi Extensions（进程内第三扩展面）** — 现在 `noExtensions: true`。没有它，四问的 Adapter 只能改我们的包。价值：路径保护、git checkpoint、自定义工具不必进 `packages/runtime`。→ **#58**
2. **Memory = 工作区文件 + Skill，不是新 Runtime** — Proma 有独立 memory 服务；我们 ADR-002 漏了模块。第一期只要 `AGENTS.md` / `.memory/` + 日更 Skill，写入走权限门。→ **#59**
3. **密钥与模型目录走 `pi-ai` credential store / settings，不靠进程环境** — #51 让无 key 变 400，但仍是 env。dogfood 不能要求每人在 shell 里 export。价值：D2/D8。→ 新卡 C7
4. **ACP 其余 `session/update` + 工作区 MCP 交给外部 Agent** — 否则「一等 ACP」只在 fixture 成立。→ 新卡 C8
5. **长会话压缩用 Pi compaction，不自研摘要循环** — JSONL 会涨。等 dogfood 真炸再做。
6. **Happy 重连策略 / 在场抑制推送** — 阶段 3 打磨，排在本机窗 0 之后。

---

## 7. ADR 明确不做（附到期）

| 条目 | 本轮对照有没有人在诱我们做 | 到期重开 |
|---|---|---|
| 自研循环 / 四工具 / 多模型层 | Proma 自研 `@proma/core` adapter；不要学 | Pi 停更或与 AGPL 不兼容 |
| ACP Agent 出口 | 规范有 Agent 面 | Runtime 日常稳 + 有编辑器需求 |
| PTY / TUI wrapper | Happy 旧路径 | 永不。ACP 不够再开 ADR |
| 看板编排 / Leader–Worker / 自动 Review | Proma Island / Planning | Skill+MCP 跟踪不了自己的卡 |
| 完整移动 App / 多设备时钟 / 完整 E2E 中继 | Happy server | 第二真机 + 不可信网 |
| 旧 MCP | 无 | 规范回退 |
| Roots / Sampling / Logging / Tasks 一等 | MCP 扩展目录里有 | MRTR 不够用 |
| 合入 Agent Kanban | 未 clone | 许可证变 Apache 再评 |

---

## 8. 接下来最该做的 3 件事

1. **#58 打开 Pi Extensions**（关掉 `noExtensions: true`，加载项目 `.pi/extensions`）。这是「核心小、靠扩展长」还没兑现的那一层。
2. **#59 Memory 做成工作区文件 + Skill**。抄 Proma 的目录约定，不抄服务进程。写入过 PermissionGate。
3. **C7 本机设置里的 key / 模型目录**（`pi-ai` credential store）。否则 dogfood 五天的 D2 永远是「回到 shell export」。

本卡不开实现。C7/C8 另建。#49 五天钟仍等窗 0（#50–#53 已合，缺 key 落盘与真用一天）。
