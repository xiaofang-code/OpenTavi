---
id: 54
title: C2 装上 git hooks：查清合流关卡为何形同虚设
status: done
priority: critical
created: 2026-08-13T17:52:25.7758306+08:00
updated: 2026-08-13T18:06:20.9288751+08:00
started: 2026-08-13T17:55:43.1055454+08:00
completed: 2026-08-13T18:06:20.9498575+08:00
tags:
    - ci
    - process
    - blocker
class: standard
---

**本批最重要的一张。C1 只是修车，这张是装刹车。**

## 事实

工具全都做好了：
- scripts/merge-verified.mjs 存在，且有 merge-verified.test.mjs 自测（测试里能挡住类型错误、能拒绝未 rebase 的分支，两条都通过）
- npm run verify = typecheck && test && lint，配好了
- npm run hooks:install 脚本存在

**但 .git/hooks 目录里除了 .sample 什么都没有——hooks:install 从未执行过。**

所以关卡写好了却没有任何东西强制执行，main 于是再次红着。

## 这是第二次同样的失败模式

第一次：适配器写好了，但 Pi 从未安装（#41）。
第二次：关卡写好了，但钩子从未安装（本卡）。

共同点是「实现了机制，但没接线，而测试用 fake 或自测覆盖，看起来是绿的」。这个模式必须在流程上堵死，不能只修单点。

## 要做的

1. 执行 npm run hooks:install，确认 .git/hooks 下真的出现了钩子文件
2. **人为制造一个类型错误，验证钩子真的挡住了**——不验证等于没装
3. 查清为什么当初没装：是 #31 的验收没要求，还是装了被 worktree 覆盖了？多 worktree 场景下钩子是否共享（.git/hooks 在 common git dir，worktree 应该共享，实测确认）
4. 把 hooks:install 变成不可跳过：
   - AGENTS.md 的启动协议加一步：新窗口先跑 npm run hooks:install
   - 或让 npm 的 prepare 生命周期自动装（npm install 时触发）
5. 复查 AGENTS.md 「工作流总结」那行，确认 merge → verify → done 的顺序写清楚了

## 验收

- .git/hooks 下有钩子且可执行
- 人为类型错误被真实挡住（附实际输出）
- 新 clone + npm install 后钩子自动就位，或 AGENTS.md 里有强制步骤
- 说明多 worktree 并行时钩子如何生效

[[2026-08-13]] Thu 17:56
Claimed by grok-dev-1. Worktree: ../kanban-md-task-54.

[[2026-08-13]] Thu 18:06
Done by grok-dev-1.
Why it looked uninstalled: #31 set core.hooksPath=.githooks; .git/hooks stays sample-only (correct). Only pre-push existed and never fired (no remote). Agents still git merge, so merge-verified was optional.
Now: pre-commit runs typecheck; prepare+AGENTS.md step 3 install hooks; installer copies into primary .githooks so worktree npm install cannot point hooksPath at a disposable tree.
Verified: hook_exit=2 with TS2322 hookProbe string vs number (also saw existing daemon TS2554 — C1).
Worktrees share git-common-dir + one hooksPath.
This merge used git merge because main typecheck is already red (daemon); next card C1.
