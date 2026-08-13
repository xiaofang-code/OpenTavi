# @opentavi/chat

无工作区副作用的问答。`createChatPath({ stream })` 把 `pi-ai.stream` / `streamSimple` 映到 EventBus `message.*`。不经权限门 / Skills / MCP。不阻塞 Agent 路径。

- `message.delta` 只 live，不写 JSONL（ADR-002 §8）。
- `kind: "chat"` 会话才接受；agent 会话请走 RuntimeAdapter。
- SDK 由调用方注入（#41 装 `pi-ai`），本包不安装、不 spawn CLI。

**依赖方向：** → event-bus、session。
