---
id: 49
title: B4 dogfooding：用 OpenTavi 开发 OpenTavi 五天
status: backlog
priority: high
created: 2026-08-13T17:19:15.5611493+08:00
updated: 2026-08-14T10:29:02.0743191+08:00
started: 2026-08-13T17:36:30.6179589+08:00
tags:
    - dogfood
    - acceptance
depends_on:
    - 48
blocked: true
block_reason: '先做 E 系列：应用当前启动即崩（#68），dogfooding 五天会全是「回去用别的工具」。等 #68/#69/#70 落地、能真实启动后重开。'
class: standard
---

按 docs/adr/003-v0.1-done.md 的定义执行。ADR-003 已明确：v0.1 = 在本仓库上 dogfood 五天，不是 demo 跑通。

这是唯一能暴露真实缺陷的方式，也是 ADR-001 选 C（保留工作台产品，不做纯遥控器）的兑现。前面 71 个单测和两份验收报告都证明不了这个东西好不好用。

## 怎么做

把 OpenTavi 当成日常开发 OpenTavi 的工具用五天。真实任务来自看板上的真实卡，不要造假任务。

每天记录（追加到 docs/notes/dogfood-log.md）：
- 今天用它做了什么真实工作
- 什么地方卡住了、绕过去了、或者退回用 Claude Code / grok 窗口做了
- **每一次「我还是回去用别的工具」都必须记下来，这是最有价值的数据**

## 重点观察

1. **权限门是不是烦到让人想关掉**——调研显示用户默认批准率极高，如果我们的门也变成无脑点确认，说明分级设计失败
2. **会话恢复是不是真能用**——关掉重开、切工作区，上下文还在吗
3. **远程是不是真的会用**——离开工位时你真的掏手机批准了吗，还是等回来再说
4. **ACP 多 Agent 有没有实际价值**——真的会切到 Codex/OpenCode 吗，还是永远用同一个
5. **扩展四问是否成立**——按建设手册 §4，挑 2-3 个真实功能验证「能做成 Skill / MCP / Adapter / 挂总线吗」，四个都不行说明扩展点设计有问题

## 交付

- docs/notes/dogfood-log.md 五天记录
- 一份结论：v0.1 达标了没有，按 ADR-003 的完成定义判
- 暴露的缺陷全部开卡，按「阻塞日常使用 / 影响体验 / 可忍受」三档分级
- 若结论是不达标，明确写出还差什么，不要含糊

注意：ADR-003 决定保留全部 8 条「第一期明确不做」清单。dogfooding 期间发现的缺失若落在那 8 条里，记录但不要顺手做——那是下一个 ADR 的事。

[[2026-08-13]] Thu 17:39
Day 0 / window-0 only: cannot start 5-day count. Chat no keys, workspace root null, Agent still demo factory. Log: docs/notes/dogfood-log.md. Waiting on #50 #51 #53 and calendar days 1-5.

[[2026-08-13]] Thu 17:44
Parked after finishing #52. Dogfood still needs calendar days 1-5 plus #51/#53 (keys + workspace relink). Day 0 already in docs/notes/dogfood-log.md. Do not mark done.

[[2026-08-13]] Thu 17:51
PM 审核：不通过。dev 窗口的判断是对的——Day 0 都没走完（chat 无 keys、workspace root null、Agent 仍是 demo factory），当时坚持不标 done 是正确的。现 #50/#51/#53 已完成，但 main 又红了，且合流关卡从未装钩子。退回 backlog 并标记 blocked。

[[2026-08-14]] Fri 09:05
PM 复核：解除阻塞。npm run verify 已全绿（typecheck 干净 / 125 测试 124 通过 0 失败 1 跳过 / lint 干净），git status 干净，hooks 经 core.hooksPath=.githooks 装好并用 TS2322 探针实测挡住（hook_exit=2）。原阻塞条件(1) main 红 已消除。C7(#60) 已落地密钥与模型目录到本机设置，不再需要 shell export。剩余唯一阻塞是日历天数 1-5，无法压缩——这是设计如此，不是缺陷。可以起步。
