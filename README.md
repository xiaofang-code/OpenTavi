# OpenTavi

本地优先的 Agent 工作台与 Runtime 底座：对话 / 工作区 / Skills / MCP，以及可插拔的 Agent 循环、权限与远程控制面。

## 从哪读起

| 你是 | 读这个 |
|---|---|
| 刚打开一个新窗口（Claude / Codex / Grok） | [`AGENTS.md`](./AGENTS.md) → [`docs/STATUS.md`](./docs/STATUS.md) → [`docs/README.md`](./docs/README.md) |
| 想知道现在做到哪了 | [`docs/STATUS.md`](./docs/STATUS.md) |
| 想理解为什么这么设计 | [`docs/README.md`](./docs/README.md)（知识库入口） |
| 想动代码 | [`docs/adr/002-modules.md`](./docs/adr/002-modules.md) 契约 + [`docs/architecture.md`](./docs/architecture.md) 落地路径 |

## 开发

需要 Node ≥ 22.19。模块边界见 [docs/adr/002-modules.md](docs/adr/002-modules.md)（不要按建设手册 §5 的旧骨架理解目录）。

```bash
npm install
npm run build
npm run typecheck
npm test
npm run lint
npm run dev:web
```

源码行尾是 **LF**（`.gitattributes` `* text=auto eol=lf` + Biome `formatter.lineEnding=lf`）。`.gitattributes` 覆盖 `core.autocrlf`，Windows checkout 不会再被转成 CRLF 把 `npm run lint` 打红。

| 路径 | 职责 | 层 |
|------|------|----|
| `apps/web` | 工作台 UI | 产品 |
| `apps/pwa` | 远程控制面（连 daemon 的 HTTP 远程口） | 控制面 |
| `packages/event-bus` | 会话事件总线，seq 单调 · 可订阅 · 可按 offset 续订 | 内核 |
| `packages/permission` | 权限门 | 内核 |
| `packages/workspace` | 工作区：项目根 / skills / mcp.json / AGENTS.md | 编排 |
| `packages/session` | 会话 JSONL 持久化与恢复 | 编排 |
| `packages/memory` | 每工作区 MEMORY.md + 脱敏写入（ADR-004） | 编排 |
| `packages/runtime` | Pi 适配 + Skills / Extensions 目录 | 执行 |
| `packages/mcp-host` | MCP 2026-07-28 client | 执行 |
| `packages/acp-client` | ACP v1 Client | 执行 |
| `packages/chat` | 无副作用问答 | 执行 |
| `packages/daemon` | 本机常驻、会话登记、127.0.0.1 控制口 | 控制面 |
| `packages/pairing` | 设备配对：QR / 一次性 token 状态机 | 控制面 |
| `packages/bridge` | 密文信封收发，relay 读不到 payload | 控制面 |
| `packages/push` | 完成 / 卡住 / 要决策三类推送 | 控制面 |

分层全貌与依赖方向见 [docs/architecture.md](docs/architecture.md)，模块契约以 [docs/adr/002-modules.md](docs/adr/002-modules.md) 与 [docs/adr/004-memory.md](docs/adr/004-memory.md) 为准。

这张表由 `npm run docs:check` 守着：新建包却没登记，或表里列了不存在的包，都会红。

看板永远在仓库根 `kanban/`。代码改动在任务 worktree，`kanban-md` 只在 board home 跑。任务 worktree 全部落在仓库外的 `../.opentavi-wt/<ID>-<slug>/`，合流后由 `merge-verified` 自动回收；手工清理用 `npm run wt:prune`。

参考源码克隆在仓库外面 `../opentavi-refs/`（`npm run refs:clone`）。读什么、许可红线见 [docs/refs.md](docs/refs.md)。

## 许可证

OpenTavi 以 [GNU Affero General Public License v3.0（AGPL-3.0）](./LICENSE) 授权，完整条款见仓库根目录 `LICENSE`。

合规要点（含 AGPL §13 网络条款、第三方协议兼容性、闭源商业化约束）见 [docs/licensing.md](./docs/licensing.md)。
