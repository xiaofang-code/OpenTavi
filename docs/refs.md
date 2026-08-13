# 参考仓库（本地对照源码）

实现时对照读源码，**不要把这些仓库放进 OpenTavi 树里**。

## 位置

```
Documents/roy/
  OpenTavi/          ← 本仓库
  opentavi-refs/     ← 参考克隆（git 忽略、不进版本库）
    pi/
    Proma/
    agent-client-protocol/
    OpenHands/
    happy/
```

一条命令拉齐 **P0** 五个仓库（浅克隆 `--depth 50`，已存在则 `git pull --ff-only`）：

```bash
npm run refs:clone
# 或
node scripts/clone-refs.mjs
.\scripts\clone-refs.ps1
```

加 `--p1` / `--p2` / `--all` 才拉后面两档。`--dry-run` 只打印动作。

新窗口先读本页，再到 `../opentavi-refs/<name>` 打开对应仓库。不要用仓库内 Grep 搜它们。

## 读什么

| 档 | 目录 | 许可 | 读它干什么 |
|---|---|---|---|
| P0 | `pi/` | MIT | 我们直接依赖。`pi-ai` / `pi-agent-core` / `pi-coding-agent`；AgentEvent 名是 `PI_TO_BUS` 的真相源 |
| P0 | `Proma/` | AGPL-3.0 | 工作区、Chat/Agent 分离、`~/.proma` 布局、主进程拆分。借鉴必须留 attribution，见 [licensing.md](./licensing.md) |
| P0 | `agent-client-protocol/` | Apache-2.0 | ACP 规范 + 官方 TS SDK。对照 `packages/acp-client` |
| P0 | `OpenHands/` | MIT | Agent / Runtime / State；EventStream 形状对照 `packages/event-bus` |
| P0 | `happy/` | MIT | daemon、配对、密文中继、远程批准、推送时机 |
| P1 | `opencode/` | MIT | 多 Provider、Skills。必须是 `anomalyco/opencode`，不是已归档的 Go 版 |
| P1 | `codex/` | Apache-2.0 | 沙箱与权限升级边界 |
| P1 | `modelcontextprotocol/` | — | 规范仓库，对照 2026-07-28 |
| P2 | `happier/` | MIT | 多客户端、可自托管 |
| P2 | `eigent/` | Apache-2.0 | Electron 多 Agent 桌面形态 |

阶段 0 笔记仍在 `docs/notes/`（`pi.md`、`proma.md`、`openhands.md`、`happy.md`、`acp.md`）。本地克隆用来核对实现细节，不替代那些笔记。

## 许可红线

- **`saltbo/agent-kanban` 不要 clone。** FSL-1.1-ALv2，与本仓库 AGPL-3.0 不兼容。脚本里写了黑名单。需要时看网页，只许读产品形态，禁止把任何代码合入本树。
- Proma 与本仓库同为 AGPL-3.0：可以读、可以借鉴，复制或派生必须在文件头 / NOTICE 标明来源。
- MIT / Apache-2.0 可参考并合入，保留上游版权声明。

克隆故意放在仓库外面，避免：（1）FSL 代码被误提交；（2）OpenHands / OpenCode 体量污染本仓 Grep。`.gitignore` 也挡了误放在仓库根下的 `opentavi-refs/`。
