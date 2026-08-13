# Dogfood 日志（#49 / ADR-003）

规则：每次逃回 Claude / Grok 窗口 / 直接改仓库都要记账。  
五天计数的前提是窗 0（本机 D1–D9 用户路径）能过。过不了就不要假装「第 N 天」。

---

## 2026-08-13 — 窗 0 实测（五天计数未开始）

执行：grok-dev-3。工具：本窗口（Grok CLI），不是 OpenTavi 工作台。  
对照：ADR-003 D1–D12；#48 第二轮验收。

### 今天本来要用它做什么

想用工作台 Chat 问「OpenTavi 是什么」、再用 Agent 在本仓库里改 `docs/notes/dogfood-log.md`。这是 #49 自己的第一张真任务。

### 实际走的用户路径

`createWebHost`（与 Vite `/api` 同一套）：

```
workspaces 1 root null
chat.status 200 events session.started,message.user,error
chat.error no pi-ai provider configured (set OPENAI_API_KEY or ANTHROPIC_API_KEY)
keys false false
```

没有打开浏览器点按钮。HTTP 与 UI 共用 host，足够证明 Chat 发得出去、模型层立刻失败。

### 卡住 / 逃逸

| # | 发生了什么 | 我怎么做的 | 档 |
|---|---|---|---|
| E1 | 默认工作区 `projectRootPath=null`，UI 不能 relink 到本仓库根 | 放弃「让 Agent 改 OpenTavi」 | 阻塞日常 |
| E2 | 无 `OPENAI_API_KEY` / `ANTHROPIC_API_KEY`。Chat HTTP 仍 200，真相在 SSE `error` | 退回本窗口写日志 | 阻塞日常 |
| E3 | 无模型选择，只能 `available[0]` | 没法换渠道重试 | 影响体验 |
| E4 | Agent 默认仍是 demo factory（#48 / #50），不会读盘或真 bash | 没发 Agent 消息 | 阻塞日常 |
| E5 | 这份日志是在 Grok 窗口里写的，不是工作台发起的 | **逃逸** | 阻塞日常 |
| E6 | PWA 仍 `createInProcessPort`（#52），没第二窗口 | 按 ADR「先本机」今天没碰遥控 | 可忍受（今天） |

没有一次改动是「在 OpenTavi 工作台里发起的」。按 ADR-003，**今天不能算五天里的一天**。

### 重点观察（今天只能看到这些）

1. **权限门**：HTTP 路径会挂起 bash（#48 PASS）。还没轮到「烦不烦」，因为根本跑不了真工具。
2. **会话恢复**：工作区/会话 API 能跨 host 重启（#48 PASS）。没在浏览器里刷新验证。
3. **远程**：今天没用。产品页还没接 Daemon。
4. **ACP**：Web 无入口。没切 Codex/OpenCode。
5. **扩展四问**：还没加功能。看板操作仍该是 Skill/MCP，不要做 `@opentavi/kanban`。

### 对照 D1–D12（写日志当日）

| ID | 判 |
|---|---|
| D1 本仓库工作区 | FAIL（root=null，无 relink API/UI） |
| D2 Chat 真模型 | FAIL（无 key → error 事件；HTTP 200 会误导） |
| D3 Agent 读改/命令 | FAIL（#50 未落地） |
| D4 本机批准 | 门在；工具是假的 |
| D5 刷新恢复 | API PASS；UI 未手测 |
| D6 Skill | 接线在，demo factory 不用 |
| D7 MCP | 同上 |
| D8 密钥不进总线 | 未测设置 UI（没有） |
| D9 verify 绿 | #46 后应绿；今天没当产品完成线 |
| D10–D12 遥控 | FAIL（#52） |

### 缺陷开卡

已有：#50 Pi factory、#51 Chat 模型/密钥、#52 PWA HTTP。  
本日新开：工作区 relink 到仓库根（D1）。

### 今天结论

v0.1 **未达标**。窗 0 没过，五天 dogfood 的钟不要拨。下一窗口先让 #50 / #51 / relink 落地，再从「第 1 天」重数。
