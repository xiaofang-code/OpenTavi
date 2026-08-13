# 阶段 0 架构笔记（#12 → #13 输入）

对照源码：Pi 0.84 / Proma 0.17（Pi 0.82）/ OpenHands V1 SDK / Happy / ACP v1 / MCP 2026-07-28。建设手册仍对；下面只写**模块边界、循环、扩展点、远程事件、依赖切分、手册订正**。

---

## 1. 工作台模块（对照 Proma，收窄后）

Proma 是「Pi runtime + Electron 壳」。我们按同一刀法切，但**不复制** IM 桥、Island、Planning SQLite、语音、商业渠道。

| 模块 | 做什么 | 不做什么 |
|---|---|---|
| **Workbench UI** | 对话、工作区切换、文件、设置、权限按钮 | 不跑 Agent 循环 |
| **Workspace** | 每项目：根目录、Skills 目录、MCP 配置、`AGENTS.md`、记忆文件 | 不执行工具；项目根丢失只报告状态 |
| **Session** | 会话索引 + JSONL；可恢复 | 不选下一步 Action |
| **Chat path** | Provider 直连问答 / 附件 / 轻量工具 | 不进工作区权限 / Skills / MCP |
| **Agent Runtime** | 见 §2；进程内嵌 Pi | 不自研循环、不自研 read/write/edit/bash |
| **ACP Client** | spawn 外部编码 Agent（Claude/Codex/OpenCode/Gemini…） | 不解析 PTY；第一期不做 ACP Agent |
| **MCP Client** | 2026-07-28：stdio + Streamable HTTP；映射成 Pi customTools | 不实现旧 HTTP+SSE / session id |
| **Provider** | 用 `pi-ai`；渠道与 Key 加密存放 | 不自研多模型抽象 |
| **Permission Gate** | 策略 + 待批队列 + 本机/远程确认 | 不在服务端代批 |
| **Session Event Bus** | 消息 / 工具 / 权限可订阅、可注入 | 不加密、不推送 |
| **Daemon + Bridge**（阶段 3） | 本机常驻、配对、密文收发、远程 spawn | 不执行代码；中继不可解密 |

Chat vs Agent：**Chat 给答案，Agent 去干活**（Proma 产品边界，保留）。

本地状态学 Proma：`~/.opentavi/` 下 JSON / JSONL，无应用库。Chat 与 Agent 分家存储，事件模型合一。

---

## 2. Runtime 生命周期（一次 Agent 循环）

推理与执行拆开（OpenHands）：Agent 只出下一步；Runtime 只执行；历史在事件日志。循环本身用 Pi，不重写。

```
用户消息入 Session + EventBus
  → [可插] 指令解析（仅授权项目根内 AGENTS.md）
  → transformContext / convertToLlm
  → pi-ai.stream                         ← Provider
  → assistant message_*
  → beforeToolCall / extension tool_call ← Permission Gate（可挂起等本机或远程）
  → tool execute（Pi 内置文件/bash 或 MCP customTool）
  → afterToolCall + tool_execution_* + observation
  → turn_end / 压缩 / 下一 turn / agent_end
```

可插拔点（不要新开循环）：`transformContext`、`beforeToolCall`、`afterToolCall`、customTools、ResourceLoader（Skills / 指令覆盖）、EventBus 订阅者。批准方式学 OpenHands：留下 pending Action，下次 `run` 视为确认；拒绝当 observation 回灌。

外部 ACP Agent 的循环在子进程里；我们只消费 `session/update` 与 `session/request_permission`，同样送进 EventBus。

---

## 3. 扩展点：新能力往哪挂

| 面 | 负责 | 新能力默认挂这里 |
|---|---|---|
| **Skills** | 告诉模型按什么流程做（`SKILL.md`，目录在 `skills/` = 启用） | 流程、领域手册 |
| **MCP** | 能碰到什么外部系统（2026-07-28 client） | 第三方工具 / 数据源 |
| **Provider / pi-ai** | 跟哪家模型说话 | 新渠道、兼容端点 |
| **ACP** | 工作台怎么驱动**外部**编码 Agent | 接入 Claude/Codex/OpenCode… |
| **Pi Extension / Package** | 改 Runtime 行为（工具、钩子、命令） | 必须进进程的自定义工具 |
| **Event Bus + Daemon** | 人在另一台设备上看 / 批 / 收推送 | 远程 UX，不改循环 |

先问 Skill → MCP → Adapter → Event/Daemon。改核心是最后手段。

---

## 4. 远程事件接口（阶段 3 最低集）

总线必须能**订阅**和**注入**。最小事件（映射 Pi + 自研权限 + ACP 投影）：

| 事件 | 方向 | 用途 |
|---|---|---|
| `session.started` / `session.ended` | 出 | 列表、推送「跑完了」 |
| `message.delta` / `message.completed` | 出 | 会话镜像 |
| `tool.started` / `tool.updated` / `tool.completed` | 出 | 进度 |
| `permission.requested` | 出 | 阻塞 `beforeToolCall`；推送「要决策」 |
| `permission.resolved` | 入 | 本机或远程 批准/拒绝/改模式 |
| `user.message` | 入 | 手机回话 |
| `session.cancel` | 入 | 停 |
| `error` / `agent.idle` | 出 | 推送、重连后对齐 |

合同：单调 `eventId`、按 id 续订（OpenHands EventStream）；payload 在离开本机前加密（Happy）。**手机不讲 ACP，不讲 Pi RPC。**

ACP 不覆盖：E2E 中继、QR 配对、推送、多设备接管。Happy 已证明：structured API + `canUseTool` 挂起，不要 PTY。阶段 3 先做「单机在线 + 单遥控器」。

---

## 5. 依赖谁、必须自研（#13 直接依据）

**直接依赖，禁止重做**

- Pi：`pi-ai`、`pi-agent-core` 循环、`createAgentSession`、内置四工具、Skills 加载
- ACP v1 Client + 官方 SDK：外部 Agent
- MCP TS SDK v2（规范锁 2026-07-28，见 `docs/adr/mcp-version.md`）
- 本地布局 / 工作区目录模型：学 Proma，自写小模块即可

**必须自研**

- 工作台壳与工作区产品
- 权限状态机（Pi「No permission popups」）
- MCP 宿主（Pi「No MCP」；Proma 也是自管再映射 customTools）
- Session Event Bus、Daemon、配对、密文 Bridge、推送
- Chat 产品面

**不要当成品**

- `pi-client` 远程会话：本机可信 RPC，不是手机遥控
- Happy PTY wrapper：官方已标 likely deprecated
- Agent Kanban（FSL）：只能外参，不能合入（AGPL）

---

## 6. 建设手册订正

1. **ACP 从「可选」升为一等**（仅 Client，锁 v1）。手册 1.4 节过时，见 `docs/notes/acp.md`。
2. **嵌入 Pi 走 SDK**，不要包 `pi` CLI；包第三方也必须 structured API / ACP。
3. Pi **不会**内置 MCP 与权限弹窗，不能等上游补。
4. `pi-client` ≠ Happy；远程产品对标 Happy，传输可参考 Pi。
5. Proma 已是「Pi + Electron」。选「三层全自研循环」= 重做 Proma。
6. MCP 目标版本不是「跟 Proma 的 `^1.29`」，而是已锁定的 **2026-07-28**。
7. 手册低估项坐实：权限状态机、断线/fork-resume/多端时钟、跟 Pi/CLI 版本。公开放弃样本 `claude-code-webui`（2026-05 归档）。
8. 「本机执行 + 手机遥控」已被 Claude RC + Happy + Happier 覆盖；差异化在**自有工作台 + 自有权限/事件 + 可自托管中继**，不在再写一套循环。

#13 三个候选里，笔记倾向与 Pi/Proma/ACP 现状一致的收窄切法；正式取舍在 ADR-001。
