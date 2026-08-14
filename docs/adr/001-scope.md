# ADR-001 建设范围：工作台 + 收窄 Runtime + 自研控制面

- 状态：**已采纳**
- 日期：2026-08-13
- 决策人：grok-dev-1（阶段 0 调研闭环，输入 `#12` `docs/architecture-notes.md`）
- 取代：建设手册「三层全自研」的默认读法

## 决定

选定 **C：工作台自研 + Runtime 收窄到 Pi / ACP + 控制面自研**。

具体边界：

| 层 | 怎么做 |
|---|---|
| 工作台 | 自研：对话、工作区、文件、设置、本机权限 UI。第一期 **Web 壳 + 可选 Electron 壳**（ADR-005）。不绑死只 Electron。 |
| Agent 循环 / 多模型 / 四工具 / Skills 加载 | **直接用 Pi**（`pi-ai` + `pi-agent-core` + `createAgentSession`）。进程内 SDK，不包 `pi` CLI。 |
| 外部编码 Agent | **ACP v1 Client**（Claude / Codex / OpenCode / Gemini…）。禁止 PTY 包 TUI。 |
| MCP | 自研 client，锁 **2026-07-28**（`docs/adr/mcp-version.md`），映射为 Pi customTools。 |
| 权限门 + 会话事件总线 | **必须自研**。挂在 `beforeToolCall` / ACP `request_permission`；总线可订阅、可注入、可按 offset 续订。 |
| 远程控制 | 阶段 3 自研 Daemon + 配对 + 密文 Bridge + PWA。对标 Happy 产品形态，不复刻其 PTY 路径。 |
| 第一期明确不做 | 自研 Agent 循环；ACP Agent 出口；看板编排；多 Worker；自动 Review；完整移动 App；完整 E2E 中继（可先 TLS 过渡）；PTY wrapper。 |

不是「只做遥控器」（字面 B），也不是「三层代码全自写」（A）。

## 选项

### A — 三层全建

工作台 + Runtime 底座 + 远程控制全部自研，含自研循环、Provider、工具、扩展模型。

**放弃。** Proma 已是「Pi + Electron 壳」。自研循环 = 重做 `pi-ai` + `pi-agent-core` + 再造 Skills/Extension。建设手册自己把「包 CLI 的版本消防」列为最易低估项；自研循环只会把消防对象换成自己。无差异化，周期不可接受。

### B — 字面收窄控制面

循环用 Pi，多 Agent 走 ACP，自研**只**做事件总线 + 权限门 + PWA。

**放弃（作为完整产品范围）。** 三条技术选择正确，但「只做」会丢掉手册 P0 的工作台 / 工作区 / Chat。那会做成 Happy 克隆，而 Happy（23k）、Happier、Claude RC（2026-02）、AionUi（31k）、CloudCLI 已经覆盖「本机跑 + 手机遥控」。纯遥控器没有新故事。

### C — 工作台 + 收窄 Runtime + 自研控制面（采纳）

保留工作台产品，Runtime 不自研，控制面（事件 / 权限 / 以后的遥控）自研且从第一天按可远程设计。

**依据（必须正面回应的调研）：**

1. 「本机执行 + 手机遥控」已被 Claude RC + Happy + Happier + AionUi + CloudCLI 覆盖。我们的切口是 **自有工作台 + 统一权限/事件 + 可自托管中继 + ACP 多 Agent**，不是再写一套循环。
2. 最易低估的三块：权限状态机、断线/fork-resume/多端时钟、跟外部 CLI/SDK 版本。C 把这三块收成一等模块（#16 / #17 / 阶段 3），同时用 ACP/Pi SDK **避开 PTY 版本消防**。跟 Pi 小版本仍要跟，但面比包三家 TUI 小。
3. `claude-code-webui` 于 2026-05-29 归档：只做薄 Web 壳包一家 CLI 的路线已被证伪。
4. Proma 证明「Pi + 壳」成立；我们不重做壳里的循环，补 Proma 没有的 **一等远程控制面** 和 **ACP 外部 Agent**。

## 对阶段 2 / 3 的任务含义

阶段 2（最小可运行底座）只建：工作台壳、工作区、会话 JSONL、嵌入 Pi、MCP client、Skills 目录、权限门、事件总线。Chat 最小路径可与 Agent 并行，但不阻塞 Agent。

阶段 3 只建：Daemon、配对、Bridge、PWA、推送。单机 + 单遥控器先闭环；多设备时钟与完整 E2E 中继不进第一期。

已有卡：#14 模块契约、#15 骨架、#16 事件总线、#17 权限门。本 ADR 落地时补建阶段 2/3 实现卡。

## 推翻本决策需要出现的信号

出现**任意一条**应重开 ADR，而不是偷偷扩大范围：

- Pi 停止维护，或许可证变得与 AGPL 不兼容。
- ACP v1 在目标 Agent（Claude / Codex / OpenCode）上不可用，且官方 adapter 消失，又没有等价 structured API。
- 自有循环能在更短周期内提供 Pi 明确不做、且无法用 Extension 补上的能力（例如一等沙箱），并有可运行原型证明。
- 远程控制被证明必须做云端执行（不再是本机 Agent），则 Daemon/Bridge 模型失效。
- 工作台被证明完全无需求，产品退化为「只遥控现有 CLI」——那时才退回字面 B。

未出现上述信号时：禁止以「先自研一版循环以后再换 Pi」为由走 A；禁止以「先 PTY 包起来以后再换 ACP」为由走 Happy 已废弃路径。
