---
id: 46
title: B1 清掉 22 个 lint 错误让 CI 真正全绿
status: done
priority: high
created: 2026-08-13T17:18:33.0718565+08:00
updated: 2026-08-13T17:27:49.2411956+08:00
started: 2026-08-13T17:22:30.4175305+08:00
completed: 2026-08-13T17:27:49.2545262+08:00
tags:
    - fix
    - ci
class: standard
---

当前 npm run lint 退出码 1：Found 22 errors + 1 info。typecheck 与 test 已经干净（71 测试 70 通过 0 失败 1 跳过），lint 是最后一条红线。

错误构成（已核实，全部非实质）：
- 绝大多数是 format —— apps/pwa、apps/web、packages/{acp-client,event-bus,mcp-host,runtime,session,workspace} 的多个文件
- 少量 assist/source/organizeImports，标记 FIXABLE —— packages/acp-client/src/{client.ts,index.ts,index.test.ts}
- biome.json:17:13 一个 DEPRECATED 键

要做的：
1. biome check --write 自动修掉 format 与 organizeImports
2. 手工处理 biome.json 的弃用键（看 biome 2.2 的迁移说明，别直接删）
3. 复跑三条命令确认全绿：npm run typecheck && npm test && npm run lint
4. 确认 merge-verified 关卡把 lint 也算进判定——若它只跑 typecheck+test，补上

注意：#30 已经处理过一轮行尾问题，本卡不要重开那个话题。若 biome check --write 后行尾又漂了，说明 .gitattributes 与 biome 配置仍在打架，那才需要回头看 #30 的结论。

验收：三条命令全部退出码 0；merge-verified 覆盖三条。

[[2026-08-13]] Thu 17:22
Claimed by grok-dev-2. Worktree: ../kanban-md-task-46. biome --write then fix deprecated biome.json key; confirm verify includes lint.

[[2026-08-13]] Thu 17:27
Done by grok-dev-2. biome migrate: rules.recommended -> rules.preset. Auto-fixed acp-client imports/format. typecheck+test+lint all 0. verify already includes lint. Merged task/46-lint-green.
