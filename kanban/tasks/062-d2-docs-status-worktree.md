---
id: 62
title: D2 知识库与上下文恢复：docs 入口 + STATUS + worktree 约定
status: done
priority: high
created: 2026-08-13T18:08:45.2870431+08:00
updated: 2026-08-13T18:44:24.4976181+08:00
started: 2026-08-13T18:09:12.2531848+08:00
completed: 2026-08-13T18:44:24.2742092+08:00
tags:
    - docs
    - workflow
    - context
class: standard
---

用户诊断：新窗口丢上下文、文档交付不够、worktree 残骸污染父目录。

## 已查实的证据

1. **worktree 残骸**：`../` 下 31 个 `kanban-md-task-NN`，`git worktree list` 只认 4 个。27 个是 `git worktree remove --force` 没删干净的空壳（node_modules 是 untracked，Windows 下删不掉）。其中 task-41/50/53 各带 2.5 万文件。**已在 board home 清理**。
2. **architecture.md 未提交**：仓库里质量最高的上手文档在 git status 里还是 `??`，新窗口 clone 看不到。
3. **缺世界状态节点**：启动协议给的是任务列表（`kanban-md list`），不是「main 是绿是红 / Pi 接没接上 / 第几批」。
4. **知识写在会死的地方**：52/59 卡已 done，卡里的设计推理（如 #59 Memory 那篇）没人回头读。
5. 反向链接其实有一半：docs/ 下 20 个文件全都引用了任务号，59 张卡里 30 张引用了 docs/ 路径。缺的是硬约束和入口。

## 交付

- `docs/README.md` —— 知识库索引（唯一手写导航）
- `docs/STATUS.md` —— 世界状态，board 段用 `kanban-md context --write-to` 自动维护
- 提交 `docs/architecture.md`
- AGENTS.md：启动协议改为 STATUS → README → list；新增三条知识沉淀约束
- worktree 约定改为 `../.opentavi-wt/<id>/`，合流后自动回收（merge-verified.mjs）
- 三份 SKILL.md 副本（.agents/.claude/.cursor）的 worktree 路径同步

## 验收

新窗口只读 AGENTS.md + docs/STATUS.md 就能说清：当前批次、main 健康度、下一步该干什么。

[[2026-08-13]] Thu 18:44
完成。合流 `fc26c7e`。verify: 104 tests / 103 pass / 0 fail，lint 干净。

**交付**（全部已在 main）
- `docs/README.md` 知识库入口（四层知识 + 按问题索引）
- `docs/STATUS.md` 世界状态；board 段 `npm run status:board` 自动重写
- AGENTS.md：启动协议改为 STATUS → README → list；新增「知识沉淀」「Worktree 位置与回收」两章；补 rebase 后需 `npm install` 的坑
- `scripts/worktree-prune.mjs` + 5 测试；`npm run wt:prune`；merge-verified 合流后自动回收
- `scripts/merge-gate.mjs` 纯判定 + 10 单测
- 三份 SKILL.md 的 worktree 路径与强制清理同步；README 加「从哪读起」

**范围外但必须记的三件事**
1. 合流关卡在并发下永远过不了（kanban-md 持续往 board home 写且不提交）。已修：判定收紧到「暂存 = 拒绝、kanban/ 未暂存 = 放行、其他脏 = 拒绝」。这是本卡最重要的产出，原本不在计划里。
2. 我在 board home 手工跑 `git merge --no-commit` 排查问题、没及时 abort，被另一个 agent 的 `chore(board)` 提交卷走，**绕过了 verify 关卡**（事后查 main 恰好是绿的）。已写进 STATUS「已知结构性风险」。
3. 一条断言 stdout 的集成测试在「merge-verified 套 merge-verified」时非复现性地挂过一次，已换成纯函数单测。flaky 测试待在合流关卡里等于随机封锁所有 agent。

**遗留**：`scripts/**` 从未被 lint（biome includes 漏了整个目录，探测 13 error）→ 开卡 #63，未在本卡扩范围。

已清理：27 + 7 个 worktree 残骸目录，父目录现在只剩 `.opentavi-wt/`。
