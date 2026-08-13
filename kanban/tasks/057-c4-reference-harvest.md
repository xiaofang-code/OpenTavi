---
id: 57
title: C4 参考项目精华对照分析 reference harvest
status: done
priority: high
created: 2026-08-13T17:53:33.1122071+08:00
updated: 2026-08-13T18:07:41.8642673+08:00
started: 2026-08-13T18:02:02.293839+08:00
completed: 2026-08-13T18:07:41.8867733+08:00
tags:
    - research
    - decision
depends_on:
    - 56
class: standard
---

参考仓库已经 clone 到 ../opentavi-refs/（pi / Proma / OpenHands / happy / agent-client-protocol）。本卡做一次系统对照，产出决策依据，避免后续拍脑袋挑功能。

## 为什么先做这张

「吸取精华」如果不先盘点，很容易变成两种失败：抄了已经有的，或者抄了 ADR 明确排除的。ADR-002 有 8 条「第一期明确不做」，ADR-003 决定全部保留——本卡的结论不得违反那 8 条，只能记录并标注「到期该重开」。

## 逐仓库对照

对 ../opentavi-refs/ 下每个仓库，产出三栏：

| 精华点 | 我们的状态 | 处置 |
|---|---|---|
| （具体机制，不要写「架构好」这种空话） | 已吸收 / 部分 / 未吸收 | 立刻做 / 开卡后做 / ADR 明确不做（引条目） |

### pi（MIT，我们直接依赖）
重点看扩展模型：Skills / TypeScript Extensions / Packages 三层各自解决什么。我们目前只用了 Skills。核心理念是「核心小，能力靠扩展长」——对照我们的扩展点是否够。
另看：会话管理、工具定义方式、ResourceLoader 的加载语义。

### Proma（AGPL-3.0，同协议可借鉴，需保留 attribution）
它是「Pi + Electron 壳」，最贴近的先例。重点看主进程服务拆分（session / workspace / memory / browser）——注意它有 memory 服务而我们没有。
另看：工作区配置布局、Chat 与 Agent 的产品边界怎么呈现给用户、~/.proma 的文件组织。

### OpenHands（MIT）
EventStream 与 State 外置我们已借鉴。重点看还没吸收的：Sandbox 隔离、Runtime 的执行边界抽象、Action/Observation 的建模粒度。
注意 Sandbox 在 ADR-002 不做清单里——记录，不要做。

### happy（MIT）
daemon 形态我们已借鉴。重点看还没吸收的：E2E 加密的密钥管理与设备绑定、推送时机的判定逻辑、断线重连的具体策略、多 agent 会话管理。
注意完整 E2E 在不做清单里——记录到期条件。

### agent-client-protocol（Apache-2.0）
我们在用 v1。重点看：capability 协商的完整能力面我们用到了多少、有哪些 session/update 类型我们没处理、v2 draft 的 breaking 范围。

## 交付

docs/notes/reference-harvest.md，含：
1. 上述五张对照表
2. 「该吸收但没吸收」的清单，按价值排序，每条说明为什么值得
3. 「ADR 明确不做」的清单，每条附到期重开的条件
4. 结论：接下来最该做的 3 件事

不要在本卡里动实现代码，只出分析。发现的实施项开新卡。

[[2026-08-13]] Thu 18:07
Wrote docs/notes/reference-harvest.md. Top 3: #58 extensions, #59 memory files+skill, C7 credential store. Opened C7/C8. Merged task/57-reference-harvest.
