# 当前状态

> **新窗口第一读。** 这份文件回答「现在在哪」，不回答「为什么这么设计」——那些在 [`docs/README.md`](./README.md) 指的四层知识里。
>
> **谁维护**：每次 `npm run merge-verified` 成功后，合流者更新「阶段 / 健康度 / 下一步」三段。下方 board 块由 `kanban-md context --write-to docs/STATUS.md` 自动重写，**不要手改**。

- 最后更新：2026-08-13
- 更新者：claude-dev-1（#62）

---

## 阶段

**阶段 0–3 的原始批次（#29–#48）已全部 done。** 现在在 **C 系列**——dogfooding（#49）实测撞出来的缺口修补，以及 **D 系列**——工作流本身的债。

| 批次 | 内容 | 状态 |
|---|---|---|
| 0 止血 | #29 typecheck / #30 lint / #31 CI 关卡 | done |
| 1 真实底座 | #41 Pi / #32 ACP / #33 Chat | done |
| 2 还债 | #34 双实现收敛 / #37 remote package / #35 spike / #36 卫生 | done |
| 3 验收 | #38 阶段2 / #39 阶段3 | done |
| 4 定义完成 | #40 ADR-003 | done |
| **C 缺口** | #54 hooks · #55 提交纪律 · #56 修 main · #57 精华对照 · #58 Pi Extension · #59 Memory · #60/#61 · #62 | 进行中 |

批次划分与依赖图见 [`architecture.md` §5](./architecture.md)。C 系列是 dogfooding 的产物，不在原图里。

## 健康度

一条命令判定：`npm run verify`（= `typecheck && test && lint`）。

| 项 | 状态 | 备注 |
|---|---|---|
| `npm run verify` on main | **绿** | 2026-08-13 实测于 `3a9582a`，exit 0 |
| git remote | **无** | `.github/workflows/ci.yml` 从未在托管端执行过 |
| 合流关卡 | 本地 `npm run merge-verified` | #54 已装 `.githooks/pre-commit`，红 typecheck 挡提交 |
| Pi 真实接入 | 已接（#41） | `PI_TO_BUS` 事件名映射曾是最大风险点 |
| pi-ai 密钥 | 未落盘（#60 处理中） | Chat 会立刻报 `no pi-ai provider configured` |

## 阻塞

- **#49 B4 dogfooding** —— 卡面上的阻塞理由（「main typecheck 红」）**已过期**：#56 修完后 `verify` 在 `3a9582a` 上是绿的。剩下的真阻塞只有两条：pi-ai 密钥未落盘（#60），以及五天需要真实日历天数、压不动。Day 0 记录在 [`notes/dogfood-log.md`](./notes/dogfood-log.md)。

## 下一步

1. C 系列跑完（#58 Pi Extension、#59 Memory ADR、#60 密钥落盘、#61、#62 本卡）
2. #59 要先补 ADR 再写代码——Memory 是 ADR-002 的规划遗漏，不是有意排除
3. C 绿了重开 #49，五天 dogfooding 计数才算真正开始

## 已知结构性风险

摘自 [`architecture.md` §7](./architecture.md)，这几条会反复咬人：

- **测试可以绕过真实依赖** —— 「形状 done、功能没 done」在 #41 上已经发生过一次（fake factory 让测试全绿而总线一个事件都没有）。每个外部集成点必须有一个不用 fake 的端到端测试。
- **多 worktree 各自绿、合起来红** —— 只能靠合流前 rebase + 复验，单测修好不能代替。
- **无 git remote** —— CI 永远不跑，健康度全靠本地关卡。

---

<!-- 下面整块由 `npm run status:board` 重写（board home 里跑）。不要手改，改了会被覆盖。 -->

<!-- BEGIN kanban-md context -->
## Board: OpenTavi

**61 tasks** | 4 active | 1 blocked | 0 overdue

### In Progress

- **#58** C5 接入 Pi Extension 机制补齐扩展点 (high)
- **#60** C7 本机设置落盘 pi-ai 密钥与模型目录 (high)
- **#61** C8 投影其余 ACP session/update 并把工作区 MCP 交给外部 Agent (high)
- **#62** D2 知识库与上下文恢复：docs 入口 + STATUS + worktree 约定 (high)

### Blocked

- **#49** B4 dogfooding：用 OpenTavi 开发 OpenTavi 五天 (high) — 阻塞两项：(1) main 当前 typecheck 红（daemon/src/index.ts:124），dogfooding 不能在红的 main 上起步；(2) 需要真实日历天数 1-5，无法压缩。Day 0 记录已在 docs/notes/dogfood-log.md。等 C1/C2 绿了再重开。
<!-- END kanban-md context -->
