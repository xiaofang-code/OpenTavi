# 项目强制规则（Claude Code / Codex / Grok 全部遵守）

## 启动协议（任何新窗口必须先执行）
1. 读取本文件和 CLAUDE.md
2. 读取 **`docs/STATUS.md`** —— 当前世界状态（第几批、main 是绿是红、阻塞、下一步）
3. 扫一眼 **`docs/README.md`** —— 知识库入口，找到你这张卡需要的那一层
4. 运行命令：`kanban-md list --compact`
5. 安装本地关卡：`npm run hooks:install`（`npm install` 的 `prepare` 也会装）
6. 只允许通过以下命令认领任务：
   `kanban-md pick --claim <你的agent-id> --move in-progress`
7. 认领后必须创建独立 git worktree，禁止直接在主目录修改代码
8. 严格只完成当前认领的任务，禁止扩展范围

第 2、3 步是硬要求。`kanban-md list` 只告诉你**要干什么**，不告诉你**现在在哪、为什么这么干**。跳过它们就是每开一个窗口重新丢一次上下文。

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

- 一条命令判定健康度：`npm run verify`（`typecheck && test && lint && arch:check && docs:check`）
- 合流必须走：`npm run merge-verified -- <task-branch>`
  - 在 board home、当前分支是 `main`、工作区干净、任务分支**已包含最新 main**
  - 先 `merge --no-commit`，再跑 `verify`；红则 `merge --abort`，坏提交进不了 main

### 开发循环用 `verify:affected`，合流仍用完整 `verify`

在 worktree 里反复验证时用 `npm run verify:affected`：按 workspace 依赖图算出改动波及的包（**含传递依赖者**），只跑那些包的测试；`scripts/` 与根 `package.json` 没动就跳过工具测试。typecheck / lint / arch:check / docs:check 都很便宜，永远全量。

实测（main @ 2026-08-14）：只碰产品包的卡 **10.9 秒 vs 完整 21 秒**。省下的几乎全是工具测试那 12.2 秒——产品测试全量才 7.7 秒。

**合流关卡不用它。** `merge-verified` 跑完整 `verify`：关卡唯一的职责是 main 保持绿，波及面算错就等于静默放行坏提交。开发循环里算错只是多跑一次。

两条测量教训，别再踩：

- 别在这类脚本里 `npm run` / `npm exec`。Windows 上 `npm run` 光启动 1.2 秒，`npm exec` 还会查 registry——第一版 `verify:affected` 因此跑出 89 秒，比完整 verify 还慢 3.7 倍。直接调 `node_modules/.bin/` 里的二进制。
- 比较耗时前先跑一次暖缓存。`tsc -b` 冷启动 31 秒、热启动 2.8 秒，不暖缓存量出来的对比全是假的。

### 「工作区干净」的确切含义

多 agent 并发时 kanban-md 会不停往 board home 写看板状态且不提交，**board home 几乎永远不干净**。
一个永远过不了的关卡等于没有关卡——大家会绕过它。所以判定收紧到真正的危险面：

| 情况 | 判定 | 为什么 |
|---|---|---|
| 任何**已暂存**改动（含 `kanban/`） | **拒绝** | `merge --no-commit` 之后的 `git commit` 提交整个 index，暂存的东西会被卷进合流提交 |
| `kanban/**` 未暂存 / 未跟踪 | **放行**（打印一行提示） | 不在 index 里，进不了合流提交；真要被 merge 覆盖时 git 自己会拒 |
| 其他路径未暂存 / 未跟踪 | **拒绝** | 代码脏就是代码脏 |

所以：**别的 agent 正在写的看板文件不再挡你合流，你自己 `git add` 过的东西一定挡。**
- 禁止直接 `git merge` 到 `main`（会绕开关卡）
- 钩子源在 **`.githooks/`**（`pre-commit` = typecheck，`pre-push` = verify），不是 `.git/hooks`。`npm run hooks:install` 把 `core.hooksPath` 指到这里。`.git/hooks/*.sample` 在 hooksPath 生效后不会跑。
- 多 worktree：共用 `git-common-dir` 和同一条 `core.hooksPath`。在任意 worktree 装一次，全部生效。
- 有 remote 之后 `pre-push` 会再跑一遍 `verify`。`ci.yml` 也是 `npm run verify`。

### 多 worktree 如何避免「各自绿、合起来红」

并行卡基于过期 `main` 时，单仓测试过不代表合流结果过。每个任务在 `merge-verified` 之前必须：

1. 在任务 worktree：`git rebase main`（或 merge 最新 main）
2. **`npm install`** —— 若 rebase 带进了新的 workspace 包，你的 `node_modules` 里没有它的链接，
   typecheck 会报 `TS2307 Cannot find module '@opentavi/<新包>'`。这不是代码错，是依赖没重装。
   （#62 rebase 上 #59 的 `@opentavi/memory` 时真实踩到。）
3. 再跑一次 `npm run verify`
4. 只有退出码 0 才回 board home 执行 `npm run merge-verified -- <branch>`
5. `merge-verified` 若发现分支落后 main，直接拒绝

修好单测不能代替这一步。

## 提交时机（强制）

任何窗口（PM / 开发）在结束当前动作前，工作区必须干净：**要么提交，要么在任务卡里写明为什么留着、谁来收。**

| 谁 | 何时 commit | 提交什么 |
|---|---|---|
| 开发 | worktree 内实现绿了之后、`merge-verified` 之前 | 本卡代码 / 测试 / 文档 |
| 开发 | 合流成功、状态改为 done 之后 | **仅**本卡的 `kanban/tasks/<id>.md` + `kanban/activity.jsonl` |
| PM | 写完 ADR / 架构笔记 / 开卡之后立刻 | `docs/` 与看板文件。禁止把文档只留在工作区 |

- 文档（`docs/**`、`AGENTS.md`、`CLAUDE.md`）与代码一样进 git。新 clone 必须能读到。
- 不要提交别人的 in-progress 任务卡正文（除非只是 `activity.jsonl` 里自己的认领记录）。
- 与 #36 对齐：`.agents/.claude/.cursor/.grok/.specify` 是团队资产，要提交；`.trinity/`、`node_modules/`、`dist/`、`.env`、`kanban/.lock` 不提交。

## Worktree 位置与回收（强制）

**位置**：全部收在 `../.opentavi-wt/` 一个目录下，不许平铺到仓库的兄弟目录。

```bash
git worktree add ../.opentavi-wt/<ID>-<kebab-slug> -b task/<ID>-<kebab-slug>
```

`../.opentavi-wt/` 在仓库外，不需要 `.gitignore`。旧约定 `../kanban-md-task-<ID>` 作废——那个名字来自 skill 的通用默认值，跟本项目无关，还会跟同级的其他仓库混在一起。

**回收是强制的，不是可选的。** 合流成功后 `npm run merge-verified` 会自动回收本卡 worktree 与分支。手工清理用：

```bash
npm run wt:prune          # 清掉所有已合流 / 未注册的残骸
```

背景：截至 2026-08-13 曾累积 27 个残骸目录。`git worktree remove --force` 只管 git 跟踪的文件，`node_modules/` 是 untracked，Windows 下还带符号链接和占用，删不掉——git 注销了 worktree，目录留在盘上，其中三个各带 2.5 万文件。**所以回收必须先删目录再 `git worktree prune`，且必须自动化。**

## 知识沉淀（文档交付，强制）

任务卡**不是**知识库。卡有生命周期会死（backlog→done→archived），知识没有。写在 done 卡里的设计推理等于扔掉。

四层知识与各自的归属见 [`docs/README.md`](docs/README.md)。三条硬约束：

1. **开卡时声明产出**。任务卡正文必须有 `## 交付` 段，列出这张卡要新建 / 修改哪些 `docs/**` 文件。确实不产出文档就写一行 `交付：无文档产出` 并给理由（纯 bug 修复、纯依赖升级通常属于此类）。
2. **done 之前搬运**。卡里的设计推理、权衡、被否决的方案，在改状态为 `done` 之前必须搬进对应的 `docs/**`，卡里只留一句结论 + 文档链接。**搬运，不是复制**——卡要变薄。
3. **往契约里加东西必须走 ADR**。新模块、改接口、改依赖方向，先改 `docs/adr/002-modules.md` 或开新 ADR，再写代码。直接写代码加模块 = 契约失效。

## 依赖方向（强制，机器判定）

ADR-002 的「禁止反向」和 architecture.md 的四条不变量**曾经是纯散文**。2026-08-14 实测：让内核 `event-bus` import 控制面 `daemon`，typecheck 与 lint 全绿放行——npm workspaces 把所有包提升进根 `node_modules`，`import "@opentavi/x"` 从任何位置都解析得到，package.json 声明与否无关。

现在由 `npm run arch:check` 守着（已并入 `verify`）：

- 允许的边**逐条抄自 ADR-002 各模块的「依赖：」行**与 ADR-004，写在 `scripts/arch-model.mjs`，每条都注了出处
- **要改依赖方向，改 ADR，不要改 `arch-model.mjs`**。改模型不改 ADR 就是「直接写代码加模块 = 契约失效」
- 反向边只允许 `import type`，且必须在 `TYPE_ONLY_EXCEPTIONS` 里登记理由；升级成值 import 会红
- 新建 package 若没在模型里登记会红——新包不能悄悄逃过约束
- 组装根（`apps/web/src/host.ts`）豁免：它的职责就是把各层接起来。豁免名单要保持极短，它是墙上唯一的洞

`npm run arch:check -- --graph` 打印当前依赖图，不做判定。

架构腐烂和文档腐烂不同：文档几小时就看得见，架构几个月后才显形，且基本不可逆。

### 知识沉淀这三条里哪些是机器守着的

规则写在文档里没人守就会烂——#62 立完规矩，知识库在几小时内就丢了一整份 ADR。所以能判的都交给 `npm run docs:check`（已并入 `verify`，红了合不了流）：

| 检查 | 守住什么 |
|---|---|
| `docs/**/*.md` 每份都在 `docs/README.md` 登记 | 新文档不会成为孤儿，新窗口找得到 |
| `packages/*` `apps/*` 与根 README 表**双向**一致 | 建了包不登记、表里列了不存在的包，都红 |
| ADR 写了 `- 修订：ADR-00X`，X 那份必须回指 | 只读旧 ADR 不会得到过时契约（ADR-002 就出过这个问题） |
| 相对链接不许断（含 README.md / AGENTS.md） | 入口不会指向不存在的文件 |
| STATUS 有日期、有 board 标记块、引用的 sha 真实存在 | STATUS 记的是这个世界，不是别的世界 |

**故意不做成红的**：STATUS 过期只 warn，`--strict` 才升级。按日期判红会让仓库在无人改动的情况下某天自己变红——那是合流关卡里的定时炸弹，和 flaky 测试同类。过期天数还是拿**最后一次提交的日期**比，不是墙上时钟，所以没人动的仓库不会自己烂掉。

机器判不了的仍然靠人：推理搬没搬、ADR 该不该开、文档写得对不对。

`merge-verified` 会检查：分支动了 `packages/**` 或 `apps/**` 但没动 `docs/**` → 打印警告，**不阻断合流**。不做交互式确认（merge-verified 在无人值守的 agent 窗口里跑，提示会挂死），也暂不硬拒（会把已经绿的活儿卡住）。看到警告就回头对照上面三条，别当没看见。

**合流后更新 `docs/STATUS.md`**：阶段 / 健康度 / 下一步三段由合流者维护；board 块跑 `npm run status:board` 自动重写，不要手改。

## 工作流总结
读 STATUS → claim → 建 worktree（`../.opentavi-wt/<ID>-<slug>`）→ 实现 → worktree 内 commit → 测试 → rebase 到最新 main → 再跑 `npm run verify` → board home 用 `merge-verified` 合流（自动回收 worktree）→ **知识搬进 docs/** → 更新 STATUS → 提交本卡看板改动 → 绿了才 done → 自动认领下一个
