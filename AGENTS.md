# 项目强制规则（Claude Code / Codex / Grok 全部遵守）

## 启动协议（任何新窗口必须先执行）
1. 读取本文件和 CLAUDE.md
2. 运行命令：`kanban-md list --compact`
3. 安装本地关卡：`npm run hooks:install`（`npm install` 的 `prepare` 也会装）
4. 只允许通过以下命令认领任务：
   `kanban-md pick --claim <你的agent-id> --move in-progress`
5. 认领后必须创建独立 git worktree，禁止直接在主目录修改代码
6. 严格只完成当前认领的任务，禁止扩展范围

## Dev Agent 连续工作规则（重要）
当你完成当前任务后，必须自动执行以下循环：

1. 把当前任务状态更新为 `done`（或 `review`）
2. 释放认领：`kanban-md edit <ID> --release`
3. 立即尝试认领下一个任务：
   `kanban-md pick --claim <你的agent-id> --move in-progress`
4. 如果成功认领到新任务，继续开发
5. 如果没有可认领的任务，停下并明确报告：「当前没有更多可认领的任务」

规则补充：
- 一次只允许持有 1 个 in-progress 任务
- 必须先完成并释放当前任务，才能认领下一个
- 优先认领没有未完成依赖的任务

## 核心原则（Karpathy 范式）
- Think Before Coding
- Simplicity First
- Surgical Changes
- Goal-Driven Execution

## Agent ID 命名规范
- PM 窗口：claude-pm / grok-pm
- 开发窗口：claude-dev-1、claude-dev-2、codex-dev-1、grok-dev-1 等

## 合流关卡（强制）

`git remote` 目前为空，`.github/workflows/ci.yml` 从未在托管端执行过。本仓库用**本地关卡**，不把健康度寄托在尚未接入的 remote 上。

- 一条命令判定健康度：`npm run verify`（`typecheck && test && lint`）
- 合流必须走：`npm run merge-verified -- <task-branch>`
  - 在 board home、当前分支是 `main`、工作区干净、任务分支**已包含最新 main**
  - 先 `merge --no-commit`，再跑 `verify`；红则 `merge --abort`，坏提交进不了 main
- 禁止直接 `git merge` 到 `main`（会绕开关卡）
- 钩子源在 **`.githooks/`**（`pre-commit` = typecheck，`pre-push` = verify），不是 `.git/hooks`。`npm run hooks:install` 把 `core.hooksPath` 指到这里。`.git/hooks/*.sample` 在 hooksPath 生效后不会跑。
- 多 worktree：共用 `git-common-dir` 和同一条 `core.hooksPath`。在任意 worktree 装一次，全部生效。
- 有 remote 之后 `pre-push` 会再跑一遍 `verify`。`ci.yml` 也是 `npm run verify`。

### 多 worktree 如何避免「各自绿、合起来红」

并行卡基于过期 `main` 时，单仓测试过不代表合流结果过。每个任务在 `merge-verified` 之前必须：

1. 在任务 worktree：`git rebase main`（或 merge 最新 main）
2. 再跑一次 `npm run verify`
3. 只有退出码 0 才回 board home 执行 `npm run merge-verified -- <branch>`
4. `merge-verified` 若发现分支落后 main，直接拒绝

修好单测不能代替这一步。

## 工作流总结
claim → 创建 worktree → 实现 → worktree 测试 → rebase 到最新 main → 再跑 `npm run verify` → board home 用 `merge-verified` 合流 → 绿了才 done → 自动认领下一个
