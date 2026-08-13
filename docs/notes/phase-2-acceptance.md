# 阶段 2 验收记录（A10 / #38）

日期：2026-08-13。执行者：grok-dev-3。  
对照：建设手册 §3 阶段 2 六条 + ADR-002 补充两条。  
方法：走用户/产品路径（Web 壳、库对外 API、ACP stdio fixture）。**单测只当旁证，不当通过依据。**  
本卡只记录，不修。缺口另开卡。

环境：Windows，`main` 含 Pi 0.84.1。`npm run dev:web` 可启动 Vite。

---

## 1. 多模型对话可用

**结果：失败**

实际路径：`apps/web` 发送走 `sendToPlaceholderRuntime`（本地 echo），不调用 `pi-ai`，也没有第二家 / 兼容端点选择器。

```
apps/web/src/main.ts → sendToPlaceholderRuntime(bus, sessionId, text)
apps/web/src/placeholder-runtime.ts → 写死 echo，无 model / provider
```

`@opentavi/chat` 需要注入 `ChatStream`。生产注释写「wire pi-ai.stream」，仓库里没有接上任何真实 provider。

未见：模型下拉、API key 设置、两家渠道。

## 2. Agent 能读改文件、执行命令

**结果：失败（用户路径） / 旁证通过（适配器）**

用户路径：Web 仍是占位 Runtime，不会碰磁盘或 bash。

旁证（#41）：`packages/runtime/src/pi.integration.test.ts` 用真实 `createAgentSession` + 脚本化 stream，`read` 工具会走到 Pi 循环；`policy=never` 时 `bash` 被权限门拦住。这不是完整用户路径。

未见：Web 选工作区根目录后让 Pi 改那个目录里的文件。

## 3. 能加载 Skill、调用 MCP

**结果：失败（用户路径）**

- Skills：`createSkillsDirs` 会列出工作区 `skills/`，RuntimeAdapter 可把路径交给 Pi `DefaultResourceLoader.additionalSkillPaths`。Web 未调用。
- MCP：`@opentavi/mcp-host` 能把 2026-07-28 server 映成 `PiCustomTool`。Web / `createPiSessionFactory` **没有**把 customTools 交给 `createAgentSession`。

用户在 Web 里无法加载 Skill 或点一个 MCP 工具。

## 4. 会话可恢复，工作区可切换

**结果：部分**

| 层 | 实测 |
|---|---|
| `@opentavi/workspace` | API 可建工作区、读 `skills/` / `mcp.json` / `AGENTS.md`、报告根丢失 |
| `@opentavi/session` | JSONL 索引 + hydrate EventBus |
| Web | 两个硬编码 stub（`ws-demo` / `ws-notes`），内存 `Map`，刷新即丢，不读 `~/.opentavi` |

工作区切换在 UI 上能点，但是假数据。恢复会话没有入口。

## 5. 权限请求可被拦截并等待确认（本机 UI）

**结果：失败（真实门） / 部分（占位按钮）**

Web 有「请求占位批准 / 批准 / 拒绝」，直接 `bus.publish(permission.*)`，**不经过** `createPermissionGate`。没有超时、没有 ConfirmRisky、没有挂起 `beforeToolCall`。

真实门只挂在 RuntimeAdapter 上，而 Web 没用 Adapter。

## 6. 会话消息/工具状态可被外部订阅

**结果：通过（进程内）**

Web 用 `bus.subscribe(sessionId, 0, …)` 把事件画到右侧 Event stream。发一条占位消息后能看到 `message.user` / `tool.started` / `message.agent`。

阶段 2 不要求 Daemon/WS。进程内订阅成立。远程续订是阶段 3。

## 7. ACP 至少一个外部 Agent 端到端（ADR-002）

**结果：通过（stdio fixture，非市面 CLI）**

`createAcpClient` + `packages/acp-client/src/fixture-agent.mjs`：

```
npx tsx --test packages/acp-client/src/index.test.ts
# stdio fixture prompt → tool → allow → output  PASS
# stdio fixture permission deny fails the tool  PASS
```

这是真的 spawn 子进程、stdio ACP v1、权限门。不是 Claude/Codex/OpenCode。Web 没有 ACP 入口。

## 8. Chat 与 Agent 分离，Chat 不经权限门

**结果：库层通过 / 产品层失败**

- `createChatPath` 对 `kind !== "chat"` 抛错；自己不 import PermissionGate。
- Web 只有一条占位 Agent 路径，没有 Chat 模式开关。

---

## 总表

| # | 标准 | 结论 |
|---|---|---|
| 1 | 多模型对话 | 失败 |
| 2 | Agent 读改文件 / 命令 | 失败（用户路径） |
| 3 | Skill + MCP | 失败（用户路径） |
| 4 | 会话恢复 + 工作区切换 | 部分 |
| 5 | 本机权限确认 | 失败（未接门） |
| 6 | 事件可订阅 | 通过（进程内） |
| 7 | ACP e2e | 通过（fixture） |
| 8 | Chat / Agent 分离 | 部分 |

阶段 2 **不能**标整体验收通过。阻塞项：Web 仍接占位 Runtime，Pi / Chat / Workspace / Gate / MCP 没有接到同一用户路径。
