# OpenHands 精读：Agent / Runtime / State 分层

来源：
- 主仓 https://github.com/OpenHands/OpenHands（MIT；2025-10 从 All-Hands-AI org 迁出）
- V1 SDK https://github.com/OpenHands/software-agent-sdk（MIT，现为 agent 源码真相）
- 文档 https://docs.openhands.dev
读本：2026-08-13。V0 接口以 tag `0.51.0` 的 `openhands/events/stream.py` 为准；V1 以 software-agent-sdk `main` 为准。
产出任务：#6。直接服务 #16 会话事件总线。

OpenHands **不是**本项目要嵌入的 runtime（那条路是 Pi，见 [pi.md](./pi.md)）。学的是分层与事件流形状：推理只出下一步 Action，执行在 Runtime/Workspace，历史与状态外置到可回放的事件日志。

---

## 1. 一句话分层

```
用户 / UI / 远程客户端
        │  注入消息、批准/拒绝、按 offset 续订
        ▼
Conversation / Session          编排循环、生命周期、确认门
        │  只调 Agent.step()；不自己跑命令
        ▼
Agent                           读事件历史 → 问 LLM → 产出下一步 Action / Message
        │  不碰文件系统、不 spawn 进程
        ▼
Runtime / Workspace             真正执行：命令 / 文件 / 浏览器
        │  只返回 Observation，不决定下一步
        ▼
Sandbox（Docker / 远端 VM）      隔离；可整块替换
```

旁路、贯穿全程：

```
EventStream / EventLog     追加写、按 id 读、订阅、断线从 latest_event_id 续
State                      执行状态机 + 策略；不是历史本身
Observers                  可视化、stuck 检测、安全分析、UI —— 只读事件，不改核心
```

V0 官方 README 的原话：

- **Agent**：看当前 State，产出一个更接近目标的 Action
- **Runtime**：执行 Action，回 Observation
- **EventStream**：任何组件都可发布 / 监听的中枢
- **State**：步数、近期事件、长期计划等；历史不塞进 Agent 对象
- **Session**：一条 EventStream + 一个 AgentController + 一个 Runtime

V1 把同一思想收成四个包：`openhands.sdk`（Agent / Conversation / Events / 基类 Workspace）+ `openhands.tools` + `openhands.workspace`（Docker / Remote）+ `openhands.agent_server`（HTTP/WS）。换 `LocalWorkspace` → `DockerWorkspace` 同一套 agent 代码不用改。

---

## 2. 推理与执行如何彻底拆开

### 2.1 Agent 只产出下一步

V0 契约（`openhands/controller/agent.py`）：

```python
@abstractmethod
def step(self, state: State) -> Action: ...
```

Agent 不持有 Runtime，不写文件，不订阅 EventStream。Controller 把 `State` 喂进去，把返回的 `Action` 丢进 EventStream；Runtime 订阅后再动手。

V1 仍是单步、无状态（`Agent.step(conversation, on_event)`）：

1. 若有未匹配的 pending Action（确认模式二次 `run()`）→ 只执行，不再问 LLM
2. Condenser 必要时压缩历史并 `return`（下一步再跑）
3. 把事件历史转成 LLM messages，问模型
4. 工具调用 → `ActionEvent`；纯文本 → `MessageEvent` 后结束本步
5. 确认策略若要求批准 → `execution_status = WAITING_FOR_CONFIRMATION`，**本步不执行**
6. 否则交给 `ToolExecutor`，产出 `ObservationEvent`

关键：`step()` 原子、可中断。状态全在 `ConversationState` + `EventLog`，进程重启后用同一 `conversation_id` 重建即可续跑。

### 2.2 Runtime / Workspace 只执行、不决策

| 代 | 名字 | 边界 |
|----|------|------|
| V0 | Runtime | 客户端 `ActionExecutionClient` 用 REST 把 Action 发给容器内 `action_execution_server`，收回 Observation。实现可换：`DockerRuntime` / `LocalRuntime` / `RemoteRuntime` |
| V1 | Workspace | `execute` + 文件 up/down。`LocalWorkspace` = 本机 subprocess；`RemoteWorkspace` = HTTP → agent-server；`DockerWorkspace` 自动起容器 |

V1 工具层再拆一层，工具**不知道事件**：

```
LLM JSON args → 校验成 Action（Pydantic）
             → ToolExecutor.__call__(action) → Observation
             → Agent 包装成 ActionEvent / ObservationEvent
```

工具只有 `Action` / `Observation` / `ToolExecutor`。事件、LLM role、会话状态机都在 Agent / Conversation。这比 V0「Action 本身就是 Event」更干净，也更适合把权限门插在「已产出 Action、尚未 call executor」之间。

### 2.3 一次循环的可插拔点（给 #12 / #17）

```
send_message(user)          → MessageEvent(source=user)
  → [UserPromptSubmit hook] 可拦用户消息
  → Agent.step
      → condenser / CondensationRequest
      → LLM
      → ActionEvent(s)      含 thought、security_risk、tool_call
      → [SecurityAnalyzer]  LOW / MEDIUM / HIGH / UNKNOWN
      → [ConfirmationPolicy] AlwaysConfirm / NeverConfirm / ConfirmRisky
      → 若需批准：WAITING_FOR_CONFIRMATION  ★ 远程权限按钮挂这里
      → [PreToolUse hook]   可拦单条 action
      → ToolExecutor        只在 Workspace / Sandbox 里跑
      → ObservationEvent | UserRejectObservation | AgentErrorEvent
      → [PostToolUse hook]
  → 下一 step，或 FinishTool → FINISHED
```

批准不是改 Action，而是：留下 pending Action，下一次 `run()` 视为确认；拒绝则追加 `UserRejectObservation`（LLM 当 tool 结果读），Agent 换方案。远程端只要能 **注入「批准 / 拒绝 + 理由」**，不必懂工具实现。

---

## 3. 事件流接口长什么样

这是 #16 要抄的形状。V0 的 `EventStream` 和 V1 的 `EventLog` + callback / WebSocket 是同一合同的两代实现。

### 3.1 V0 EventStream（#16 原文点名的那个）

`openhands/events/stream.py`（0.51.0）。继承 `EventStore`，再加 pub/sub。

**写入**

```python
stream.add_event(event, source: EventSource)  # AGENT | USER | ENVIRONMENT
```

- 拒绝已有 `id` 的事件回写（防 handler 里再 `add_event` 成环）
- 分配单调递增 `id`（`0, 1, 2, …`），打 `timestamp`、`source`
- 落盘前递归把已知密钥替换成 `<secret_hidden>`
- 入内存 queue，按订阅者顺序 fan-out

**订阅**

```python
stream.subscribe(subscriber_id: EventStreamSubscriber, callback, callback_id)
stream.unsubscribe(subscriber_id, callback_id)
```

内置订阅者槽：`AGENT_CONTROLLER` / `SECURITY_ANALYZER` / `RUNTIME` / `SERVER` / `MEMORY` / `MAIN` / `TEST`。每个 callback 独占线程池，互不影响。

**按 offset 读（断线续订的关键）**

```python
stream.search_events(start_id=0, end_id=None, reverse=False, filter=None, limit=None)
stream.get_event(id)
stream.get_latest_event_id()
```

WebSocket 连接参数直接暴露这套语义（`docs.openhands.dev/.../websocket-connection`）：

| 方向 | 通道 | 含义 |
|------|------|------|
| 连接 | `?conversation_id=&latest_event_id=` | `-1` = 从头；否则从该 id **之后** 重放再跟 live |
| 下行 | `oh_event` | 服务端推事件 |
| 上行 | `oh_user_action` | 远程注入用户消息 / 动作 |

官方最佳实践原文：存下已收的 latest event id，重连时带上，避免丢事件也避免整段重放。这正好对上建设手册对官方 RC「断网约 10 分钟即退出」的批评——**事件必须可从任意断点重放**。

**事件公共字段**

```
id: int              # 单调，就是 offset
timestamp: iso8601
source: agent | user | environment
cause: int | None    # 指向引发本事件的前序 id（Observation.cause = Action.id）
action / observation / args / result   # 按类型
```

Action 与 Observation 都是 Event。常见 Action：`run` / `edit` / `write` / `read` / `browse` / `message` / `finish`。`cause` 把「调用 ↔ 结果」钉死，UI 和权限门都靠它配对，不要靠「最后一条」。

### 3.2 V1 Event + EventLog（现真相）

事件不可变（Pydantic `frozen=True`）：

```
Event
  id: uuid
  timestamp: iso8601
  source: user | agent | environment
  parent_id: EventID | None     # 会话树：同 parent 是兄弟分支，支持 fork / 回退
```

**LLM 可见（`LLMConvertibleEvent.to_llm_message()`）**

| 类型 | source | LLM role | 内容 |
|------|--------|----------|------|
| `MessageEvent` (user) | user | user | 文本 / 图 |
| `MessageEvent` (agent) | agent | assistant | 推理文本 |
| `ActionEvent` | agent | assistant + tool_calls | thought、tool_name、tool_call_id、action、security_risk、llm_response_id |
| `ObservationEvent` | environment | tool | 工具结果；`action_id` 回指 |
| `UserRejectObservation` | environment | tool | 拒绝理由；`rejection_source=user\|hook` |
| `AgentErrorEvent` | agent | tool | 脚手架错误，会话继续 |
| `SystemPromptEvent` | agent | system | 系统提示 + 工具 schema |
| `CondensationSummaryEvent` | environment | user | 被压缩历史的摘要 |

并行 tool call：同一 `llm_response_id` 的多条 `ActionEvent` 合成一条 assistant message。

**内部事件（不进 LLM）**

| 类型 | 用途 |
|------|------|
| `ConversationStateUpdateEvent` | 状态机字段变更，WS 推给远端 |
| `Condensation` / `CondensationRequest` | 压缩 |
| `PauseEvent` / `InterruptEvent` | 用户暂停 |
| `ConversationErrorEvent` | 会话级失败 → `ERROR`，不给模型 |
| `HookExecutionEvent` | hook 审计 |
| `TokenEvent` | 用量 |
| `StreamingDeltaEvent` | **不落盘**，只走 PubSub；重连只补最终 `MessageEvent` |

**存储**

```
workspace/conversations/<conversation-id>/
  base_state.json          # agent 配置、execution_status、stats、secrets、agent_state
  events/event-00000-<id>.json
  events/event-00001-<id>.json
```

`EventLog.append` 是唯一写入闸门：锁、查重 id、校验 parent 存在、按序号落盘。读可按 index 或 id；`path_to_root(leaf)` 给出当前分支。V0 的整包 `trajectory.json` 在这里拆成单文件，append 便宜、恢复可懒加载。

**进程内订阅**

```python
Conversation(..., callbacks=[on_event], token_callbacks=[on_delta])
# 默认 callback 链：visualizer → 用户 callbacks → append_event
# send_message / reject_pending_actions / run 都只是往这条链塞事件
```

远端：`RemoteConversation` 经 HTTP + WebSocket 收同一套 Event；订阅完成后先推一发 `ConversationStateUpdateEvent` 对齐快照。流式 delta 与持久事件分开——#16 也该这么做：offset 续订只保证 durable 事件，token 增量是 UX。

### 3.3 状态机（外置，不进 Agent）

```
IDLE → RUNNING ⇄ WAITING_FOR_CONFIRMATION
              ⇄ PAUSED
              → FINISHED | ERROR | STUCK
```

`WAITING_FOR_CONFIRMATION` 是权限事件的会话级投影。历史里对应「已有 `ActionEvent`、尚无匹配 Observation」。`ConversationState.get_unmatched_actions()` 用事件对算 pending，不另维护一份易漂的队列。

---

## 4. Sandbox 执行隔离

V0 Runtime 是「后端客户端 + 容器内 action server」：

1. 用户给 base image → 打 OH runtime 镜像（带 action execution server + plugins）
2. 起容器；后端 REST 发 Action、收 Observation
3. 容器内管 bash / 文件 / Jupyter / VS Code plugin
4. 卷：bind mount、named volume、可选 overlay COW

为什么要沙箱（官方五点）：安全、一致性、资源上限、多租户隔离、可复现。`LocalRuntime` 只给受信任开发机。

V1 同一边界改名为 Workspace：本地进程 / Docker / 远端 API / Apptainer 可替换。**Agent 代码不感知隔离级别。**

对 OpenTavi：阶段 1 用权限门 + OS 沙箱即可（Pi 也没有内置沙箱）。若以后加容器，应像 OpenHands 一样让 Agent 接口不变，只换执行端。

---

## 5. 密钥不进事件体

两代都把「事件可订阅 / 可落盘」和「密钥不可外泄」绑在一起：

- V0：`EventStream.set_secrets` + `add_event` 时把字符串里的密钥替换为 `<secret_hidden>`（顶层 id/timestamp/source 等元数据字段不扫）
- V1：`SecretRegistry` 执行前按命令文本注入 env，输出侧 `mask_secrets_in_output` → `<secret-hidden>`；序列化默认 redact，有 cipher 才加密

#16 约束「事件体不得携带明文密钥；为将来 E2E 预留信封」与此同构。事件里只放引用或密文信封，明文只在执行端内存里。

---

## 6. 给 #16 会话事件总线的直接建议

OpenTavi 本期只要进程内总线，但形状必须能原样挂 daemon/bridge。按 OpenHands 抄这 8 条，不要抄它的类名或 Docker 栈。

| #16 要求 | OpenHands 对应 | 落地建议 |
|----------|----------------|----------|
| 消息：用户输入、模型输出（含流式增量） | `MessageEvent` + 不落盘的 `StreamingDeltaEvent` / `token_callbacks` | durable 消息与 token 增量分通道；重连只补 durable |
| 工具：开始 / 参数 / 结果 / 失败 | `ActionEvent` → `ObservationEvent` / `AgentErrorEvent` | 用 `action_id` / `tool_call_id` 配对；开始=Action 入账，结果=Observation |
| 权限：发起、批准、拒绝、超时 | `WAITING_FOR_CONFIRMATION` + `UserRejectObservation`；再次 `run()` = 批准 | **自研**显式 `permission_request / granted / denied / timed_out` 事件（OpenHands 把「批准」做成隐式二次 run，远程端不好订阅） |
| 会话：创建、恢复、fork、结束 | `conversation_id` + `base_state.json` + `parent_id` 树 + `FINISHED` | 创建/结束用生命周期事件；fork = 新 leaf；恢复 = 同一 id 重载 EventLog |
| 按 offset 续订 | V0 `latest_event_id` + `search_events(start_id)` | 单调 `seq`（int）作订阅 cursor，uuid 作稳定 id；`subscribe(from_seq)` 先 replay 再 live |
| 事件可注入 | `oh_user_action` / `send_message` / `reject_pending_actions` | 同一 `publish()` 入口：本地 UI 与远程 bridge 都走它 |
| 无明文密钥 | redact / SecretRegistry | 落盘与广播前强制脱敏；预留 `{enc, kid}` 信封字段 |
| 不绑传输 | V1 进程内 callback = 远端 WS 同一 Event | 总线接口只有 `publish` / `subscribe(from_seq)` / `get(seq)`；WS/IPC 是 adapter |

建议的最小事件枚举（进程内即可，名字可再定）：

```
session.created | session.resumed | session.forked | session.ended
message.user | message.agent | message.delta          # delta 非 durable
tool.started | tool.progress | tool.finished | tool.failed
permission.requested | permission.granted | permission.denied | permission.timed_out
state.updated                                         # 可选，投影 execution_status
```

每条至少：`seq`、`id`、`ts`、`session_id`、`source`、`cause_seq?`。观察者只读；唯一写入方是总线。

**不要做的：**

- 不要让 Agent 直接调 Runtime，也不要让 Runtime 问 LLM
- 不要把流式 token 写进可重放日志
- 不要另维护一份与事件对数不齐的 pending 队列
- 不要在总线上塞 Docker / Socket.IO / OpenHands 类型

---

## 7. 对后续卡的含义

- **#12 architecture-notes**：Runtime 生命周期按 §2.3 写；远程事件接口按 §6。OpenHands 贡献的是「拆开 + 事件外置」，不是工作台模块清单（那份对照 Proma）。
- **#13 ADR**：OpenHands 是「整平台自研循环」的参照实现。若选「Pi 循环 + 自研总线 / 权限门」，总线形状仍按本文，不要把 OpenHands SDK 再嵌一层（和 Pi 事件会打架）。
- **#16**：接口按 §6 八条；实现先进程内 EventLog（append-only 文件或内存 + 以后换 JSONL）。
- **#17**：状态机抄 `WAITING_FOR_CONFIRMATION` + 策略对象（Always / Never / ConfirmRisky），但批准/拒绝要发显式权限事件，方便手机按钮。
- **许可**：MIT，可被本仓库 AGPL-3.0 吸收；只借鉴接口，当前不引入其代码。

## 8. 建设手册订正

手册 §1.2「Agent 只产出下一步 / Runtime 执行 / State·EventStream 外置 / Sandbox 隔离」正确。补四句：

1. 2025 后 agent 真相在 **software-agent-sdk**，主仓 `OpenHands/OpenHands` 逐渐变成 Canvas / 接口。读 EventStream 仍应看 V0（#16 点名的 API），读当前实现看 V1 `EventLog`。
2. V1 Agent 在确认通过后**会**调 executor（同进程编排），彻底拆开的是「决策 vs 副作用」和「Workspace 可替换」，不是「Agent 进程永远不碰工具」。学边界，不要学错成「两个微服务」。
3. 流式增量（`StreamingDeltaEvent`）故意不进事件日志。手册若写「远程镜像会话」，必须区分 durable 事件与 UX delta。
4. 官方 WS 已支持 `latest_event_id` 续订；这是远程控制面该抄的，不是官方 Claude RC 的 10 分钟超时模型。
