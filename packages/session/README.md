# @opentavi/session

会话生命周期 + JSONL 持久化。不选下一步 Action。Chat 与 Agent 分文件、事件模型合一。

布局（`configDir` 默认 `~/.opentavi`）：

- `sessions.json` — 轻量索引
- `sessions/{id}.jsonl` — 每会话一条 durable `BusEvent`（不写 `message.delta`）

`resume(id)` 读 JSONL、`hydrate` 进 EventBus，再发 `session.started`（`reason=resume`）。验收：新进程用同一 `configDir` 按 id `get` / `resume`。

**依赖方向：** → event-bus、workspace。被 UI / runtime / chat / acp-client 使用。
