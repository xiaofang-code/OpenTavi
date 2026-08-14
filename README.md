# OpenTavi

本地优先的 Agent 工作台与 Runtime 底座：对话 / 工作区 / Skills / MCP，以及可插拔的 Agent 循环、权限与远程控制面。

## 从哪读起

| 你是 | 读这个 |
|---|---|
| 刚打开一个新窗口（Claude / Codex / Grok） | [`AGENTS.md`](./AGENTS.md) → [`docs/STATUS.md`](./docs/STATUS.md) → [`docs/README.md`](./docs/README.md) |
| 想知道现在做到哪了 | [`docs/STATUS.md`](./docs/STATUS.md) |
| 想理解为什么这么设计 | [`docs/README.md`](./docs/README.md)（知识库入口） |
| 想动代码 | [`docs/adr/002-modules.md`](./docs/adr/002-modules.md) 契约 + [`docs/architecture.md`](./docs/architecture.md) 落地路径 |

## 启动（普通用户）

需要 Node ≥ 22.19。先装依赖并打前端包，再起独立进程（不再只活在 `vite dev` 里）：

```bash
npm install
npm run build -w @opentavi/web
npm start
```

默认听 `http://127.0.0.1:8787`。浏览器打开这个地址即可建会话、发消息、点权限。

| 方式 | 作用 |
|---|---|
| `npm start` | 启动 `createWebHost`，并 serve `apps/web/ui`（Vite 产物） |
| `--port 9000` / `OPENTAVI_PORT` | 换端口。端口被占用时**退出**，不会悄悄换一个 |
| `--open` / `OPENTAVI_OPEN=1` | 启动后打开系统浏览器 |
| `--home <dir>` / `OPENTAVI_HOME` | 数据目录，默认 `~/.opentavi` |
| Ctrl+C | 关掉 host |

开发循环仍用 `npm run dev:web`（Vite + 热更新）。桌面壳：

```bash
npm run build -w @opentavi/web
npm run desktop
```

关窗即退，不常驻托盘。未签名 Windows 包：`npm run desktop:pack`。

## 桌面安装包

从 [GitHub Releases](https://github.com/xiaofang-code/OpenTavi/releases) 下载（打 `v*` tag 后由 [Release 流水线](docs/notes/release.md) 上传）。

- **Windows x64**：第一期**不签名**（对标 Proma）。SmartScreen 会显示「Windows 已保护你的电脑」→ 点「更多信息」→「仍要运行」。这是预期行为，不是安装失败。
- **macOS**：未公证包会被 Gatekeeper 判成「已损坏」，普通用户等 Apple 账号下来（F4）再发。CI 可以先出未签名包给开发自用。

## 开发

模块边界见 [docs/adr/002-modules.md](docs/adr/002-modules.md)（不要按建设手册 §5 的旧骨架理解目录）。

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
| `apps/desktop` | Electron 壳：主进程 spawn host（#72），打包清单见 #73 | 产品 |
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
