---
id: 47
title: B2 clone 参考项目到本地 opentavi-refs
status: done
priority: high
created: 2026-08-13T17:18:33.2555457+08:00
updated: 2026-08-13T17:26:19.1659515+08:00
started: 2026-08-13T17:22:37.3066737+08:00
completed: 2026-08-13T17:26:19.1819046+08:00
tags:
    - research
    - infra
class: standard
---

把参考项目拉到本地，方便实现时对照读源码。仓库地址与协议均已在阶段 0 核实过。

## 克隆位置：仓库外面

目标目录 ../opentavi-refs/（与 OpenTavi 同级），**不要放在项目仓库内部**。三个理由：
1. 许可隔离——agent-kanban 是 FSL-1.1-ALv2，与本项目 AGPL-3.0 不兼容。放在仓库里，任何 agent 都可能顺手把代码抄进来或误提交
2. 这些仓库很大（opencode 约 196k star、pi 约 88k star），放仓库内会污染 Grep/Glob 的搜索结果，每个 dev 窗口都会被干扰
3. 不需要进版本库

用 --depth 50 浅克隆（保留一点历史看提交理由，又不拉全量）。

## P0 —— 直接影响当前实现

| 仓库 | 协议 | 读它干什么 |
|---|---|---|
| earendil-works/pi | MIT | **最重要**。我们直接依赖它。读 pi-ai / pi-agent-core / pi-coding-agent 三层包与扩展机制；AgentEvent 事件名是 PI_TO_BUS 的真相源 |
| proma-ai/Proma | AGPL-3.0 | 工作区模型、Chat/Agent 分离、本地存储布局、主进程服务拆分。它自己就是「Pi + Electron 壳」，是最贴近的先例 |
| agentclientprotocol/agent-client-protocol | Apache-2.0 | ACP 规范 + 官方 TS SDK 源码。acp-client 实现对照用 |
| OpenHands/OpenHands | MIT | Agent/Runtime/State 分层与 EventStream 形状，我们的 EventBus 借鉴自此 |
| slopus/happy | MIT | daemon 常驻、配对、密文中继、权限远程批准、推送时机。阶段 3 对照用 |

## P1 —— 需要时再读

| 仓库 | 协议 | 用途 |
|---|---|---|
| anomalyco/opencode | MIT | 多 Provider、Skills 工程结构。注意不是 sst/opencode（已改名重定向），也不是 opencode-ai/opencode（Go 版，已归档） |
| openai/codex | Apache-2.0 | 沙箱模型与权限升级边界 |
| modelcontextprotocol/modelcontextprotocol | — | MCP 规范仓库，对照 2026-07-28 |

## P2 —— 只在需要产品参考时

| 仓库 | 协议 | 用途 |
|---|---|---|
| happier-dev/happier | MIT | 多客户端、可自托管的做法 |
| eigent-ai/eigent | Apache-2.0 | Electron 多 Agent 桌面形态 |

## ⚠️ 许可红线

| 仓库 | 能做什么 |
|---|---|
| saltbo/agent-kanban | **FSL-1.1-ALv2，与 AGPL 不兼容。只许读设计、看产品形态，禁止把任何代码合入本项目。** 建议干脆不 clone，需要时看网页 |
| proma-ai/Proma | 同为 AGPL-3.0，可以读源码并借鉴，但**借鉴要保留 attribution**。参见 docs/licensing.md |
| 其余 MIT / Apache-2.0 | 可自由参考并合入（保留版权声明） |

## 交付

- 写一个 scripts/clone-refs.sh（或 .ps1），幂等：已存在就 git pull，不存在才 clone
- 在 docs/ 里加一节说明参考仓库位置与各自的阅读重点，让新 dev 窗口知道去哪找
- 若坚持要放仓库内，必须加进 .gitignore，并且 agent-kanban 一定不能进去

验收：一条命令拉齐 P0 五个仓库；任意 dev 窗口能按文档找到它们

[[2026-08-13]] Thu 17:26
scripts/clone-refs.mjs + ps1/sh. P0 five repos cloned to ../opentavi-refs (depth 50, idempotent pull). agent-kanban not cloned. docs/refs.md. Merged task/47-clone-opentavi-refs.
