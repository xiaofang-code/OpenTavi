# @opentavi/event-bus

会话事件总线。进程内实现；不绑 WS / IPC。阶段 3 Daemon 直接订阅同一接口。

**依赖方向：** 无出站依赖。被 session / runtime / permission / acp-client / chat / 以后的 daemon 使用。

`createEventBus()` 是进程内实现（#16 设计迁入）。契约见 `docs/adr/002-modules.md` §8 与 `docs/design/event-bus.md`。
