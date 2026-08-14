# OpenTavi 知识库

新窗口（Claude / Codex / Grok）请按这个顺序进入：

1. [`AGENTS.md`](../AGENTS.md) —— 强制规则与工作流
2. [`docs/STATUS.md`](./STATUS.md) —— **当前世界状态**：走到第几批、main 是绿是红、下一步是什么
3. 本文 —— 找到你要的那一层知识
4. `kanban-md list --compact` —— 具体任务清单

前三步回答「这是什么、现在在哪」，第四步才回答「现在做什么」。**不要跳过前三步直接看任务列表**，那样只知道要干活，不知道为什么这么干。

---

## 四层知识，四种生命周期

这套划分是刻意的。**放错层的文档会死**——写在任务卡里的设计推理，卡一 done 就没人再读了。

| 层 | 位置 | 回答什么 | 生命周期 |
|---|---|---|---|
| **决策** | `adr/` | 为什么是这样，不是那样 | 不删除，只被后续 ADR 取代（`Superseded by`） |
| **架构** | `architecture.md` | 怎么落地：分层、数据流、批次、选型 | 随 ADR 修订 |
| **契约细节** | `design/` | 单个模块的接口与状态机 | 随实现修订 |
| **调研 / 记录** | `notes/` | 我们看过什么、实测到什么、验收结果 | 只追加，不改写历史 |
| ~~任务卡~~ | `kanban/tasks/` | 现在该干什么 | **会死**（backlog→done→archived） |

任务卡不是知识库。卡里的设计推理必须在 done 之前搬进上面某一层，卡里只留结论与链接。规则见 [`AGENTS.md`](../AGENTS.md) 的「知识沉淀」。

---

## 决策（ADR）—— 契约的唯一真相源

冲突时以 ADR 为准，其他文档一律让路。

| ADR | 主题 | 关键结论 |
|---|---|---|
| [001](./adr/001-scope.md) | 建设范围 | 选 C：Runtime 收窄到 Pi、多 Agent 走 ACP、只自研工作台 + 控制面 |
| [002](./adr/002-modules.md) | 模块清单与接口契约 | 10 个模块、依赖方向、`BusEvent` 类型、四条「禁止反向」 |
| [003](./adr/003-v0.1-done.md) | v0.1 完成定义 | D1–D12 用户路径 + 五天 dogfooding |
| [004](./adr/004-memory.md) | Memory 模块 | 补 ADR-002 遗漏的第 12 个模块：每工作区 `MEMORY.md` + Skill |
| [005](./adr/005-desktop-client.md) | 桌面客户端 | Electron 与 Web 壳并存；Win 不签名对标 Proma；mac 等 Apple 账号公证 |
| [mcp-version](./adr/mcp-version.md) | MCP 版本 | 锁 **2026-07-28**，不做旧 HTTP+SSE / DCR / Tasks |

**往契约里加东西必须走 ADR。** 直接写代码加模块 = 契约失效。ADR-004 就是这条规则被正确执行的例子——Memory 是 ADR-002 的规划遗漏，补的时候先开 ADR 再写 `packages/memory`。

修订关系必须双向可达：新 ADR 在抬头写 `- 修订：ADR-00X`，被修订的那份也要回指。`npm run docs:check` 会检查，否则只读旧 ADR 会得到过时的契约。

## 架构

- [`architecture.md`](./architecture.md) —— 分层全貌、三条执行路径、权限流、远程为什么能后挂、五个实现批次、技术选型（版本已核实）、已知风险、推翻条件
- [`architecture-notes.md`](./architecture-notes.md) —— 阶段 0 的一页笔记，ADR-001 的输入。**历史文档**，与现状冲突时以 `architecture.md` 和 ADR 为准

## 模块契约细节

| 文档 | 模块 | 阶段 |
|---|---|---|
| [event-bus](./design/event-bus.md) | 会话事件总线（内核） | 1 |
| [permission-gate](./design/permission-gate.md) | 权限门（内核） | 1 |
| [bridge](./design/bridge.md) | 密文收发 | 3 |
| [pairing](./design/pairing.md) | 设备配对 QR / token | 3 |
| [push](./design/push.md) | 完成 / 卡住 / 要决策推送 | 3 |

**扩展点**：[`extension-guide.md`](./extension-guide.md) —— 新能力该挂在 Pi Extension、MCP server 还是 Skill，以及三者的取舍。

## 调研与记录

**参考项目精读**（源码克隆在仓库外 `../opentavi-refs/`，见 [refs.md](./refs.md)）：
[Pi](./notes/pi.md) · [Proma](./notes/proma.md) · [OpenHands](./notes/openhands.md) · [Happy](./notes/happy.md) · [ACP 规范](./notes/acp.md) · [精华对照](./notes/reference-harvest.md) · [官方 RC vs Happy](./notes/remote-control-comparison.md)

**实测与验收**：
[阶段 2 验收](./notes/phase-2-acceptance.md) · [阶段 3 验收](./notes/phase-3-acceptance.md) · [Dogfood 日志](./notes/dogfood-log.md) · [Electron 打包](./notes/packaging.md) · [桌面发布](./notes/release.md) · `spikes/minimal-mcp-server/NOTES.md`（MCP 真跑出来的报文细节）

## 许可

[`licensing.md`](./licensing.md) —— AGPL-3.0，**§13 网络条款**对阶段 3 Bridge/Relay 有直接约束；Agent Kanban（FSL-1.1）不可合入。

---

## 按问题索引

| 你想知道 | 看这里 |
|---|---|
| 现在做到哪了 / main 健康吗 | [STATUS.md](./STATUS.md) |
| 怎么打 tag 发桌面包 | [notes/release.md](./notes/release.md) |
| 为什么不自研 Agent 循环 | [ADR-001](./adr/001-scope.md) |
| 某个模块能不能 import 另一个 | [ADR-002](./adr/002-modules.md) 依赖方向 + [architecture.md](./architecture.md) 四条不变量 |
| Chat 和 Agent 为什么分两条路 | [ADR-002 §11](./adr/002-modules.md)、[architecture.md §2](./architecture.md) |
| 远程为什么能后挂 | [architecture.md §4](./architecture.md) |
| 用哪个版本的 MCP / ACP SDK | [architecture.md §6](./architecture.md)、[ADR mcp-version](./adr/mcp-version.md) |
| 能不能抄某个参考项目的代码 | [refs.md](./refs.md) 许可红线 + [licensing.md](./licensing.md) |
| 什么算 v0.1 做完了 | [ADR-003](./adr/003-v0.1-done.md) |
