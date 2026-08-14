# 当前状态

> **新窗口第一读。** 这份文件回答「现在在哪」，不回答「为什么这么设计」——那些在 [`docs/README.md`](./README.md) 指的四层知识里。
>
> **谁维护**：每次 `npm run merge-verified` 成功后，合流者更新「阶段 / 健康度 / 下一步」三段。下方 board 块由 `kanban-md context --write-to docs/STATUS.md` 自动重写，**不要手改**。

- 最后更新：2026-08-14
- 更新者：grok-dev-2（#76 签名骨架）

---

## 阶段

**阶段 0–3 的原始批次（#29–#48）已全部 done。** C / D 系列也已收口。现在在 **E 系列**——应用真的能启动，以及桌面壳。

| 批次 | 内容 | 状态 |
|---|---|---|
| 0 止血 | #29 typecheck / #30 lint / #31 CI 关卡 | done |
| 1 真实底座 | #41 Pi / #32 ACP / #33 Chat | done |
| 2 还债 | #34 双实现收敛 / #37 remote package / #35 spike / #36 卫生 | done |
| 3 验收 | #38 阶段2 / #39 阶段3 | done |
| 4 定义完成 | #40 ADR-003 | done |
| **C 缺口** | #54 hooks · #55 提交纪律 · #56 修 main · #57 精华对照 · #58 Pi Extension · #59 Memory · #60 密钥落盘 · #61 ACP 投影 | done |
| **D 工作流** | #62 知识库/STATUS/worktree 回收 · #63 scripts lint · #64 docs:check · #65 arch:check · #66 关卡提速 · #67 CI 就绪 | done |
| **E 启动 / 桌面** | #68 Vite · #69 smoke · #70 bin · #71 ADR-005 · #72 Electron 壳 | **F1–F3** 已落地。**F4** 骨架已合（entitlements / binaries / 有 secrets 才签），公证等 Apple 账号 |

批次划分与依赖图见 [`architecture.md` §5](./architecture.md)。C 系列是 dogfooding 的产物，不在原图里。

## 健康度

一条命令判定：`npm run verify`（= `typecheck && test && lint && arch:check && docs:check && smoke:web`）。worktree 内开发循环用 `npm run verify:affected`（约省一半），**合流仍走完整 verify**。

| 项 | 状态 | 备注 |
|---|---|---|
| `npm run verify` on main | **绿** | 2026-08-14 实测于 `1f5f4c2`，217 tests / 216 pass / 0 fail |
| **托管 CI** | **绿** | 2026-08-14 **首次全绿**于 `1f5f4c2`。六阶段独立 step；失败原文经 `scripts/ci-run.mjs` 写进 annotation（日志端点对匿名 403，annotations 公开可读） |
| `npm run desktop` | **绿** | #72：Electron 主进程 spawn 系统 `node` 跑 #70 host；渲染进程只加载 127.0.0.1。`npm run desktop:pack` 产出未签名 NSIS（约 92MB） |
| `npm start` | **绿** | #70：`opentavi` bin → createWebHost :8787 + `apps/web/ui`。实测 GET / 与 /api/workspaces 200 |
| `npm run dev:web` | **绿** | #68：Vite 经 `apps/web/scripts/vite.mjs`（`node --import tsx`）加载。实测 `GET /` 与 `GET /api/workspaces` 200 |
| 启动机器判定 | **绿** | #69：`verify` 末尾 `smoke:web`（createWebHost port 0 + tsx resolve event-bus） |
| git remote | **有** | `origin` = `github.com/xiaofang-code/OpenTavi.git`（**公开仓库**）。ADR-005 已按此修订（#74）。`pre-push` 钩子会先跑完整 verify，推不出红的 main |
| 合流关卡 | 本地 `npm run merge-verified` | #54 装了 `.githooks/pre-commit`；#62 修好了并发下永远过不了的干净判定 |
| worktree 回收 | 自动（#62） | 合流即回收；手工 `npm run wt:prune` |
| 架构依赖方向 | 机器守着（#65） | `npm run arch:check`：ADR-002/004 声明的边逐条抄进 `scripts/arch-model.mjs`；反向边只允许 import type 且须登记；新包不登记会红 |
| 知识库一致性 | 机器守着（#64） | `npm run docs:check` 已并入 verify：索引登记 / 包表双向 / ADR 反向链 / 断链 / STATUS 自身 |
| Pi 真实接入 | 已接（#41） | `PI_TO_BUS` 事件名映射曾是最大风险点 |
| pi-ai 密钥 | 已落盘（#60） | |
| `scripts/**` lint | **绿** | #63 已纳入 biome |
| 启动无机器判定 | **已补** | #69 `smoke:web` 已并入 verify。人为改坏 event-bus exports 会红 |

## 阻塞

- **#49 B4 dogfooding** —— 卡面上的阻塞理由（「main typecheck 红」「密钥未落盘」）**都已过期**：#56 修完 main，#60 落了密钥。剩下的真阻塞只有一条：五天需要真实日历天数，压不动。Day 0 记录在 [`notes/dogfood-log.md`](./notes/dogfood-log.md)。**下一个窗口应当重开 #49。**

## 下一步

1. **用户**：Apple 开发者账号下来后，把五个 secret 填进 `xiaofang-code/OpenTavi`（见 `docs/notes/release.md`），再 `git push origin v*`
2. **#76 余下**：干净 Mac 上 `spctl -a -vvv` + 双击不报「已损坏」之后才能标 done
3. **#49 dogfooding** —— 只剩真实日历天数；不要标 done

### 规模化评审（2026-08-14）的结论

按「能不能支撑大项目」评了一轮。**当前形态（一人 + 几个 agent + 一台机器 + 中等规模）是站得住的**，D5–D7 补掉了两个真缺口。还差的三样：

| 缺口 | 状态 |
|---|---|
| 架构约束零执行 | **已补**（#65 arch:check）。实证过：补之前内核 import 控制面 typecheck+lint 全绿 |
| 关卡串行且成本花错地方 | **部分补**（#66）。开发循环省一半；关卡本身仍是全量，吞吐上限 = 1/verify，这是刻意的 |
| 无远端 = 无 CI / 无 review / 无备份 | **已补 remote**（`xiaofang-code/OpenTavi`）。Actions 矩阵见 F3；agent 仍不擅自 push。关卡只判「绿」不判「对」，#41 的教训是绿≠对 |

产品侧另有一条：ADR-003 的 D1–D12 用户路径**没有任何自动化验证**，只有两个不用 fake 的集成测试（`pi.integration.test.ts`、`host.test.ts`）与一个手工 acceptance 脚本。这是 #49 的事。

未开卡但记着的债（#62 审计出来的，都不阻塞）：三张卡文件名丢了 slug（`001-.md` `028-3.md` `055-c3.md`）；五张 done 卡的设计推理没搬进 docs（`031` `041` `046` `054` `059`）；根目录 18K 的 `agent-workbench-foundation-guide.md` 无人认领且部分已过时；`architecture-notes.md` 缺「已被取代」抬头。

## 已知结构性风险

摘自 [`architecture.md` §7](./architecture.md)，这几条会反复咬人：

- **测试可以绕过真实依赖** —— 「形状 done、功能没 done」在 #41 上已经发生过一次（fake factory 让测试全绿而总线一个事件都没有）。每个外部集成点必须有一个不用 fake 的端到端测试。
- **多 worktree 各自绿、合起来红** —— 只能靠合流前 rebase + 复验，单测修好不能代替。
- **release 流水线已写、尚未打 tag 实证** —— `.github/workflows/release.yml` 对标 Proma 三 job；要等 #72 合入且用户 `git push origin v*`。agent 不擅自 push。
- **别在 board home 留未收尾的 git 操作** —— #62 期间我在 board home 手工跑了 `git merge --no-commit` 去查问题、没及时 abort，另一个 agent 的 `chore(board)` 提交把整个暂存的 merge 卷了进去，**绕过了 verify 关卡**（事后查证 main 恰好是绿的）。board home 是共享工作区，任何时刻的 index 都可能被别人提交。要查东西请在 worktree 里查。
- **别把易挂的测试放进合流关卡** —— 合流关卡会跑全套测试，关卡里的 flaky 测试等于随机封锁所有 agent。判定逻辑抽成纯函数单测（见 `scripts/merge-gate.mjs`、`scripts/docs-check.mjs`），集成测试只断言 git 结果，不断言 stdout。同理，关卡里不放**时间触发**的判定——那会让仓库在无人改动的情况下某天自己变红（所以 docs:check 的过期检查只 warn，且比的是最后提交日期而非墙上时钟）。
- **本地绿 ≠ CI 绿** —— remote 接上后 CI 首次执行连红三次，本地怎么跑都是绿的。三层原因叠在一起：fixture 依赖开发机的 git 身份（runner 没有）、`hostNodePath` 用宿主平台的路径分隔符（`platform` 参数形同虚设）、以及**看不见失败原因**（Actions 日志对匿名 403）。教训：跨平台函数的每一处路径决策都必须跟随它被告知的平台；以及排障能力本身要先建好——#78 拆阶段、#79 写 annotation 之后才第一次看见真正的报错。
- **写进文档的规则没人守就会烂** —— #62 立完知识库规矩，几小时内索引就丢了一整份 ADR、ADR-002 与修订它的 ADR-004 之间反向链缺失、README 包表落后四个包。能判的必须变成命令（#64 的 `docs:check`），判不了的（推理搬没搬、ADR 该不该开）才靠人。

---

<!-- 下面整块由 `npm run status:board` 重写（board home 里跑）。不要手改，改了会被覆盖。 -->

<!-- BEGIN kanban-md context -->
## Board: OpenTavi

**79 tasks** | 1 active | 2 blocked | 0 overdue

### Blocked

- **#49** B4 dogfooding：用 OpenTavi 开发 OpenTavi 五天 (high) — 先做 E 系列：应用当前启动即崩（#68），dogfooding 五天会全是「回去用别的工具」。等 #68/#69/#70 落地、能真实启动后重开。
- **#76** F4 macOS 签名与公证：等 Apple 开发者账号 (high) — Waiting on user: Apple developer account + 5 GitHub secrets (MAC_CERTS, MAC_CERTS_PASSWORD, APPLE_ID, APPLE_APP_SPECIFIC_PASSWORD, APPLE_TEAM_ID), then tag a release and verify on a clean Mac (spctl -a -vvv).
<!-- END kanban-md context -->
